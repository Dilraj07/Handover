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
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 5000))]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
}

function extractCookiePair(res) {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw, 'expected Set-Cookie header');
  return raw.split(';')[0];
}

async function openRoomSocket(baseUrl, roomId, cookie, origin) {
  const wsUrl = `${baseUrl.replace(/^http/, 'ws')}/api/v1/rooms/${roomId}/socket`;
  const ws = new WebSocket(wsUrl, {
    headers: {
      Origin: origin,
      Cookie: cookie,
    },
  });

  const messages = [];
  const waiters = [];
  let closed = false;
  let closeCode = null;

  ws.addEventListener('message', (event) => {
    const parsed = JSON.parse(String(event.data));
    if (waiters.length > 0) {
      const w = waiters.shift();
      clearTimeout(w.timer);
      w.resolve(parsed);
    } else {
      messages.push(parsed);
    }
  });
  ws.addEventListener('close', (event) => {
    closed = true;
    closeCode = event.code;
    while (waiters.length > 0) {
      const w = waiters.shift();
      clearTimeout(w.timer);
      w.reject(new Error(`WebSocket closed (${event.code})`));
    }
  });

  await new Promise((resolve, reject) => {
    const onOpen = () => {
      ws.removeEventListener('error', onErr);
      resolve();
    };
    const onErr = (ev) => {
      ws.removeEventListener('open', onOpen);
      reject(new Error(`WebSocket failed to open: ${ev.message ?? 'error'}`));
    };
    ws.addEventListener('open', onOpen, { once: true });
    ws.addEventListener('error', onErr, { once: true });
  });

  return {
    ws,
    isClosed: () => closed,
    closeCode: () => closeCode,
    nextMessage(timeoutMs = 5000) {
      if (messages.length > 0) return Promise.resolve(messages.shift());
      if (closed) return Promise.reject(new Error(`WebSocket already closed (${closeCode})`));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((item) => item.resolve === resolve);
          if (idx !== -1) waiters.splice(idx, 1);
          reject(new Error('Timed out waiting for WebSocket message'));
        }, timeoutMs);
        waiters.push({ resolve, reject, timer });
      });
    },
    waitClose(timeoutMs = 5000) {
      if (closed) return Promise.resolve(closeCode);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS close')), timeoutMs);
        ws.addEventListener('close', (ev) => {
          clearTimeout(timer);
          resolve(ev.code);
        });
      });
    },
  };
}

async function createRoom(baseUrl, ip) {
  const res = await fetch(`${baseUrl}/api/v1/rooms`, {
    method: 'POST',
    headers: {
      Origin: baseUrl,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
    },
    body: '{}',
  });
  assert.equal(res.status, 201, `POST /rooms status for ${ip}`);
  const data = await res.json();
  return { ...data, cookie: extractCookiePair(res) };
}

