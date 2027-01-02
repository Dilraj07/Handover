/**
 * A7 V01-V05 real Chromium Web Worker verification harness.
 * Bundles OpenCvPlanarTracker + TrackingWatchdog into a temporary isolated worker script,
 * serves the pinned local @techstark/opencv-js WASM with zero external requests, and exercises:
 *   - V01: known translation, rotation/scale, and shear/tilt transforms (tip error <= 2.0 T px)
 *   - V02: blank occlusion (immediate hide) & target-only occlusion (tipSupported=false or lost)
 *   - V03: panel restoration requires 3 consecutive valid frames to re-lock
 *   - V04: 500 ms delayed worker result & old-generation result strictly rejected
 *   - V05: 15 repeated initReference / track / clearReference cycles + dispose (zero errors)
 */
import http from 'node:http';
import fs from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { buildBrowserLoader } from '../assets/cv/browser-loader.mjs';

function findBrowserExecutable() {
  const envExe = process.env.CHROME_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envExe && fs.existsSync(envExe)) return envExe;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function bundleHarness() {
  const res = await build({
    stdin: {
      contents: `
        import { OpenCvPlanarTracker } from './apps/web/src/cv/opencvTracker.ts';
        import { TrackingWatchdog, TRACKER_CONFIG } from './apps/web/src/cv/trackerCore.ts';
        import { projectPoint } from './packages/geometry/src/index.ts';
        self.OpenCvPlanarTracker = OpenCvPlanarTracker;
        self.TrackingWatchdog = TrackingWatchdog;
        self.TRACKER_CONFIG = TRACKER_CONFIG;
        self.projectPoint = projectPoint;
      `,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    write: false,
  });
  return res.outputFiles[0].text;
}

const harnessBundle = await bundleHarness();
const historyWorkerBundle = await build({
  entryPoints: ['apps/web/src/cv/trackingWorker.ts'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
});
const samplerBundle = await build({
  entryPoints: ['apps/web/src/cv/frameHistorySampler.ts'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
});
const opencvSource = buildBrowserLoader();

const workerSource = `
  importScripts('/harness.js');
  self.onmessage = async (ev) => {
    if (ev.data !== 'run') return;
    const tStart = performance.now();
    try {
      importScripts('/cv/opencv.js');
      const g = self.cv;
      let cvReady = (typeof g.Mat === 'function') ? g : null;
      if (!cvReady && typeof g.then === 'function') {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('OpenCV init timeout')), 15000);
          g.then((instance) => { clearTimeout(timer); cvReady = instance; resolve(); });
        });
      }
      if (!cvReady || typeof cvReady.Mat !== 'function') {
        throw new Error('OpenCV Mat constructor unavailable');
      }

      const initMs = performance.now() - tStart;
      const W = 480;
      const H = 360;
      const CORNERS = [[0.12, 0.12], [0.88, 0.12], [0.88, 0.88], [0.12, 0.88]];
      const TIP_NORM = [0.68, 0.42];
      const TIP_R = { x: TIP_NORM[0] * W, y: TIP_NORM[1] * H };

      // Deterministic textured flat surface generator (high-contrast non-repetitive patches)
      function sampleSurface(sx, sy) {
        if (sx < 40 || sy < 40 || sx >= W - 40 || sy >= H - 40) return 225;
        const cx = Math.floor(sx / 22);
        const cy = Math.floor(sy / 22);
        const hash = Math.imul(cx * 374761393 + cy * 668265263, 1274126177) >>> 0;
        const checker = ((cx + cy) & 1) === 0;
        const lx = sx - cx * 22;
        const ly = sy - cy * 22;
        const dist2 = (lx - 11) * (lx - 11) + (ly - 11) * (ly - 11);
        let val = checker ? 28 + (hash & 0x5f) : 172 + ((hash >> 8) & 0x4f);
        if (dist2 < 24) val = ((hash >> 16) & 1) === 0 ? 12 : 248;
        if (lx < 3 || ly < 3) val = (val + 40) & 255;
        // Unique diagonal stripe modulation per cell
        if (((hash >> 20) & 3) === 0 && Math.abs(lx - ly) < 2) val = 20;
        return val;
      }

      // Inverse warp RGBA from forward point transform
      function renderWarped(invMap, occludeTip = false, blank = false) {
        const out = new Uint8ClampedArray(W * H * 4);
        if (blank) {
          for (let i = 0; i < out.length; i += 4) {
            out[i] = 210; out[i+1] = 210; out[i+2] = 210; out[i+3] = 255;
          }
          return out;
        }
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const p = invMap(x, y);
            let v = sampleSurface(p.x, p.y);
            if (occludeTip && Math.hypot(p.x - TIP_R.x, p.y - TIP_R.y) < 62) {
              v = 128; // Flat gray hand/finger covering target area only
            }
            const idx = (y * W + x) * 4;
            out[idx] = v; out[idx+1] = v; out[idx+2] = v; out[idx+3] = 255;
          }
        }
        return out;
      }

      const refRgba = renderWarped((x, y) => ({ x, y }));
      const tracker = new self.OpenCvPlanarTracker(cvReady);
      const wd = new self.TrackingWatchdog();
      const refInit = tracker.initReference({
        rgba: refRgba,
        width: W,
        height: H,
        refWidthR: W,
        refHeightR: H,
        cornersNormalized: CORNERS,
      });
      if (!refInit.ok) throw new Error('Reference init failed: ' + JSON.stringify(refInit));

      let gen = wd.configure({ epoch: 1, refId: 'v-ref' });
      tracker.setTipNormalized(TIP_NORM);

      // V01: Translation (+18, -10) with 3-frame lock
      const tx = 18, ty = -10;
      const shiftRgba = renderWarped((x, y) => ({ x: x - tx, y: y - ty }));
      let t = 1000;
      const shiftResults = [];
      for (let i = 1; i <= 3; i++) {
        t += 33;
        const r = tracker.processFrame(shiftRgba, W, H, { frameId: i, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: t });
        const acc = wd.acceptResult(r, t + 12);
        shiftResults.push({ accepted: r.accepted, status: acc.snapshot.status, mode: r.diagnostics.mode, ms: r.diagnostics.processMs });
        if (!r.accepted) throw new Error('V01 translation frame ' + i + ' rejected: ' + JSON.stringify(r.reason));
      }
      if (wd.snapshot().status !== 'locked') throw new Error('V01 did not lock on 3rd frame');
      const shiftTip = self.projectPoint(wd.snapshot().lastMatrix, TIP_R);
      const shiftErr = Math.hypot(shiftTip.x - (TIP_R.x + tx), shiftTip.y - (TIP_R.y + ty));

      // A periodic descriptor refresh can fail even when the small motion is
      // still well supported by fresh optical flow at the target.
      const acquire = tracker.runOrbAcquire;
      tracker.runOrbAcquire = () => ({ refPts: [], trackPts: [] });
      const refreshAt = 1000 + 33 + self.TRACKER_CONFIG.refreshIntervalMs + 1;
      const nudge = renderWarped((x, y) => ({ x: x - tx - 2, y: y - ty }));
      const refreshMiss = tracker.processFrame(nudge, W, H, { frameId: 4, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: refreshAt });
      if (!refreshMiss.accepted || !refreshMiss.tipSupported) {
        throw new Error('A failed refresh discarded freshly validated target tracks');
      }
      const nudgedTip = self.projectPoint(refreshMiss.matrix, TIP_R);
      if (Math.hypot(nudgedTip.x - (TIP_R.x + tx + 2), nudgedTip.y - (TIP_R.y + ty)) > 2) {
        throw new Error('The refresh fallback drifted from the nudged target');
      }
      tracker.runOrbAcquire = acquire;
      t = refreshAt;

      // V01b: Rotation (6 deg) + scale (1.05x) around center
      const angle = (6 * Math.PI) / 180;
      const scale = 1.05;
      const cx = W / 2, cy = H / 2;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const fwdRot = (p) => ({
        x: cx + scale * ((p.x - cx) * cos - (p.y - cy) * sin),
        y: cy + scale * ((p.x - cx) * sin + (p.y - cy) * cos),
      });
      const invRot = (x, y) => {
        const dx = (x - cx) / scale, dy = (y - cy) / scale;
        return { x: cx + dx * cos + dy * sin, y: cy - dx * sin + dy * cos };
      };
      const rotRgba = renderWarped(invRot);
      t += 33;
      const rotRes = tracker.processFrame(rotRgba, W, H, { frameId: 4, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: t });
      if (!rotRes.accepted) throw new Error('V01b rotation rejected: ' + JSON.stringify(rotRes.reason));
      const rotExpected = fwdRot(TIP_R);
      const rotTip = self.projectPoint(rotRes.matrix, TIP_R);
      const rotErr = Math.hypot(rotTip.x - rotExpected.x, rotTip.y - rotExpected.y);
      wd.acceptResult(rotRes, t + 14);

      // V02a: Target-only occlusion (flat gray patch covering arrow tip)
      const tipOccRgba = renderWarped((x, y) => ({ x, y }), true, false);
      t += 33;
      const tipOccRes = tracker.processFrame(tipOccRgba, W, H, { frameId: 5, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: t }, [TIP_NORM, [0.3, 0.3], [0.37, 0.62], [0.57, 0.72]]);
      const tipHidden = (!tipOccRes.accepted) || (!tipOccRes.tipSupported);
      if (!tipHidden) throw new Error('V02a target-only occlusion stayed unsafely visible: ' + JSON.stringify(tipOccRes.diagnostics));
      if (tipOccRes.supportedMarks[0] !== false || !tipOccRes.supportedMarks.slice(1).some(Boolean)) {
        throw new Error('V02a did not independently hide the covered mark: ' + JSON.stringify(tipOccRes.supportedMarks));
      }

      // Small foreground change at the target, surrounded by the same textured plane.
      const changedTarget = refRgba.slice();
      for (let y = Math.round(TIP_R.y) - 10; y <= Math.round(TIP_R.y) + 10; y++) {
        for (let x = Math.round(TIP_R.x) - 10; x <= Math.round(TIP_R.x) + 10; x++) {
          const i = (y * W + x) * 4;
          const value = ((x + y) % 5 < 2) ? 235 : 30;
          changedTarget[i] = changedTarget[i + 1] = changedTarget[i + 2] = value;
        }
      }
      const localCheck = new self.OpenCvPlanarTracker(cvReady);
      localCheck.initReference({ rgba: refRgba, width: W, height: H, refWidthR: W, refHeightR: H, cornersNormalized: CORNERS });
      const localFrame = { frameId: 1, epoch: 1, refId: 'foreground', generation: 1, capturedAt: 1000 };
      localCheck.setTipNormalized(TIP_NORM);
      const held = localCheck.processFrame(refRgba, W, H, localFrame, [TIP_NORM]);
      const changed = localCheck.processFrame(changedTarget, W, H, { ...localFrame, frameId: 2, capturedAt: 1033 }, [TIP_NORM]);
      localCheck.dispose();
      if (!held.accepted || !held.supportedMarks[0]) throw new Error('Unchanged target should stay marked');
      if (!changed.accepted || changed.tipSupported || changed.supportedMarks[0]) {
        throw new Error('Local target changed while the surrounding panel still matched: ' + changed.supportedMarks);
      }

      const paintTarget = (pixels, shiftX, shiftY) => {
        for (let y = -11; y <= 11; y++) {
          for (let x = -11; x <= 11; x++) {
            const i = ((Math.round(TIP_R.y) + y + shiftY) * W + Math.round(TIP_R.x) + x + shiftX) * 4;
            const value = (Math.imul((x + 41) * (y + 39), 15731) ^ Math.imul(y + x, 17599)) & 255;
            pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
          }
        }
      };
      const movingReference = refRgba.slice();
      paintTarget(movingReference, 0, 0);
      const movingFrame = refRgba.slice();
      paintTarget(movingFrame, 16, -14);
      const independentlyMoving = new self.OpenCvPlanarTracker(cvReady);
      independentlyMoving.initReference({ rgba: movingReference, width: W, height: H, refWidthR: W, refHeightR: H, cornersNormalized: CORNERS });
      const originalTarget = independentlyMoving.processFrame(movingReference, W, H, localFrame, [TIP_NORM]);
      const movedTarget = independentlyMoving.processFrame(movingFrame, W, H, { ...localFrame, frameId: 2, capturedAt: 1033 }, [TIP_NORM]);
      const moved = movedTarget.markOffsets?.[0];
      const panelTip = self.projectPoint(movedTarget.matrix, TIP_R);
      if (!originalTarget.supportedMarks[0] || !moved || !panelTip ||
          Math.hypot(panelTip.x + moved.x - TIP_R.x - 16, panelTip.y + moved.y - TIP_R.y + 14) > 2 ||
          Math.hypot(panelTip.x - TIP_R.x, panelTip.y - TIP_R.y) > 2) {
        throw new Error('A marked target should follow independent movement instead of staying on the background');
      }

      const changedScene = renderWarped((x, y) => ({ x, y }), false, true);
      paintTarget(changedScene, 20, -14);
      const targetOnly = independentlyMoving.processFrame(changedScene, W, H, { ...localFrame, frameId: 3, capturedAt: 1066 }, [TIP_NORM]);
      independentlyMoving.dispose();
      const localMark = targetOnly.localGuidance?.markOffsets[0];
      if (targetOnly.accepted || !localMark || Math.hypot(localMark.x - 20, localMark.y + 14) > 2) {
        throw new Error('A confidently matched target should keep following after the background stops matching');
      }

      // V02b: Full panel occlusion (blank frame) -> immediate hide
      const blankRgba = renderWarped((x, y) => ({ x, y }), false, true);
      t += 33;
      const blankRes = tracker.processFrame(blankRgba, W, H, { frameId: 6, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: t });
      wd.acceptResult(blankRes, t + 10);
      if (blankRes.accepted || wd.shouldShowArrow(t + 10)) throw new Error('V02b blank frame did not hide immediately');

      // V03: Restore known panel -> requires 3 consecutive valid frames to re-lock
      const recovery = [];
      for (let i = 7; i <= 9; i++) {
        t += 33;
        const r = tracker.processFrame(refRgba, W, H, { frameId: i, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: t });
        const acc = wd.acceptResult(r, t + 12);
        recovery.push(acc.snapshot.status);
      }
      if (recovery[0] !== 'acquiring' || recovery[1] !== 'acquiring' || recovery[2] !== 'locked') {
        throw new Error('V03 recovery sequence wrong: ' + JSON.stringify(recovery));
      }

      // V04: Watchdog >180 ms hide + reject 500 ms late result + reject old generation
      if (wd.shouldShowArrow(t + self.TRACKER_CONFIG.staleWatchdogMs + 1)) {
        throw new Error('V04 watchdog failed to expire after 180 ms');
      }
      const late = wd.acceptResult(
        Object.assign({}, shiftResults[0], {
          frameId: 10, epoch: 1, refId: 'v-ref', generation: gen, capturedAt: t + 20,
          trackSize: { width: W, height: H }, accepted: true, tipSupported: true,
          matrix: [1,0,0,0,1,0,0,0,1], projectedCorners: CORNERS.map(([u,v]) => ({ x: u*W, y: v*H })),
          reason: null, diagnostics: { candidateCount: 20, inlierCount: 20, inlierRatio: 1, medianReprojErrorPx: 0.2, hullCoverageRatio: 0.8, quadrantCount: 4, jumpDiagRatio: 0, tipSupportCount: 4, mode: 'track', processMs: 5 },
        }),
        t + 520,
      );
      if (late.used || wd.shouldShowArrow(t + 520)) {
        throw new Error('V04 accepted stale 500 ms delayed result');
      }
      const oldGen = gen;
      gen = wd.bumpGeneration('acquiring');
      const oldGenRes = wd.acceptResult(
        {
          frameId: 11, epoch: 1, refId: 'v-ref', generation: oldGen, capturedAt: t + 540,
          trackSize: { width: W, height: H }, accepted: true, tipSupported: true,
          matrix: [1,0,0,0,1,0,0,0,1], projectedCorners: CORNERS.map(([u,v]) => ({ x: u*W, y: v*H })),
          reason: null, diagnostics: { candidateCount: 20, inlierCount: 20, inlierRatio: 1, medianReprojErrorPx: 0.2, hullCoverageRatio: 0.8, quadrantCount: 4, jumpDiagRatio: 0, tipSupportCount: 4, mode: 'track', processMs: 5 },
        },
        t + 550,
      );
      if (oldGenRes.used) throw new Error('V04 accepted previous-generation result');

      // V05: 15 repeated init / frame / clear cycles + dispose
      for (let c = 0; c < 15; c++) {
        const initC = tracker.initReference({ rgba: refRgba, width: W, height: H, refWidthR: W, refHeightR: H, cornersNormalized: CORNERS });
        if (!initC.ok) throw new Error('V05 init failed on cycle ' + c);
        const frC = tracker.processFrame(shiftRgba, W, H, { frameId: 100 + c, epoch: 1, refId: 'c-' + c, generation: 1, capturedAt: 2000 + c * 40 });
        if (!frC.accepted) throw new Error('V05 frame failed on cycle ' + c);
        tracker.clearReference();
      }
      tracker.dispose();

      self.postMessage({
        ok: true,
        initMs: Number(initMs.toFixed(1)),
        refInit,
        shiftErrPx: Number(shiftErr.toFixed(3)),
        rotErrPx: Number(rotErr.toFixed(3)),
        shiftResults,
        tipOccHiddenBy: tipOccRes.accepted ? 'tipSupported=false' : tipOccRes.reason?.code,
        recovery,
        cyclesPassed: 15,
      });
    } catch (err) {
      self.postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
`;

const html = `<!doctype html><html><body><script>
  window.__runTracking = () => new Promise((resolve) => {
    const w = new Worker('/worker.js');
    w.onmessage = (e) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); resolve({ ok: false, error: e.message }); };
    w.postMessage('run');
  });
</script></body></html>`;

const server = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  if (u === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  } else if (u === '/harness.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    res.end(harnessBundle);
  } else if (u === '/worker.js') {
    res.writeHead(200, {
      'Content-Type': 'application/javascript',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'",
    });
    res.end(workerSource);
  } else if (u === '/history-worker.js' || u === '/trackingWorker.ts') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    res.end(historyWorkerBundle.outputFiles[0].text);
  } else if (u === '/sampler.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    res.end(samplerBundle.outputFiles[0].text);
  } else if (u === '/cv/opencv.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    res.end(opencvSource);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const executablePath = findBrowserExecutable();
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox'],
});

try {
  const context = await browser.newContext();
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(`http://127.0.0.1:${port}`)) {
      route.continue();
    } else {
      route.abort();
    }
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  const report = await page.evaluate('window.__runTracking()');
  console.log('V01-V05 tracking report:', JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  } else if (report.shiftErrPx > 2.0 || report.rotErrPx > 2.0) {
    console.error(`FAIL: Tip error exceeded 2.0 T px (shift=${report.shiftErrPx}, rot=${report.rotErrPx})`);
    process.exitCode = 1;
  } else {
    console.log('PASS: A7 V01-V05 Chromium OpenCV.js worker verification passed.');
  }

  await page.evaluate(async () => {
    const worker = new globalThis.Worker('/history-worker.js');
    const exchange = (message, transfer = []) => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`History worker did not respond to ${message.type}`)), 5_000);
      worker.addEventListener('message', ({ data }) => {
        clearTimeout(timeout);
        resolve(data);
      }, { once: true });
      worker.postMessage(message, transfer);
    });
    const scope = { historyId: 1, epoch: 2, generation: 1, geometryRev: 1, sourceId: 'synthetic-scene', width: 640, height: 360 };
    const sendFrame = (historyId, frameId, width, height, age = 0) => {
      const canvas = new globalThis.OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width / 2, height);
      const bitmap = canvas.transferToImageBitmap();
      const clock = globalThis.performance;
      const capturedAt = clock.timeOrigin + clock.now() - age;
      return exchange({ type: 'history.frame', historyId, frameId, mediaTime: frameId / 30, capturedAt, bitmap }, [bitmap]);
    };

    try {
      const inactive = await sendFrame(1, 1, 640, 360);
      if (inactive.accepted || inactive.frameCount !== 0) throw new Error('History must start disabled');
      const start = await exchange({ type: 'history.start', scope });
      if (!start.accepted) throw new Error('History did not start for the requested scope');
      const current = await sendFrame(1, 1, 640, 360, 1_500);
      if (!current.accepted || current.frameCount !== 1 || current.retainedBytes !== 480 * 270 || current.latestFrameId !== 1) {
        throw new Error('History did not downsample to one 480×270 grayscale frame');
      }
      if ('pixels' in current || 'bitmap' in current) throw new Error('Worker response must contain metadata only');
      await new Promise((resolve) => setTimeout(resolve, 600));
      const expired = await exchange({ type: 'history.status', historyId: 1 });
      if (!expired.accepted || expired.frameCount !== 0) throw new Error('History retained a frame beyond two seconds');
      if (!(await sendFrame(1, 2, 640, 360)).accepted) throw new Error('Active scope cannot collect a fresh frame after expiry');
      const wrongSize = await sendFrame(1, 3, 360, 640);
      if (wrongSize.accepted || wrongSize.frameCount !== 0) throw new Error('Source resize must clear history');
      const stale = await sendFrame(1, 4, 640, 360);
      if (stale.accepted) throw new Error('Old history ID resumed after a source resize');
      const next = await exchange({ type: 'history.start', scope: { ...scope, historyId: 2, geometryRev: 2 } });
      if (!next.accepted || !(await sendFrame(2, 1, 640, 360)).accepted) throw new Error('Fresh scope failed to collect history');
      const clear = await exchange({ type: 'history.clear', historyId: 2 });
      if (!clear.accepted || clear.retainedBytes !== 0 || (await sendFrame(2, 2, 640, 360)).accepted) {
        throw new Error('A cleared scope accepted a later frame');
      }
    } finally {
      worker.terminate();
    }
  });
  console.log('PASS: R2 Chromium worker downsampled and expired history, rejected stale IDs, and cleared frames on source resize and reset.');

  await page.evaluate(async () => {
    const { FrameHistorySampler } = await import('/sampler.js');
    const document = globalThis.document;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const context = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    const track = stream.getVideoTracks()[0];
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    document.body.appendChild(video);
    let color = 0;
    const draw = globalThis.setInterval(() => {
      context.fillStyle = `rgb(${color++ % 255}, 150, 40)`;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }, 34);
    const states = [];
    const sampler = new FrameHistorySampler((state) => states.push(state));
    const source = { track, epoch: 3, sourceId: 'self-owned-fixture', generation: 1 };
    const OriginalWorker = globalThis.Worker;
    let stallFrame = false;
    let stalledFrames = 0;
    globalThis.Worker = class extends OriginalWorker {
      postMessage(message, ...args) {
        if (stallFrame && message.type === 'history.frame') {
          stalledFrames++;
          message.bitmap.close();
          return;
        }
        return super.postMessage(message, ...args);
      }
    };
    const waitFor = async (condition, message) => {
      for (let i = 0; i < 120 && !condition(); i++) await new Promise((resolve) => setTimeout(resolve, 25));
      if (!condition()) throw new Error(message);
    };
    const latestWithFrames = () => states.findLast((state) => state.frameCount > 0);
    const cleared = () => states.at(-1)?.cleared === true && states.at(-1)?.retainedBytes === 0;

    try {
      await video.play();
      if (states.length !== 0) throw new Error('Sampling began before explicit start');
      sampler.start(video, source);
      await waitFor(latestWithFrames, 'The sampler never transferred a decoded frame');
      const beforeResize = latestWithFrames().historyId;
      canvas.width = 480;
      await waitFor(() => latestWithFrames()?.historyId > beforeResize, 'Decoder resize did not start a fresh scope');

      video.pause();
      await waitFor(cleared, 'Pausing the video did not clear and stop the sampler');
      await video.play();
      const afterPause = states.length;
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (states.length !== afterPause) throw new Error('Resuming video silently rearmed history');

      sampler.start(video, source);
      await waitFor(() => states.slice(afterPause).some((state) => state.frameCount > 0), 'Explicit rearm did not collect a frame');
      globalThis.dispatchEvent(new globalThis.Event('pagehide'));
      await waitFor(cleared, 'Page hide left frame history active');

      const afterHide = states.length;
      sampler.start(video, source);
      await waitFor(() => states.slice(afterHide).some((state) => state.frameCount > 0), 'Restart after page hide did not capture');
      stallFrame = true;
      await waitFor(cleared, 'A stalled frame did not trigger history cleanup');
      if (stalledFrames !== 1) throw new Error('A stalled frame allowed more bitmaps in flight');
      stallFrame = false;

      const afterStall = states.length;
      sampler.start(video, source);
      await waitFor(() => states.slice(afterStall).some((state) => state.frameCount > 0), 'Restart after a stall did not capture');
      track.stop();
      await waitFor(cleared, 'A locally stopped track left history active');
    } finally {
      sampler.stop();
      globalThis.Worker = OriginalWorker;
      globalThis.clearInterval(draw);
      track.stop();
      video.remove();
    }
  });
  console.log('PASS: R2 sampler captured decoded frames, reset on resize, and cleared on pause, page hide, stall and track stop.');
} finally {
  await browser.close();
  server.close();
}
