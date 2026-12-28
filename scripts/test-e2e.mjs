/* global window */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build as viteBuild } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const signalDir = join(root, 'apps', 'signal');
const wranglerBin = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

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
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return undefined;
}

async function findFreePort() {
  const srv = createServer();
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  const addr = srv.address();
  const port = typeof addr === 'object' && addr ? addr.port : 8787;
  srv.close();
  await once(srv, 'close');
  return port;
}

async function waitForHealth(baseUrl, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/healthz`);
      if (res.ok) return;
      lastErr = new Error(`/healthz returned ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Wrangler at ${baseUrl}: ${String(lastErr)}`);
}

async function stopChild(child) {
  if (child.exitCode !== null || child.killed) return;
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    await once(killer, 'exit').catch(() => {});
  } else {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 5000))]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
}

async function buildTestHarnessBundle() {
  const tempDir = await mkdtemp(join(tmpdir(), 'handover-a5-e2e-'));
  const entryPath = join(tempDir, 'entry.ts');
  const controllerImport = join(root, 'apps', 'web', 'src', 'rtc', 'sessionController.ts').replace(/\\/g, '/');
  const contractsImport = join(root, 'packages', 'contracts', 'src', 'index.ts').replace(/\\/g, '/');

  await writeFile(
    entryPath,
    `
      import { SessionController } from '${controllerImport}';
      import { encodeHvr1Chunk, decodeHvr1Chunk } from '${contractsImport}';

      const state = {
        latest: null,
        controls: [],
        binaries: [],
        remoteVideoTrack: false,
      };

      const controller = new SessionController({
        baseOrigin: window.location.origin,
        onState(s) { state.latest = s; },
        onControlMessage(msg) { state.controls.push(msg); },
        onBinaryMessage(buf) {
          const decoded = decodeHvr1Chunk(buf);
          state.binaries.push(decoded);
        },
        onRemoteTrack(ev) {
          if (ev.track.kind === 'video') {
            state.remoteVideoTrack = true;
            const v = document.getElementById('remoteVideo');
            v.srcObject = ev.streams?.[0] ?? new MediaStream([ev.track]);
            v.play().catch(() => {});
          }
        },
      });

      window.__e2e = {
        controller,
        state,
        encodeSampleHvr1(refId) {
          return encodeHvr1Chunk({ refId, partIndex: 0, payload: new Uint8Array([10, 20, 30, 40]) }).buffer;
        },
        videoMetrics() {
          const v = document.getElementById('remoteVideo');
          return { width: v.videoWidth, height: v.videoHeight };
        },
      };
    `,
    'utf8',
  );

  const outDir = join(tempDir, 'out');
  await viteBuild({
    logLevel: 'silent',
    root: tempDir,
    build: {
      outDir,
      emptyOutDir: true,
      lib: {
        entry: entryPath,
        formats: ['es'],
        fileName: () => 'harness.js',
      },
    },
  });

  // Write isolated E2E HTML and Wrangler config so Chromium loads the page directly from
  // the real 127.0.0.1 TCP socket (no Playwright route.fulfill synthetic address space).
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Handover A5 E2E</title></head><body><video id="remoteVideo" autoplay muted playsinline></video><script type="module" src="/harness.js"></script></body></html>`;
  await writeFile(join(outDir, 'index.html'), html, 'utf8');

  const signalMain = join(root, 'apps', 'signal', 'src', 'entry', 'index.ts').replace(/\\/g, '/');
  const assetsDir = outDir.replace(/\\/g, '/');
  const wranglerConfigPath = join(tempDir, 'wrangler.toml');
  await writeFile(
    wranglerConfigPath,
    `name = "handover-signal-e2e"
main = "${signalMain}"
compatibility_date = "2026-01-15"

[assets]
directory = "${assetsDir}"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*", "/healthz", "/readyz"]

[vars]
ENVIRONMENT = "local"
PROTOCOL_VERSION = "1"
INVITE_TTL_SEC = "600"
ROOM_TTL_SEC = "3600"
MAX_REF_BYTES = "1048576"
ENABLE_LIBRARY = "false"

[[durable_objects.bindings]]
name = "ROOMS"
class_name = "Room"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["Room"]
`,
    'utf8',
  );

  return { tempDir, wranglerConfigPath };
}

