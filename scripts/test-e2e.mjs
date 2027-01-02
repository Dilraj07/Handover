/* global window, document, Event */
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
        enableGuidanceV2: new URLSearchParams(window.location.search).has('guidance-v2'),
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
          return { width: v.videoWidth, height: v.videoHeight, muted: v.srcObject?.getVideoTracks()[0]?.muted };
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
  await viteBuild({
    root: join(root, 'apps', 'web'),
    logLevel: 'silent',
    build: { outDir, emptyOutDir: false },
  });

  // Write isolated E2E HTML and Wrangler config so Chromium loads the page directly from
  // the real 127.0.0.1 TCP socket (no Playwright route.fulfill synthetic address space).
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Handover A5 E2E</title></head><body><video id="remoteVideo" autoplay muted playsinline></video><script type="module" src="/harness.js"></script></body></html>`;
  await writeFile(join(outDir, 'harness.html'), html, 'utf8');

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
run_worker_first = ["/api/*", "/assets/trackingWorker-*", "/cv/*", "/healthz", "/readyz"]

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

async function verifyWorkspacePause(browser, baseUrl) {
  const viewport = { width: 1100, height: 660 };
  const learnerCtx = await browser.newContext({ permissions: ['camera', 'microphone'], viewport });
  const helperCtx = await browser.newContext({ permissions: ['microphone'], viewport });
  try {
    for (const context of [learnerCtx, helperCtx]) {
      await context.addInitScript(() => {
        window.testAudioTracks = [];
        const devices = window.navigator.mediaDevices;
        const getUserMedia = devices.getUserMedia.bind(devices);
        devices.getUserMedia = async (constraints) => {
          const stream = await getUserMedia(constraints);
          window.testAudioTracks.push(...stream.getAudioTracks());
          return stream;
        };
      });
    }
    const learner = await learnerCtx.newPage();
    const helper = await helperCtx.newPage();
    learner.setDefaultTimeout(15_000);
    helper.setDefaultTimeout(15_000);
    await learner.addInitScript(() => {
      window.handoverTrackingMessages = [];
      window.Worker = class extends window.Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', ({ data }) => window.handoverTrackingMessages.push(data.type));
        }

        postMessage(message, ...args) {
          const mode = window.__HANDOVER_TEST__trackingFrameMode;
          if (message.type !== 'frame' || !mode) return super.postMessage(message, ...args);
          const { bitmap, markTargets, ...frame } = message;
          bitmap.close();
          const locked = mode === 'accept';
          const result = {
            ...frame,
            accepted: locked,
            trackSize: { width: 640, height: 480 },
            matrix: locked ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : null,
            projectedCorners: locked ? [{ x: 100, y: 100 }, { x: 540, y: 100 }, { x: 540, y: 380 }, { x: 100, y: 380 }] : null,
            tipSupported: locked,
            supportedMarks: markTargets.map(() => locked),
            reason: null,
          };
          setTimeout(() => this.dispatchEvent(new window.MessageEvent('message', { data: { type: 'frame_result', result } })), 0);
        }
      };
    });

    await learner.goto(baseUrl);
    await learner.getByRole('button', { name: 'Start session', exact: true }).click();
    await learner.getByRole('button', { name: 'Enable camera & create room' }).click();
    const invite = await learner.getByRole('textbox', { name: 'Single-use invite link' }).inputValue();
    await learner.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await helper.goto(invite).catch(() => { throw new Error('Helper could not open the isolated workspace invite'); });
    await helper.getByRole('button', { name: 'Join as helper' }).click();
    const preview = helper.locator('video[aria-label="Live video from learner"]');
    assert.equal(await preview.isVisible(), false, 'background camera must remain private before approval');
    await learner.evaluate(() => {
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await learner.getByRole('button', { name: 'Pause camera', exact: true }).click();
    await learner.getByRole('button', { name: 'Approve helper' }).click();
    await helper.getByText('helper · APPROVED', { exact: true }).waitFor();
    assert.equal(await preview.isVisible(), false, 'approving while paused must not restart the learner camera');
    const stillRequest = learner.getByText('The helper requested a fresh still.', { exact: true });
    await helper.getByRole('button', { name: 'Request fresh still' }).click();
    await stillRequest.waitFor();
    assert.equal(await preview.isVisible(), false, 'a still request must not resume the camera');
    assert.equal(await learner.getByRole('application', { name: /Select four panel corners/ }).count(), 0,
      'a still request must not capture an image');
    await learner.getByRole('button', { name: 'Resume camera', exact: true }).click();

    await preview.waitFor({ state: 'visible' });
    await helper.waitForFunction(() => document.querySelector('video[aria-label="Live video from learner"]')?.videoWidth > 0);
    await learner.getByRole('button', { name: 'Capture sharp still' }).click();
    const corners = learner.getByRole('application', { name: /Select four panel corners/ });
    const photo = corners.getByRole('img');
    await photo.evaluate((img) => img.decode());
    for (const [name, element] of [['capture editor', photo], ['send action', learner.getByRole('button', { name: 'Confirm & send still' })]]) {
      const box = await element.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height, `${name} should fit without scrolling: ${JSON.stringify(box)}`);
    }
    const points = await photo.evaluate((img) => {
      const rect = img.getBoundingClientRect();
      const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
      const width = img.naturalWidth * scale;
      const height = img.naturalHeight * scale;
      return [[0.18, 0.2], [0.82, 0.2], [0.82, 0.8], [0.18, 0.8]].map(([u, v]) => ({
        x: rect.left + (rect.width - width) / 2 + u * width,
        y: rect.top + (rect.height - height) / 2 + v * height,
      }));
    });
    for (const [index, point] of points.entries()) {
      await learner.mouse.click(point.x, point.y);
      const marker = await corners.locator('circle').nth(index).boundingBox();
      assert.ok(marker && Math.hypot(marker.x + marker.width / 2 - point.x, marker.y + marker.height / 2 - point.y) < 2,
        `Corner ${index + 1} should appear at the clicked image point`);
    }
    const videoStayedLive = await learner.evaluate(() => {
      const video = document.querySelector('video[aria-label="Local rear camera preview"]');
      const track = video.srcObject.getVideoTracks()[0];
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      return track.readyState === 'live' && video.srcObject.getVideoTracks()[0] === track;
    });
    assert.equal(videoStayedLive, true, 'switching windows must preserve the same live camera track');
    const frames = await preview.evaluate((video) => video.getVideoPlaybackQuality().totalVideoFrames);
    await helper.waitForFunction((previousFrames) => {
      const video = document.querySelector('video[aria-label="Live video from learner"]');
      return video?.getVideoPlaybackQuality().totalVideoFrames > previousFrames;
    }, frames);
    await learner.evaluate(() => {
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      const channel = window.RTCDataChannel.prototype;
      const send = channel.send;
      channel.send = function (data) {
        if (this.label === 'guidance.v1' && data instanceof ArrayBuffer) {
          channel.send = send;
          throw new window.DOMException('Isolated test interruption', 'OperationError');
        }
        return send.call(this, data);
      };
    });
    const sendStill = learner.getByRole('button', { name: 'Confirm & send still' });
    await sendStill.click();
    await learner.getByRole('alert').getByText(/The still could not reach your helper/).waitFor();
    const workerResponse = learner.waitForResponse((response) => /\/assets\/trackingWorker-.*\.js$/.test(response.url()));
    await sendStill.click();
    const frozen = helper.getByRole('heading', { name: /Mark target on frozen still/ });
    await frozen.waitFor({ state: 'visible' });
    for (const element of [preview, helper.getByRole('img', { name: /Frozen still image/ }), helper.getByRole('button', { name: 'Enable microphone' })]) {
      const box = await element.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height, 'helper editor, live preview, and microphone should fit without scrolling');
    }
    await learner.getByText('Helper received the exact reference still.').waitFor();
    await stillRequest.waitFor({ state: 'detached' });
    await helper.getByLabel(/Drag from a clear area to the target control/).press('Enter');
    await helper.getByText('Delivered (rev 1).', { exact: true }).waitFor();
    await learner.waitForFunction(() => window.handoverTrackingMessages.includes('ref_ready'));
    const trackingLocked = helper.getByText('Surface tracking locked.', { exact: true });
    await learner.evaluate(() => { window.__HANDOVER_TEST__trackingFrameMode = 'accept'; });
    await trackingLocked.waitFor();
    await learner.evaluate(() => { window.__HANDOVER_TEST__trackingFrameMode = 'reject'; });
    await helper.getByText('Surface tracking lost.', { exact: true }).waitFor();
    await learner.evaluate(() => { window.__HANDOVER_TEST__trackingFrameMode = 'accept'; });
    await trackingLocked.waitFor();
    assert.equal(await helper.getByText('Delivered (rev 1).', { exact: true }).count(), 1,
      'tracking transitions must preserve the mark delivery confirmation');
    await learner.evaluate(() => { delete window.__HANDOVER_TEST__trackingFrameMode; });
    await helper.getByLabel('Tool', { exact: true }).selectOption('circle');
    await helper.getByLabel('Color', { exact: true }).selectOption('teal');
    await helper.getByLabel(/Click a target inside the panel/).press('Enter');
    await helper.getByText('Delivered (rev 2).', { exact: true }).waitFor();
    await helper.getByLabel('Tool', { exact: true }).selectOption('pin');
    await helper.getByLabel(/Click a target inside the panel/).press('Enter');
    await helper.getByText('Delivered (rev 3).', { exact: true }).waitFor();
    await helper.getByText('3 of 12 marks.', { exact: true }).waitFor();
    await helper.getByRole('button', { name: 'Undo last mark' }).click();
    await helper.getByText('Delivered (rev 4).', { exact: true }).waitFor();
    await helper.getByText('2 of 12 marks.', { exact: true }).waitFor();
    await helper.getByRole('button', { name: 'Clear all marks' }).click();
    await helper.getByText('Delivered (rev 5).', { exact: true }).waitFor();
    assert.ok(await helper.getByRole('button', { name: 'Undo last mark' }).isDisabled(), 'clear must remove all marks');

    for (const page of [learner, helper]) {
      assert.equal(await page.evaluate(() => window.testAudioTracks.length), 0, 'audio capture requires its own action');
    }
    for (const [speaker, listener] of [[helper, learner], [learner, helper]]) {
      const audioLive = () => document.querySelector('audio')?.srcObject?.getAudioTracks().some((track) => !track.muted && track.readyState === 'live');
      await speaker.getByRole('button', { name: 'Enable microphone' }).click();
      await listener.waitForFunction(audioLive);
      await speaker.getByRole('button', { name: 'Mute microphone' }).click();
      await speaker.waitForFunction(() => window.testAudioTracks.length > 0 && window.testAudioTracks.every((track) => track.readyState === 'ended'));
    }
    const workerCsp = (await workerResponse).headers()['content-security-policy'];
    assert.match(workerCsp ?? '', /'wasm-unsafe-eval'/);
    assert.doesNotMatch(workerCsp ?? '', /'unsafe-eval'/);
    await learner.waitForFunction(() => window.handoverTrackingMessages.includes('ready'));
    await learner.waitForFunction(() => window.handoverTrackingMessages.some((type) => type === 'ref_ready' || type === 'ref_rejected'));

    await learner.getByRole('button', { name: 'Pause camera', exact: true }).click();
    await learner.getByText('Camera paused. Select Resume camera to start video again.').waitFor();
    await preview.waitFor({ state: 'hidden' });
    await frozen.waitFor({ state: 'detached' });
    await helper.getByText('Reference cleared. Wait for the learner to capture a fresh still.').waitFor();

    await learner.getByRole('button', { name: 'Resume camera', exact: true }).click();
    await preview.waitFor({ state: 'visible' });
    await learner.getByRole('button', { name: 'Capture sharp still' }).waitFor();
    assert.equal(await frozen.count(), 0, 'resumed video must not revive a cancelled reference');
    await learner.getByRole('button', { name: 'End help' }).click();
    console.log('PASS: Workspace verified still requests, helper tracking feedback, continued video, multiple marks, two-way microphone controls, manual pause, and bundled tracking under CSP');
  } finally {
    await Promise.all([learnerCtx.close(), helperCtx.close()]);
  }
}

async function verifyGuidanceV2Fallback(browser, baseUrl) {
  for (const [learnerOptIn, helperOptIn, invalidHello] of [[true, false, false], [false, true, false], [true, true, true]]) {
    const learnerCtx = await browser.newContext();
    const helperCtx = await browser.newContext();
    try {
      const learner = await learnerCtx.newPage();
      const helper = await helperCtx.newPage();
      await learner.addInitScript((corruptHello) => {
        window.__HANDOVER_TEST__v2Channels = [];
        const create = window.RTCPeerConnection.prototype.createDataChannel;
        window.RTCPeerConnection.prototype.createDataChannel = function (label, options) {
          const channel = create.call(this, label, options);
          if (label === 'guidance.v2') {
            window.__HANDOVER_TEST__v2Channels.push(channel);
            if (corruptHello) {
              const send = channel.send.bind(channel);
              channel.send = (raw) => {
                const hello = JSON.parse(raw);
                send(JSON.stringify({ ...hello, epoch: hello.epoch + 1 }));
              };
            }
          }
          return channel;
        };
      }, invalidHello);

      const harnessUrl = `${baseUrl}/harness.html`;
      await Promise.all([
        learner.goto(learnerOptIn ? `${harnessUrl}?guidance-v2` : harnessUrl),
        helper.goto(helperOptIn ? `${harnessUrl}?guidance-v2` : harnessUrl),
      ]);
      const created = await learner.evaluate(() => window.__e2e.controller.startAsLearner());
      const joined = await helper.evaluate(({ roomId, inviteSecret }) => window.__e2e.controller.joinAsHelper(roomId, inviteSecret), created);
      const capabilityReply = invalidHello ? null : (learnerOptIn ? learner : helper).waitForResponse(
        (response) => response.url().endsWith('/guidance-capabilities') && response.request().method() === 'PUT',
      );
      await learner.evaluate((pendingId) => window.__e2e.controller.decidePending(pendingId, true), joined.pendingId);
      for (const page of [learner, helper]) {
        await page.waitForFunction(() => window.__e2e.state.latest?.peer.channelOpen === true);
      }
      if (capabilityReply) {
        assert.equal((await (await capabilityReply).json()).commonGuidanceVersion, 1);
        assert.equal(await learner.evaluate(() => window.__HANDOVER_TEST__v2Channels.length), 0);
      } else {
        await learner.waitForFunction(() => window.__HANDOVER_TEST__v2Channels[0]?.readyState === 'closed');
      }
      for (const page of [learner, helper]) {
        assert.equal(await page.evaluate(() => window.__e2e.controller.currentPeer.guidanceV2Ready), false);
      }

      const v1Hello = await learner.evaluate(() => {
        const controller = window.__e2e.controller;
        const message = JSON.stringify({
          v: 1, kind: 'hello', epoch: controller.currentState.room.epoch, seq: 1,
          body: { role: 'learner', maxChunk: 8192, features: [] },
        });
        controller.currentPeer.sendControl(message);
        return message;
      });
      await helper.waitForFunction((expected) => window.__e2e.state.controls.includes(expected), v1Hello);
      await learner.evaluate(() => window.__e2e.controller.endSession(true));
    } finally {
      await Promise.all([learnerCtx.close(), helperCtx.close()]);
    }
  }
  console.log('PASS: v2 browser fallback covered both mixed-client directions and a rejected stale hello with v1 available');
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
      '--var', 'ENABLE_GUIDANCE_V2:true',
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
      learnerPage.goto(`${baseUrl}/harness.html?guidance-v2`, { waitUntil: 'load' }),
      helperPage.goto(`${baseUrl}/harness.html?guidance-v2`, { waitUntil: 'load' }),
    ]);
    await Promise.all([
      learnerPage.waitForFunction(() => Boolean(window.__e2e), null, { timeout: 10_000 }),
      helperPage.waitForFunction(() => Boolean(window.__e2e), null, { timeout: 10_000 }),
    ]);

    // 1. Learner starts room + enables rear camera (no peer connection yet!)
    const created = await learnerPage.evaluate(async () => {
      const track = await window.__e2e.controller.enableCamera();
      if (!track) throw new Error('Learner camera did not start');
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

    for (const page of [learnerPage, helperPage]) {
      await page.waitForFunction(() => window.__e2e.controller.currentPeer?.guidanceV2Ready === true, null, { timeout: 5_000 });
    }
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

    // Stop and resume the same call, then simulate a background/foreground transition.
    const pausedTrack = await learnerPage.evaluate(async () => {
      const controller = window.__e2e.controller;
      const track = controller.captureSource.currentVideoTrack;
      await controller.pauseCamera();
      return track.readyState;
    });
    assert.equal(pausedTrack, 'ended', 'manual pause must stop the current camera track');
    await helperPage.waitForFunction(() => window.__e2e.videoMetrics().muted === true, null, { timeout: 10_000 });
    const resumedTrack = await learnerPage.evaluate(async () => (await window.__e2e.controller.enableCamera())?.readyState);
    assert.equal(resumedTrack, 'live', 'explicit resume must acquire a new live track');
    await helperPage.waitForFunction(() => window.__e2e.videoMetrics().muted === false, null, { timeout: 10_000 });

    const returned = await learnerPage.evaluate(() => {
      const controller = window.__e2e.controller;
      const track = controller.captureSource.currentVideoTrack;
      try {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        document.dispatchEvent(new Event('visibilitychange'));
        return { trackState: track.readyState, active: controller.captureSource.currentVideoTrack !== null };
      } finally {
        Reflect.deleteProperty(document, 'hidden');
      }
    });
    assert.deepEqual(returned, { trackState: 'live', active: true }, 'switching tabs must leave the active camera running');
    await learnerPage.evaluate(() => window.__e2e.controller.pauseCamera());
    await helperPage.waitForFunction(() => window.__e2e.videoMetrics().muted === true, null, { timeout: 10_000 });
    console.log('PASS: M05 camera pause stopped the track, muted the helper preview, and required explicit resume');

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
    for (const page of [learnerPage, helperPage]) {
      await page.waitForFunction(() => window.__e2e.controller.currentPeer?.guidanceV2Ready === true, null, { timeout: 5_000 });
    }
    assert.equal(await learnerPage.evaluate(() => window.__e2e.controller.captureSource.currentVideoTrack), null,
      'reconnecting while paused must leave the camera stopped');
    await learnerPage.evaluate(() => window.__e2e.controller.enableCamera());
    await helperPage.waitForFunction(() => window.__e2e.videoMetrics().muted === false, null, { timeout: 10_000 });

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
      `PASS: test:e2e (real signaling + 2-context WebRTC: decoded ${helperVideo.width}x${helperVideo.height}, HVR1 ok, v2 hello before and after epoch ${initialEpoch} -> ${newEpoch}, clean end ok)`,
    );

    await learnerCtx.close();
    await helperCtx.close();
    await verifyGuidanceV2Fallback(browser, baseUrl);
    await verifyWorkspacePause(browser, baseUrl);
  } catch (err) {
    console.error('FAIL: test:e2e failed.');
    try {
      const ls = await browser?.contexts()[0]?.pages()[0]?.evaluate(() => ({
        room: window.__e2e?.state?.latest?.room.state,
        media: window.__e2e?.state?.latest?.media,
        peer: window.__e2e?.state?.latest?.peer,
        video: window.__e2e?.videoMetrics?.(),
      }));
      const hs = await browser?.contexts()[1]?.pages()[0]?.evaluate(() => ({
        room: window.__e2e?.state?.latest?.room.state,
        media: window.__e2e?.state?.latest?.media,
        peer: window.__e2e?.state?.latest?.peer,
        video: window.__e2e?.videoMetrics?.(),
      }));
      console.error('LEARNER STATE:', JSON.stringify(ls, null, 2));
      console.error('HELPER STATE:', JSON.stringify(hs, null, 2));
    } catch {
      // Ignore if page already closed.
    }
    console.error(logs.join('').replace(/(\/api\/v1\/rooms\/|\/join\/)[a-z0-9-]+/gi, '$1[redacted]'));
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