async function verifyGuidanceCapabilities(baseUrl) {
  const cases = [[false, false], [true, false], [false, true], [true, true]];
  for (const [index, [learnerV2, helperV2]] of cases.entries()) {
    const learner = await createRoom(baseUrl, `192.0.2.${index + 1}`);
    const roomUrl = `${baseUrl}/api/v1/rooms/${learner.roomId}`;
    const redeem = await fetch(`${roomUrl}/redeem`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteSecret: learner.inviteSecret }),
    });
    assert.equal(redeem.status, 201);
    const helper = { ...await redeem.json(), cookie: extractCookiePair(redeem) };
    const headers = (member) => ({ Origin: baseUrl, Cookie: member.cookie, 'X-CSRF': member.csrf });
    const capabilitiesUrl = `${roomUrl}/guidance-capabilities`;
    const read = (member) => fetch(capabilitiesUrl, { headers: headers(member) });
    const offer = (member, epoch, features, overrides) => fetch(capabilitiesUrl, {
      method: 'PUT',
      headers: { ...headers(member), 'Content-Type': 'application/json', ...overrides },
      body: JSON.stringify({ epoch, supportedGuidanceVersions: [1, 2], features }),
    });

    assert.equal((await fetch(capabilitiesUrl)).status, 401, 'capabilities require room membership');
    assert.equal((await read(helper)).status, 403, 'pending helpers cannot discover capabilities');
    const decision = await fetch(`${roomUrl}/decision`, {
      method: 'POST',
      headers: { ...headers(learner), 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendingId: helper.pendingId, approve: true }),
    });
    assert.equal(decision.status, 200);
    const { epoch } = await decision.json();
    const learnerSocket = await openRoomSocket(baseUrl, learner.roomId, learner.cookie, baseUrl);
    const helperSocket = await openRoomSocket(baseUrl, learner.roomId, helper.cookie, baseUrl);

    if (learnerV2) assert.equal((await offer(learner, epoch, ['liveSelection', 'objectTracking', 'actions'])).status, 200);
    if (helperV2) assert.equal((await offer(helper, epoch, ['liveSelection', 'actions'])).status, 200);
    const v2Common = learnerV2 && helperV2;
    for (const member of [learner, helper]) {
      const res = await read(member);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await res.json(), {
        epoch,
        commonGuidanceVersion: v2Common ? 2 : 1,
        commonFeatures: v2Common ? ['liveSelection'] : [],
      });
    }
    for (const socket of [learnerSocket, helperSocket]) {
      const state = await socket.nextMessage();
      assert.deepEqual(Object.keys(state.body).sort(), ['expiresAt', 'state']);
      assert.equal(state.kind, 'state');
      socket.ws.send(JSON.stringify({ v: 1, kind: 'ping', epoch, seq: 1, body: {} }));
      assert.equal((await socket.nextMessage()).kind, 'pong', 'legacy signaling receives only legacy records');
    }

    if (v2Common) {
      assert.equal((await offer(helper, epoch, ['liveSelection'], { 'X-CSRF': 'invalid' })).status, 403);
      assert.equal((await offer(helper, epoch, ['liveSelection'], { Origin: 'https://other.example' })).status, 403);
      assert.equal((await offer(helper, epoch, [0])).status, 400);
      assert.equal((await offer(helper, epoch, ['actions', 'liveSelection'])).status, 200, 'identical offers can be retried');
      assert.equal((await offer(helper, epoch, ['liveSelection', 'objectTracking'])).status, 409, 'offers are fixed within an epoch');
      const oversized = await fetch(capabilitiesUrl, {
        method: 'PUT',
        headers: { ...headers(helper), 'Content-Type': 'application/json' },
        body: ' '.repeat(513),
      });
      assert.equal(oversized.status, 413);
      const replacement = await openRoomSocket(baseUrl, learner.roomId, helper.cookie, baseUrl);
      const reset = await learnerSocket.nextMessage();
      assert.equal(reset.kind, 'reset');
      assert.equal(reset.epoch, epoch + 1);
      assert.equal((await offer(helper, epoch, ['liveSelection'])).status, 409, 'old-epoch offers are rejected');
      const current = await read(learner);
      assert.deepEqual(await current.json(), { epoch: reset.epoch, commonGuidanceVersion: 1, commonFeatures: [] });
      const allFeatures = ['liveSelection', 'objectTracking', 'actions'];
      assert.equal((await offer(learner, reset.epoch, allFeatures)).status, 200);
      const renegotiated = await offer(helper, reset.epoch, allFeatures, { 'X-Guidance-Features': allFeatures.join(',') });
      assert.equal(renegotiated.status, 200);
      assert.deepEqual(await renegotiated.json(), {
        epoch: reset.epoch, commonGuidanceVersion: 2, commonFeatures: ['liveSelection', 'objectTracking'],
      }, 'the default-off action switch takes precedence over both offers');
      replacement.ws.close();
    }

    assert.equal((await fetch(roomUrl, { method: 'DELETE', headers: headers(learner) })).status, 200);
  }
  console.log('PASS: P01 capabilities matrix covered four pairings and a fresh epoch with v1 signaling intact');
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
      '--var', 'ENABLE_GUIDANCE_V2:true',
      '--var', 'ENABLE_LIVE_SELECTION:true',
      '--var', 'ENABLE_OBJECT_TRACKING:true',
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

    // Baseline health & static asset checks
    const healthRes = await fetch(`${baseUrl}/healthz`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.protocolVersion, 1);

    const readyRes = await fetch(`${baseUrl}/readyz`);
    assert.equal(readyRes.status, 200);
    const readyBody = await readyRes.json();
    assert.equal(readyBody.status, 'ready');
    assert.equal(readyBody.checks.roomsBinding, 'ok');

    const api404 = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(api404.status, 404);
    assert.match(api404.headers.get('content-type') ?? '', /^application\/json/);

    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /Handover/);

    // R01: No media before approval; reject revokes credential & invite cannot be reused
    const r1 = await createRoom(baseUrl, '198.51.100.1');
    const redeem1Res = await fetch(`${baseUrl}/api/v1/rooms/${r1.roomId}/redeem`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.2' },
      body: JSON.stringify({ inviteSecret: r1.inviteSecret }),
    });
    assert.equal(redeem1Res.status, 201);
    const redeem1 = await redeem1Res.json();
    const pendingCookie1 = extractCookiePair(redeem1Res);
    assert.match(redeem1.pairingPhrase, /^[a-z]+-[a-z]+-[a-z]+$/);

    const pendingWs = await openRoomSocket(baseUrl, r1.roomId, pendingCookie1, baseUrl);
    const initialPendingMsg = await pendingWs.nextMessage();
    assert.equal(initialPendingMsg.kind, 'state');
    assert.equal(initialPendingMsg.body.state, 'PENDING');

    // Attempt to send SDP offer while pending -> must be closed immediately
    pendingWs.ws.send(
      JSON.stringify({
        v: 1,
        kind: 'description',
        epoch: initialPendingMsg.epoch,
        seq: 1,
        body: { type: 'offer', sdp: 'v=0', negotiationId: '1013a188-8b1b-473f-9c4e-1fe126403e54' },
      }),
    );
    const closeCode = await pendingWs.waitClose();
    assert.equal(closeCode, 1008, 'pending socket sending SDP must be closed with policy violation');

    // Reject pending helper
    const rejectRes = await fetch(`${baseUrl}/api/v1/rooms/${r1.roomId}/decision`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
        Cookie: r1.cookie,
        'X-CSRF': r1.csrf,
      },
      body: JSON.stringify({ pendingId: redeem1.pendingId, approve: false }),
    });
    assert.equal(rejectRes.status, 200);
    assert.equal((await rejectRes.json()).state, 'WAITING');

    // Rejected credential must fail
    const rejectedGet = await fetch(`${baseUrl}/api/v1/rooms/${r1.roomId}`, {
      headers: { Cookie: pendingCookie1 },
    });
    assert.equal(rejectedGet.status, 401);

    // Old invite must fail
    const reuseInvite = await fetch(`${baseUrl}/api/v1/rooms/${r1.roomId}/redeem`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.3' },
      body: JSON.stringify({ inviteSecret: r1.inviteSecret }),
    });
    assert.equal(reuseInvite.status, 410);

    // R02: 20 concurrent redemptions for one fresh invitation -> exactly 1 winner
    const r2 = await createRoom(baseUrl, '198.51.100.10');
    const raceResults = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}/redeem`, {
          method: 'POST',
          headers: {
            Origin: baseUrl,
            'Content-Type': 'application/json',
            'CF-Connecting-IP': `198.51.100.${50 + i}`,
          },
          body: JSON.stringify({ inviteSecret: r2.inviteSecret }),
        }).then(async (res) => ({ status: res.status, cookie: res.headers.get('set-cookie'), body: await res.json() })),
      ),
    );
    const winners = raceResults.filter((r) => r.status === 201);
    const losers = raceResults.filter((r) => r.status !== 201);
    assert.equal(winners.length, 1, 'exactly 1 concurrent redeem must win');
    assert.equal(losers.length, 19, 'all other 19 concurrent redeems must fail');
    assert.ok(losers.every((r) => r.status === 409), 'losers must get 409 conflict');

    // R03: Auth, CSRF, role checks, and no inviteSecret leakage on GET state
    const noCookie = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}`);
    assert.equal(noCookie.status, 401);

    const stateRes = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}`, {
      headers: { Cookie: r2.cookie },
    });
    assert.equal(stateRes.status, 200);
    const stateBody = await stateRes.json();
    assert.equal(stateBody.role, 'learner');
    assert.equal(stateBody.inviteSecret, undefined, 'GET state must never leak inviteSecret');

    const badCsrf = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}/decision`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
        Cookie: r2.cookie,
        'X-CSRF': 'wrong_csrf_token_1234',
      },
      body: JSON.stringify({ pendingId: winners[0].body.pendingId, approve: true }),
    });
    assert.equal(badCsrf.status, 403);

    const helperTriesApprove = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}/decision`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
        Cookie: winners[0].cookie.split(';')[0],
        'X-CSRF': winners[0].body.csrf,
      },
      body: JSON.stringify({ pendingId: winners[0].body.pendingId, approve: true }),
    });
    assert.equal(helperTriesApprove.status, 403);

    // R04: Bad Origin, oversized WS frame, unknown room
    const badOrigin = await fetch(`${baseUrl}/api/v1/rooms`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.90' },
      body: '{}',
    });
    assert.equal(badOrigin.status, 403);

    const unknownRoom = await fetch(`${baseUrl}/api/v1/rooms/${'f'.repeat(32)}`, {
      headers: { Cookie: r2.cookie },
    });
    assert.equal(unknownRoom.status, 404);

    // Approve r2 winner and test signaling + oversized frame
    const approveR2 = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}/decision`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
        Cookie: r2.cookie,
        'X-CSRF': r2.csrf,
      },
      body: JSON.stringify({ pendingId: winners[0].body.pendingId, approve: true }),
    });
    assert.equal(approveR2.status, 200);
    const approvedInfo = await approveR2.json();
    assert.equal(approvedInfo.state, 'APPROVED');

    // R05: Two approved rooms stay isolated; signaling flows only within its own room
    const r5 = await createRoom(baseUrl, '198.51.100.91');
    const r5RedeemRes = await fetch(`${baseUrl}/api/v1/rooms/${r5.roomId}/redeem`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.92' },
      body: JSON.stringify({ inviteSecret: r5.inviteSecret }),
    });
    const r5Redeem = await r5RedeemRes.json();
    const r5HelperCookie = extractCookiePair(r5RedeemRes);
    await fetch(`${baseUrl}/api/v1/rooms/${r5.roomId}/decision`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
        Cookie: r5.cookie,
        'X-CSRF': r5.csrf,
      },
      body: JSON.stringify({ pendingId: r5Redeem.pendingId, approve: true }),
    });

    const learner2Ws = await openRoomSocket(baseUrl, r2.roomId, r2.cookie, baseUrl);
    const helper2Ws = await openRoomSocket(baseUrl, r2.roomId, winners[0].cookie.split(';')[0], baseUrl);
    const learner5Ws = await openRoomSocket(baseUrl, r5.roomId, r5.cookie, baseUrl);
    await learner2Ws.nextMessage(); // state
    await helper2Ws.nextMessage(); // state
    await learner5Ws.nextMessage(); // state

    // Valid offer in room 2 reaches helper 2 (and not room 5)
    learner2Ws.ws.send(
      JSON.stringify({
        v: 1,
        kind: 'description',
        epoch: approvedInfo.epoch,
        seq: 1,
        body: {
          type: 'offer',
          sdp: 'v=0\r\ns=room2-only\r\n',
          negotiationId: '1013a188-8b1b-473f-9c4e-1fe126403e54',
        },
      }),
    );
    const forwarded = await helper2Ws.nextMessage();
    assert.equal(forwarded.kind, 'description');
    assert.equal(forwarded.body.sdp, 'v=0\r\ns=room2-only\r\n');

    // Oversized frame closes socket with 1009
    helper2Ws.ws.send('x'.repeat(65 * 1024));
    const oversizedClose = await helper2Ws.waitClose();
    assert.equal(oversizedClose, 1009, 'oversized WS frame must close with 1009');

    // Deleting room 2 ends it without affecting room 5
    const delR2 = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}`, {
      method: 'DELETE',
      headers: { Origin: baseUrl, Cookie: r2.cookie, 'X-CSRF': r2.csrf },
    });
    assert.equal(delR2.status, 200);
    assert.equal((await delR2.json()).state, 'ENDED');

    const r5StillAlive = await fetch(`${baseUrl}/api/v1/rooms/${r5.roomId}`, {
      headers: { Cookie: r5.cookie },
    });
    assert.equal(r5StillAlive.status, 200);
    assert.equal((await r5StillAlive.json()).state, 'APPROVED');

    // Room 5 helper cookie cannot read room 2
    const crossRoom = await fetch(`${baseUrl}/api/v1/rooms/${r2.roomId}`, {
      headers: { Cookie: r5HelperCookie },
    });
    assert.equal(crossRoom.status, 401);

    // Cleanly close remaining sockets
    learner2Ws.ws.close();
    learner5Ws.ws.close();

    await verifyGuidanceCapabilities(baseUrl);
    console.log(`PASS: test:rooms (baseline + R01–R05 verified against real local Wrangler at ${baseUrl})`);
  } catch (err) {
    console.error('FAIL: test:rooms failed.');
    console.error(logs.join('').replace(/(\/api\/v[12]\/rooms\/|\/join\/)[a-z0-9-]+/gi, '$1[redacted]'));
    throw err;
  } finally {
    await stopChild(child);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