async function main() {
  const { tempDir, wranglerConfigPath } = await buildTestHarnessBundle();
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const logs = [];

  const child = spawn(
    process.execPath,
    [
      wranglerBin,
      'dev',
      '--local',
      '--config',
      wranglerConfigPath,
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--var',
      `APP_ORIGIN:${baseUrl}`,
      '--show-interactive-dev-session=false',
    ],
    {
      cwd: signalDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    },
  );
  child.stdout.on('data', (c) => logs.push(c.toString('utf8')));
  child.stderr.on('data', (c) => logs.push(c.toString('utf8')));

  let browser;
  try {
    await waitForHealth(baseUrl);
    const executablePath = findBrowserExecutable();
    browser = await chromium.launch({
      headless: true,
      // Isolated test-only synthetic media flags — strictly forbidden in release bundles.
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
      ...(executablePath ? { executablePath } : {}),
    });

    const learnerCtx = await browser.newContext({ permissions: ['camera'] });
    const helperCtx = await browser.newContext();
    const learnerPage = await learnerCtx.newPage();
    const helperPage = await helperCtx.newPage();

    const installDiagnostics = (page, label) => {
      page.on('console', (m) => {
        if (m.type() === 'error') console.log(`[${label}:console] ${m.text()}`);
      });
    };
    installDiagnostics(learnerPage, 'learner');
    installDiagnostics(helperPage, 'helper');

    await Promise.all([
      learnerPage.goto(`${baseUrl}/`, { waitUntil: 'load' }),
      helperPage.goto(`${baseUrl}/`, { waitUntil: 'load' }),
    ]);
    await Promise.all([
      learnerPage.waitForFunction(() => Boolean(window.__e2e), null, { timeout: 10_000 }),
      helperPage.waitForFunction(() => Boolean(window.__e2e), null, { timeout: 10_000 }),
    ]);

    // 1. Learner starts room + enables rear camera (no peer connection yet!)
    const created = await learnerPage.evaluate(async () => {
      const cap = window.__e2e.controller.captureSource;
      const vid = await cap.requestVideo();
      if (!vid.ok) throw new Error(vid.error.userMessage);
      return await window.__e2e.controller.startAsLearner();
    });

    // 2. Helper redeems invite & compares pairing phrase (still NO peer connection before approval!)
    const joined = await helperPage.evaluate(async ({ roomId, inviteSecret }) => {
      return await window.__e2e.controller.joinAsHelper(roomId, inviteSecret);
    }, created);

    await learnerPage.waitForFunction(
      () => window.__e2e.state.latest?.room.state === 'PENDING',
      null,
      { timeout: 10_000 },
    );
    const learnerPendingPhrase = await learnerPage.evaluate(
      () => window.__e2e.state.latest?.room.pendingPhrase,
    );
    assert.equal(learnerPendingPhrase, joined.pairingPhrase, 'pairing phrase must match on both peers');

    const preApprovePeers = await Promise.all([
      learnerPage.evaluate(() => window.__e2e.controller.currentPeer !== null),
      helperPage.evaluate(() => window.__e2e.controller.currentPeer !== null),
    ]);
    assert.deepEqual(preApprovePeers, [false, false], 'no PeerConnection may exist before approval');

    // 3. Learner approves -> both peers negotiate real WebRTC THROUGH real Worker + SQLite DO!
    await learnerPage.evaluate(async (pendingId) => {
      await window.__e2e.controller.decidePending(pendingId, true);
    }, joined.pendingId);

    await learnerPage.waitForFunction(
      () =>
        window.__e2e.state.latest?.peer.connectionState === 'connected' &&
        window.__e2e.state.latest?.peer.channelOpen === true,
      null,
      { timeout: 15_000 },
    );
    await helperPage.waitForFunction(
      () =>
        window.__e2e.state.latest?.peer.connectionState === 'connected' &&
        window.__e2e.state.latest?.peer.channelOpen === true &&
        window.__e2e.videoMetrics().width > 0,
      null,
      { timeout: 15_000 },
    );

    const initialEpoch = await learnerPage.evaluate(() => window.__e2e.state.latest.room.epoch);
    const helperVideo = await helperPage.evaluate(() => window.__e2e.videoMetrics());
    const helperCamTrack = await helperPage.evaluate(() => window.__e2e.controller.captureSource.currentVideoTrack);
    assert.equal(helperCamTrack, null, 'helper must never open a camera in M1');
    assert.ok(helperVideo.width > 0 && helperVideo.height > 0, 'helper must decode live video');

    // 4. Send real HVR1 binary chunk + control JSON over guidance.v1
    const sampleRefId = 'd2ceac9a-468f-4d1c-a2da-729bce7ae7f6';
    await learnerPage.evaluate((refId) => {
      const peer = window.__e2e.controller.currentPeer;
      peer.sendControl(JSON.stringify({ v: 1, kind: 'ref.end', epoch: 2, seq: 1, body: { refId } }));
      peer.sendBinary(window.__e2e.encodeSampleHvr1(refId));
    }, sampleRefId);

    await helperPage.waitForFunction(
      () => window.__e2e.state.controls.length === 1 && window.__e2e.state.binaries.length === 1,
      null,
      { timeout: 5_000 },
    );
    const receivedHvr1 = await helperPage.evaluate(() => window.__e2e.state.binaries[0]);
    assert.equal(receivedHvr1.ok, true);
    assert.equal(receivedHvr1.value.refId, sampleRefId);

    // 5. Reconnect test (M04-style): learner replaces WS -> server bumps epoch + sends reset -> peers reconnect!
    await learnerPage.evaluate(async () => {
      await window.__e2e.controller.reconnectSocket();
    });

    await learnerPage.waitForFunction(
      (prevEpoch) =>
        window.__e2e.state.latest?.room.epoch > prevEpoch &&
        window.__e2e.state.latest?.peer.connectionState === 'connected' &&
        window.__e2e.state.latest?.peer.channelOpen === true,
      initialEpoch,
      { timeout: 15_000 },
    );
    await helperPage.waitForFunction(
      (prevEpoch) =>
        window.__e2e.state.latest?.room.epoch > prevEpoch &&
        window.__e2e.state.latest?.peer.connectionState === 'connected' &&
        window.__e2e.state.latest?.peer.channelOpen === true,
      initialEpoch,
      { timeout: 15_000 },
    );
    const newEpoch = await learnerPage.evaluate(() => window.__e2e.state.latest.room.epoch);

    // 6. Clean teardown (M05-style): learner ends session -> helper receives ended & closes cleanly
    await learnerPage.evaluate(async () => {
      await window.__e2e.controller.endSession(true);
    });
    await helperPage.waitForFunction(
      () => window.__e2e.state.latest?.room.state === 'ENDED',
      null,
      { timeout: 5_000 },
    );
    const learnerTrackAfter = await learnerPage.evaluate(
      () => window.__e2e.controller.captureSource.currentVideoTrack,
    );
    assert.equal(learnerTrackAfter, null, 'learner local video track must be stopped and cleared');

    console.log(
      `PASS: test:e2e (A5 real signaling + 2-context WebRTC: paired "${joined.pairingPhrase}", decoded ${helperVideo.width}x${helperVideo.height}, HVR1 ok, epoch ${initialEpoch} -> ${newEpoch} reconnect ok, clean end ok)`,
    );

    await learnerCtx.close();
    await helperCtx.close();
  } catch (err) {
    console.error('FAIL: test:e2e failed.');
    try {
      const ls = await browser?.contexts()[0]?.pages()[0]?.evaluate(() => ({
        state: window.__e2e?.state?.latest,
        video: window.__e2e?.videoMetrics?.(),
      }));
      const hs = await browser?.contexts()[1]?.pages()[0]?.evaluate(() => ({
        state: window.__e2e?.state?.latest,
        video: window.__e2e?.videoMetrics?.(),
      }));
      console.error('LEARNER STATE:', JSON.stringify(ls, null, 2));
      console.error('HELPER STATE:', JSON.stringify(hs, null, 2));
    } catch {
      // Ignore if page already closed.
    }
    console.error(logs.join(''));
    throw err;
  } finally {
    if (browser) await browser.close();
    await stopChild(child);
    await new Promise((r) => setTimeout(r, 300));
    await rm(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
