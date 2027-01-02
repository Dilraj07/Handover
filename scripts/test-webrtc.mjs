/* global window, document */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { chromium } from 'playwright-core';
import { build as viteBuild } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const peerLinkSrcPath = join(root, 'apps', 'web', 'src', 'rtc', 'peerLink.ts');
const captureSrcPath = join(root, 'apps', 'web', 'src', 'media', 'capture.ts');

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

function transpileEs(code) {
  return ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}

async function main() {
  const bundle = await viteBuild({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: peerLinkSrcPath, formats: ['es'] } },
  });
  const output = Array.isArray(bundle) ? bundle[0] : bundle;
  const peerLinkJs = output.output.find((entry) => entry.type === 'chunk' && entry.isEntry)?.code;
  assert.ok(peerLinkJs, 'expected the bundled peer entry');
  const captureJs = transpileEs(await readFile(captureSrcPath, 'utf8'));

  const html = `<!doctype html>
    <html>
      <head><meta charset="utf-8"><title>Handover A2 WebRTC Loopback</title></head>
      <body>
        <video id="remoteVideo" autoplay muted playsinline></video>
        <script type="module">
          import { WebRtcPeerLink } from '/rtc/peerLink.js';

          window.__state = {
            controlReceived: [],
            binaryReceivedSizes: [],
            channelOpen: false,
            connectionState: 'new',
            remoteTracks: [],
            errors: [],
            localTracks: [],
          };

          window.__initPeer = async (role, attachFakeVideo) => {
            const link = new WebRtcPeerLink({
              role,
              iceServers: [],
              signal: {
                sendDescription(msg) { window.__onDescription(msg); },
                sendCandidate(msg) { window.__onCandidate(msg); },
              },
              callbacks: {
                onConnectionState(s) { window.__state.connectionState = s; },
                onChannelOpen() { window.__state.channelOpen = true; },
                onControlMessage(data) { window.__state.controlReceived.push(data); },
                onBinaryMessage(buf) { window.__state.binaryReceivedSizes.push(buf.byteLength); },
                onRemoteTrack(ev) {
                  window.__state.remoteTracks.push(ev.track.kind);
                  if (ev.track.kind === 'video') {
                    const video = document.getElementById('remoteVideo');
                    const stream = ev.streams && ev.streams[0] ? ev.streams[0] : new MediaStream([ev.track]);
                    video.srcObject = stream;
                    video.play().catch(() => {});
                  }
                },
                onError(reason) { window.__state.errors.push(reason); },
              },
            });
            window.__link = link;
            await link.start();

            if (attachFakeVideo) {
              const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
              const track = stream.getVideoTracks()[0];
              window.__state.localTracks.push(track);
              await link.setVideoTrack(track);
            }
          };

          window.__getVideoMetrics = () => {
            const v = document.getElementById('remoteVideo');
            return { width: v.videoWidth, height: v.videoHeight, readyState: v.readyState };
          };

          window.__teardown = async () => {
            for (const t of window.__state.localTracks) {
              t.stop();
            }
            const states = window.__state.localTracks.map((t) => t.readyState);
            await window.__link?.stop();
            const v = document.getElementById('remoteVideo');
            v.srcObject = null;
            return { trackStates: states, connState: window.__link?.connectionState ?? 'closed' };
          };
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
    if (url === '/rtc/peerLink.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(peerLinkJs);
      return;
    }
    if (url === '/media/capture.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(captureJs);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const executablePath = findBrowserExecutable();
  const launchOptions = {
    headless: true,
    // Isolated test-only synthetic media flags — strictly forbidden in release bundles (enforced by test:release).
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
    ...(executablePath ? { executablePath } : {}),
  };

  let browser;
  try {
    browser = await chromium.launch(launchOptions);
    console.log(`WebRTC loopback runtime: Chromium ${browser.version()}`);

    const learnerCtx = await browser.newContext({ permissions: ['camera'] });
    const helperCtx = await browser.newContext();
    const learnerPage = await learnerCtx.newPage();
    const helperPage = await helperCtx.newPage();

    await Promise.all([
      learnerPage.goto(baseUrl, { waitUntil: 'load' }),
      helperPage.goto(baseUrl, { waitUntil: 'load' }),
    ]);

    // Hold delivery of a browser-owned track until after local teardown.
    const lateGrant = await learnerPage.evaluate(async () => {
      const { BrowserCaptureSource } = await import('/media/capture.js');
      const browserStream = await window.navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      const track = browserStream.getVideoTracks()[0];
      let grant;
      const delayedStream = new Promise((resolve) => { grant = resolve; });
      const source = new BrowserCaptureSource({ getUserMedia: () => delayedStream });
      try {
        const pending = source.requestVideo();
        const stateBeforeGrant = track.readyState;
        source.cleanup();
        grant(browserStream);
        const result = await pending;
        return {
          stateBeforeGrant,
          stateAfterGrant: track.readyState,
          hasCurrentTrack: source.currentVideoTrack !== null,
          errorCode: result.ok ? null : result.error.code,
        };
      } finally {
        for (const browserTrack of browserStream.getTracks()) browserTrack.stop();
      }
    });
    assert.deepEqual(lateGrant, {
      stateBeforeGrant: 'live',
      stateAfterGrant: 'ended',
      hasCurrentTrack: false,
      errorCode: 'CANCELLED',
    });
    console.log('PASS: late browser camera grant ended after capture cleanup');

    // Ephemeral in-memory test signaling relay between the two separate contexts.
    await learnerPage.exposeFunction('__onDescription', async (msg) => {
      await helperPage.evaluate((m) => window.__link.handleRemoteDescription(m), msg);
    });
    await helperPage.exposeFunction('__onDescription', async (msg) => {
      await learnerPage.evaluate((m) => window.__link.handleRemoteDescription(m), msg);
    });
    await learnerPage.exposeFunction('__onCandidate', async (msg) => {
      await helperPage.evaluate((m) => window.__link.handleRemoteCandidate(m), msg);
    });
    await helperPage.exposeFunction('__onCandidate', async (msg) => {
      await learnerPage.evaluate((m) => window.__link.handleRemoteCandidate(m), msg);
    });

    // Helper starts first (polite, NO camera requested!). Learner starts second with camera only.
    await helperPage.evaluate(() => window.__initPeer('helper', false));
    await learnerPage.evaluate(() => window.__initPeer('learner', true));

    // Wait for both data channels and connected state
    await learnerPage.waitForFunction(
      () => window.__state.channelOpen && window.__state.connectionState === 'connected',
      null,
      { timeout: 15_000 },
    );
    await helperPage.waitForFunction(
      () => window.__state.channelOpen && window.__state.connectionState === 'connected',
      null,
      { timeout: 15_000 },
    );

    // Wait for real decoded video frame at helper
    await helperPage.waitForFunction(
      () => {
        const v = document.getElementById('remoteVideo');
        return v && v.videoWidth > 0 && v.videoHeight > 0;
      },
      null,
      { timeout: 15_000 },
    );

    // Exchange JSON control + binary payload over guidance.v1
    await helperPage.evaluate(() => {
      window.__link.sendControl(JSON.stringify({ v: 1, kind: 'hello', test: 'ping' }));
      const buf = new Uint8Array([0x48, 0x56, 0x52, 0x31, 1, 2, 3, 4]).buffer;
      window.__link.sendBinary(buf);
    });

    await learnerPage.waitForFunction(
      () => window.__state.controlReceived.length === 1 && window.__state.binaryReceivedSizes.length === 1,
      null,
      { timeout: 5_000 },
    );

    const learnerState = await learnerPage.evaluate(() => window.__state);
    const helperState = await helperPage.evaluate(() => window.__state);
    const helperVideo = await helperPage.evaluate(() => window.__getVideoMetrics());

    assert.equal(learnerState.errors.length, 0, `learner errors: ${learnerState.errors.join(', ')}`);
    assert.equal(helperState.errors.length, 0, `helper errors: ${helperState.errors.join(', ')}`);
    assert.equal(helperState.localTracks.length, 0, 'helper must never open a camera in M1');
    assert.ok(helperState.remoteTracks.includes('video'), 'helper must receive video track');
    assert.ok(helperVideo.width > 0 && helperVideo.height > 0, 'helper must decode video frames');
    assert.equal(learnerState.binaryReceivedSizes[0], 8, 'binary payload must round-trip intact');

    // Clean teardown stops all local tracks and closes peer connection
    const lTeardown = await learnerPage.evaluate(() => window.__teardown());
    const hTeardown = await helperPage.evaluate(() => window.__teardown());
    assert.ok(lTeardown.trackStates.every((s) => s === 'ended'), 'all learner local tracks must end');
    assert.equal(lTeardown.connState, 'closed');
    assert.equal(hTeardown.connState, 'closed');

    console.log(
      `PASS: test:webrtc (2 contexts connected, helper decoded ${helperVideo.width}x${helperVideo.height}, guidance.v1 JSON+binary verified, teardown ended all tracks)`,
    );

    await learnerCtx.close();
    await helperCtx.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('FAIL: test:webrtc failed:', err);
  process.exit(1);
});
