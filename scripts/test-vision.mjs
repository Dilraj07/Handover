import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifestPath = join(root, 'assets', 'cv', 'manifest.json');
const probeSourcePath = join(root, 'apps', 'web', 'src', 'cv', 'probe.ts');

function findBrowserExecutable() {
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function transpileProbeModule() {
  const source = await readFile(probeSourcePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  return transpiled.outputText;
}

async function main() {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const opencvPath = join(root, manifest.file);
  const opencvBytes = await readFile(opencvPath);

  // 1. Verify pinned OpenCV.js integrity against manifest
  assert.equal(opencvBytes.byteLength, manifest.bytes, 'OpenCV.js byte size mismatch');
  const actualSha = createHash('sha256').update(opencvBytes).digest('hex');
  assert.equal(actualSha, manifest.sha256, 'OpenCV.js SHA-256 digest mismatch');
  assert.ok(opencvBytes.byteLength < manifest.cloudflareAssetLimitBytes, 'OpenCV.js exceeds CF asset limit');
  console.log(`PASS: OpenCV.js integrity verified (${manifest.version}, ${opencvBytes.byteLength} B, sha256:${actualSha.slice(0, 16)}...)`);

  // 2. Serve self-hosted OpenCV.js + Web Worker probe over localhost (zero CDN)
  const probeJs = await transpileProbeModule();
  const workerSource = `
    const tInit0 = performance.now();
    importScripts('/cv/opencv.js');

    let readyCv = null;
    function ensureCvReady(timeoutMs = 15000) {
      if (readyCv) return Promise.resolve();
      const cv = self.cv;
      if (cv && typeof cv.Mat === 'function') {
        readyCv = cv;
        return Promise.resolve();
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for OpenCV.js WASM init')), timeoutMs);
        if (cv && typeof cv.then === 'function') {
          cv.then((instance) => {
            clearTimeout(timer);
            readyCv = instance;
            resolve(); // resolve with undefined to avoid Emscripten infinite thenable unwrap
          });
          return;
        }
        clearTimeout(timer);
        reject(new Error('Unexpected self.cv shape after importScripts'));
      });
    }

    self.onmessage = async () => {
      try {
        await ensureCvReady();
        const initMs = performance.now() - tInit0;
        const mod = await import('/cv/probe.js');
        const report = mod.runOpenCvProbe(readyCv);
        const heapBytes =
          self.performance && self.performance.memory
            ? self.performance.memory.usedJSHeapSize
            : null;
        self.postMessage({ ok: true, initMs, heapBytes, report });
      } catch (err) {
        self.postMessage({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    };
  `;

  const html = `<!doctype html>
    <html>
      <head><meta charset="utf-8"><title>Handover A1 CV Probe</title></head>
      <body>
        <script>
          window.__runProbe = () => new Promise((resolve, reject) => {
            const worker = new Worker('/cv/worker.js');
            worker.onmessage = (ev) => { worker.terminate(); resolve(ev.data); };
            worker.onerror = (ev) => { worker.terminate(); reject(new Error(ev.message || 'Worker error')); };
            worker.postMessage('run');
          });
        </script>
      </body>
    </html>`;

  const server = createServer((req, res) => {
    const url = req.url ?? '/';
    if (url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    if (url === '/cv/opencv.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(opencvBytes);
      return;
    }
    if (url === '/cv/probe.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(probeJs);
      return;
    }
    if (url === '/cv/worker.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(workerSource);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const executablePath = findBrowserExecutable();
  let browser;
  try {
    if (!executablePath) {
      throw new Error('No system Chromium/Chrome executable found for A1 browser worker probe.');
    }
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    const context = await browser.newContext();
    const page = await context.newPage();

    // Ensure zero external network requests are ever made by the probe.
    await page.route('**/*', (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith(baseUrl)) {
        return route.continue();
      }
      return route.abort();
    });

    await page.goto(baseUrl, { waitUntil: 'load' });
    const result = await page.evaluate('window.__runProbe()');
    const version = browser.version();

    console.log(`Browser worker runtime: Chromium ${version}`);
    assert.equal(result.ok, true, `Worker probe failed: ${result.error}`);
    console.log(`WASM init time: ${result.initMs.toFixed(1)} ms`);
    if (result.heapBytes !== null) {
      console.log(`Worker JS heap: ${(result.heapBytes / (1024 * 1024)).toFixed(2)} MiB`);
    }
    console.log('OpenCV.js probe report:', JSON.stringify(result.report, null, 2));

    assert.equal(
      result.report.ok,
      true,
      `OpenCV probe reported failure: ${result.report.errors.join('; ') || result.report.missingExports.join(', ')}`,
    );

    console.log('PASS: test:vision (real OpenCV.js WASM probe succeeded in browser Web Worker with zero CDN)');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('FAIL: test:vision failed:', err);
  process.exit(1);
});
