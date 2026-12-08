// Smoke check for the API contract the E2E seed/auth helpers rely on.
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const { test, before, after } = require('node:test');

const PORT = 3999;
const base = `http://localhost:${PORT}`;
let proc;

before(async () => {
  proc = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
after(() => proc.kill());

const login = async (email) => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Demo@123' }),
  });
  assert.strictEqual(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
};

test('/api/me is 401 without a live session', async () => {
  assert.strictEqual((await fetch(`${base}/api/me`)).status, 401);
  assert.strictEqual((await fetch(`${base}/api/me`, { headers: { Cookie: 'leave_sid=stale' } })).status, 401);
});

test('employee seeds and deletes a request; manager approves one', async () => {
  const emp = await login('nhanvien@demo.local');
  const mgr = await login('quanly@demo.local');
  const create = await fetch(`${base}/api/leave-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: emp },
    body: JSON.stringify({ fromDate: '2026-12-01', toDate: '2026-12-02', reason: 'seed' }),
  });
  assert.strictEqual(create.status, 201);
  const { data } = await create.json();
  assert.strictEqual(data.status, 'pending');

  const bad = await fetch(`${base}/api/leave-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: emp },
    body: JSON.stringify({ fromDate: '2026-12-05', toDate: '2026-12-01', reason: 'x' }),
  });
  assert.strictEqual(bad.status, 422);

  const approve = await fetch(`${base}/api/leave-requests/${data.id}/approve`, {
    method: 'POST',
    headers: { Cookie: mgr },
  });
  assert.strictEqual(approve.status, 200);
  assert.strictEqual(
    (await fetch(`${base}/api/leave-requests/${data.id}/approve`, { method: 'POST', headers: { Cookie: emp } })).status,
    403
  );

  assert.strictEqual(
    (await fetch(`${base}/api/leave-requests/${data.id}`, { method: 'DELETE', headers: { Cookie: emp } })).status,
    204
  );
  assert.strictEqual(
    (await fetch(`${base}/api/leave-requests/${data.id}`, { method: 'DELETE', headers: { Cookie: emp } })).status,
    404
  );
});
