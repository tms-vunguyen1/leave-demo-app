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

// ---------- demo switches (off by default) ----------
async function startWith(port, env) {
  const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: port, ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/health`)).ok) return p;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  p.kill();
  throw new Error('server did not start');
}
const loginAt = (port, email) =>
  fetch(`http://localhost:${port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Demo@123' }),
  });
const meAt = async (port, cookie) =>
  (await fetch(`http://localhost:${port}/api/me`, { headers: { Cookie: cookie } })).status;
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];

test('defaults: 3 extra employees only, a session outlives a second login', async () => {
  assert.strictEqual((await loginAt(PORT, 'nhanvien4@demo.local')).status, 200);
  assert.strictEqual((await loginAt(PORT, 'nhanvien5@demo.local')).status, 401);
  const first = cookieOf(await loginAt(PORT, 'nhanvien@demo.local'));
  await loginAt(PORT, 'nhanvien@demo.local');
  assert.strictEqual(await meAt(PORT, first), 200);
});

test('DEMO_EXTRA_EMPLOYEES=2 adds nhanvien2 and nhanvien3 only', async () => {
  const p = await startWith(3998, { DEMO_EXTRA_EMPLOYEES: '2' });
  try {
    for (const email of ['nhanvien2@demo.local', 'nhanvien3@demo.local']) {
      const res = await loginAt(3998, email);
      assert.strictEqual(res.status, 200);
      assert.strictEqual((await res.json()).data.role, 'employee');
    }
    assert.strictEqual((await loginAt(3998, 'nhanvien4@demo.local')).status, 401);
  } finally {
    p.kill();
  }
});

test('SESSION_TTL_SEC=1 expires the session', async () => {
  const p = await startWith(3997, { SESSION_TTL_SEC: '1' });
  try {
    const c = cookieOf(await loginAt(3997, 'quanly@demo.local'));
    assert.strictEqual(await meAt(3997, c), 200);
    await new Promise((r) => setTimeout(r, 1200));
    assert.strictEqual(await meAt(3997, c), 401);
  } finally {
    p.kill();
  }
});

test('SINGLE_SESSION=1 ends the earlier session of the same user only', async () => {
  const p = await startWith(3996, { SINGLE_SESSION: '1' });
  try {
    const first = cookieOf(await loginAt(3996, 'nhanvien@demo.local'));
    const other = cookieOf(await loginAt(3996, 'quanly@demo.local'));
    const second = cookieOf(await loginAt(3996, 'nhanvien@demo.local'));
    assert.strictEqual(await meAt(3996, first), 401);
    assert.strictEqual(await meAt(3996, second), 200);
    assert.strictEqual(await meAt(3996, other), 200);
  } finally {
    p.kill();
  }
});

test('long leave (4+ days) needs a senior manager to approve', async () => {
  const emp = cookieOf(await loginAt(PORT, 'nhanvien@demo.local'));
  const created = await fetch(`${base}/api/leave-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: emp },
    body: JSON.stringify({ fromDate: '2027-03-01', toDate: '2027-03-05', reason: 'smoke long' }),
  });
  const { id } = (await created.json()).data;
  const approve = async (email) =>
    (await fetch(`${base}/api/leave-requests/${id}/approve`, { method: 'POST', headers: { Cookie: cookieOf(await loginAt(PORT, email)) } })).status;
  assert.strictEqual(await approve('quanly@demo.local'), 403);
  assert.strictEqual(await approve('quanly2@demo.local'), 200);
});
