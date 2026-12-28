import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const signalDir = join(root, 'apps', 'signal');
const wranglerBin = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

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
    await Promise.race([
      once(child, 'exit'),
      new Promise((r) => setTimeout(r, 5000)),
    ]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
}

async function main() {
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const logs = [];

  const child = spawn(
    process.execPath,
    [
      wranglerBin,
      'dev',
      '--local',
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

  child.stdout.on('data', (chunk) => logs.push(chunk.toString('utf8')));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString('utf8')));

  try {
    await waitForHealth(baseUrl);

    // 1. /healthz
    const healthRes = await fetch(`${baseUrl}/healthz`);
    assert.equal(healthRes.status, 200, '/healthz status');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.protocolVersion, 1);

    // 2. /readyz (also exercises real local SQLite Durable Object binding)
    const readyRes = await fetch(`${baseUrl}/readyz`);
    assert.equal(readyRes.status, 200, '/readyz status');
    const readyBody = await readyRes.json();
    assert.equal(readyBody.status, 'ready');
    assert.equal(readyBody.checks.config, 'ok');
    assert.equal(readyBody.checks.roomsBinding, 'ok');
    assert.equal(readyBody.checks.turn, 'unconfigured');
    assert.equal(readyBody.checks.library, 'disabled');

    // 3. Unknown /api/v1/* must return JSON error envelope, never SPA HTML
    const api404 = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(api404.status, 404, 'unknown API route must be 404');
    assert.match(api404.headers.get('content-type') ?? '', /^application\/json/);
    const api404Body = await api404.json();
    assert.equal(api404Body.error.code, 'NOT_FOUND');
    assert.equal(api404Body.error.retryable, false);
    assert.ok(api404Body.error.requestId);

    // 4. Static web asset / returns HTML
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200, '/ status');
    assert.match(homeRes.headers.get('content-type') ?? '', /^text\/html/);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /Handover/);

    // 5. SPA fallback serves index.html for client routes
    const spaRes = await fetch(`${baseUrl}/join/sample-route`);
    assert.equal(spaRes.status, 200, 'SPA route status');
    assert.match(spaRes.headers.get('content-type') ?? '', /^text\/html/);

    console.log(`PASS: test:rooms (5/5 checks passed against real local Wrangler at ${baseUrl})`);
  } catch (err) {
    console.error('FAIL: test:rooms failed.');
    console.error(logs.join(''));
    throw err;
  } finally {
    await stopChild(child);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
