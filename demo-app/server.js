// Leave request demo app — Node stdlib only, in-memory data (restart = reset).
// Target app for the automation-test demo; not production code.
const crypto = require('node:crypto');
const http = require('node:http');

const PORT = Number(process.env.PORT) || 3000;
const COOKIE = 'leave_sid';

// APP_VERSION=v2: release 2 (client-side toast for a created request, reworded approve toast).
const IS_V2 = process.env.APP_VERSION === 'v2';
const MSG = {
  created: 'Đã gửi đơn thành công',
  approved: IS_V2 ? 'Duyệt đơn thành công' : 'Đã duyệt đơn',
  rejected: 'Đã từ chối đơn',
  loginFailed: 'Sai email hoặc mật khẩu',
};
const CREATED_TOAST_DELAY_MS = IS_V2 ? 3000 : 0; // v1: server-rendered; v2: client-side toast

const STATUS = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };

const users = [
  {
    id: 1,
    email: 'nhanvien@demo.local',
    password: process.env.DEMO_EMPLOYEE_PASSWORD || 'Demo@123',
    name: 'Nguyễn Văn An',
    role: 'employee',
  },
  {
    id: 2,
    email: 'quanly@demo.local',
    password: process.env.DEMO_MANAGER_PASSWORD || 'Demo@123',
    name: 'Trần Thị Bình',
    role: 'manager',
    canApproveLong: false, // quản lý thường: chỉ duyệt đơn dưới LONG_LEAVE_DAYS ngày
  },
  {
    id: 3,
    email: 'quanly2@demo.local',
    password: process.env.DEMO_MANAGER_PASSWORD || 'Demo@123',
    name: 'Lê Văn Cường',
    role: 'manager',
    canApproveLong: true, // quản lý cấp cao: duyệt được cả đơn dài ngày
  },
];
const LONG_LEAVE_DAYS = 4; // đơn từ 4 ngày trở lên cần quản lý cấp cao duyệt
const HOME = { employee: '/requests', manager: '/approvals' };

// Demo switches for the phase-2 runs — all off by default, so the app behaves exactly as before.
// DEMO_EXTRA_EMPLOYEES=N  N more employees nhanvien2..nhanvien<N+1>@demo.local (same password), for
//                         one account per parallel worker.
// SESSION_TTL_SEC=N       a session dies N seconds after login (/api/me → 401), to make a cached session stale.
// SINGLE_SESSION=1        a new login ends that user's earlier sessions, so two workers sharing one
//                         account log each other out.
const EXTRA_EMPLOYEES = Math.max(0, Number(process.env.DEMO_EXTRA_EMPLOYEES ?? 3));
const SESSION_TTL_MS = Math.max(0, Number(process.env.SESSION_TTL_SEC) || 0) * 1000;
const SINGLE_SESSION = process.env.SINGLE_SESSION === '1';
for (let i = 2; i <= EXTRA_EMPLOYEES + 1; i++) {
  users.push({
    id: users.length + 1,
    email: `nhanvien${i}@demo.local`,
    password: process.env.DEMO_EMPLOYEE_PASSWORD || 'Demo@123',
    name: `Nhân viên ${i}`,
    role: 'employee',
  });
}

let nextId = 1;
const requests = [];
function addRequest({ userId, fromDate, toDate, reason, status = 'pending' }) {
  const r = { id: nextId++, userId, fromDate, toDate, reason, status };
  requests.push(r);
  return r;
}
addRequest({ userId: 1, fromDate: '2026-11-03', toDate: '2026-11-04', reason: 'Việc gia đình', status: 'approved' });
addRequest({ userId: 1, fromDate: '2026-11-20', toDate: '2026-11-20', reason: 'Khám sức khoẻ', status: 'rejected' });
addRequest({ userId: 1, fromDate: '2026-12-22', toDate: '2026-12-23', reason: 'Về quê', status: 'pending' });

const sessions = new Map(); // sid -> { userId, expiresAt }

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const days = (r) => Math.round((Date.parse(r.toDate) - Date.parse(r.fromDate)) / 86400000) + 1;
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s));

function currentUser(req) {
  const sid = (req.headers.cookie || '')
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const s = sessions.get(sid);
  if (s && s.expiresAt && Date.now() >= s.expiresAt) sessions.delete(sid);
  return sessions.has(sid) ? users.find((u) => u.id === s.userId) : undefined;
}

// One console line per login / API write, so a demo can show what the test run did to the app.
const log = (msg) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${msg}`);

function startSession(res, user, via) {
  log(`[đăng nhập] ${via.padEnd(4)} ${user.email}`);
  if (SINGLE_SESSION) for (const [k, s] of sessions) if (s.userId === user.id) sessions.delete(k);
  const sid = crypto.randomUUID();
  sessions.set(sid, { userId: user.id, expiresAt: SESSION_TTL_MS ? Date.now() + SESSION_TTL_MS : 0 });
  res.setHeader('Set-Cookie', `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax`);
}

function send(res, status, body, type = 'text/html; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(body);
}
const json = (res, status, data) =>
  send(res, status, data === undefined ? '' : JSON.stringify(data), 'application/json; charset=utf-8');
const redirect = (res, to) => {
  res.writeHead(302, { Location: to });
  res.end();
};

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  if ((req.headers['content-type'] || '').includes('application/json')) {
    try {
      return JSON.parse(raw || '{}');
    } catch {
      return null;
    }
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

function validate({ fromDate, toDate, reason }) {
  if (!isDate(fromDate) || !isDate(toDate)) return 'Vui lòng nhập ngày bắt đầu và ngày kết thúc';
  if (toDate < fromDate) return 'Ngày kết thúc không hợp lệ';
  if (!String(reason || '').trim()) return 'Vui lòng nhập lý do';
  return null;
}

// ---------- views ----------
const CSS = `
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;background:#f4f6f8;color:#1f2933}
header{background:#1d4ed8;color:#fff;padding:12px 24px;display:flex;justify-content:space-between;align-items:center}
header a,header button{color:#fff;background:none;border:0;font:inherit;cursor:pointer;text-decoration:none;margin-left:16px}
main{max-width:880px;margin:24px auto;background:#fff;padding:24px;border-radius:8px;box-shadow:0 1px 3px #0002}
h1{font-size:22px;margin-top:0}
table{width:100%;border-collapse:collapse;margin-top:16px}th,td{text-align:left;padding:8px;border-bottom:1px solid #e5e7eb}
label{display:block;margin:12px 0 4px;font-weight:600}
input,textarea,select{font:inherit;padding:8px;border:1px solid #cbd5e1;border-radius:6px;width:100%;box-sizing:border-box}
select{width:auto}
.btn{background:#1d4ed8;color:#fff;border:0;border-radius:6px;padding:8px 16px;font:inherit;cursor:pointer;text-decoration:none;display:inline-block}
.btn.secondary{background:#64748b}.btn.danger{background:#dc2626}
.flash{padding:10px 14px;border-radius:6px;margin-bottom:16px;background:#dcfce7;color:#166534}
.error{padding:10px 14px;border-radius:6px;margin-bottom:16px;background:#fee2e2;color:#991b1b}
.toolbar{display:flex;gap:12px;align-items:center;justify-content:space-between}
.badge{padding:2px 8px;border-radius:10px;font-size:13px}
.badge.pending{background:#fef3c7}.badge.approved{background:#dcfce7}.badge.rejected{background:#fee2e2}
@media print{header,.no-print{display:none}main{box-shadow:none}}`;

function page(title, user, content) {
  const nav = user
    ? `<nav><span data-testid="current-user">${esc(user.name)}</span>
        ${user.role === 'employee' ? '<a href="/requests">Đơn của tôi</a><a href="/requests/new">Tạo đơn</a>' : '<a href="/approvals">Duyệt đơn</a>'}
        <form method="post" action="/logout" style="display:inline"><button type="submit" data-testid="logout">Đăng xuất</button></form></nav>`
    : '';
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Quản lý nghỉ phép</title><style>${CSS}</style></head>
<body><header><strong>Quản lý nghỉ phép</strong>${nav}</header><main>${content}</main></body></html>`;
}

function loginView(error, email = '') {
  return page(
    'Đăng nhập',
    null,
    `<h1>Đăng nhập</h1>
${error ? `<div class="error" data-testid="login-error">${esc(error)}</div>` : ''}
<form method="post" action="/login">
  <label for="email">Email</label><input id="email" name="email" type="email" value="${esc(email)}" autocomplete="username">
  <label for="password">Mật khẩu</label><input id="password" name="password" type="password" autocomplete="current-password">
  <p><button class="btn" type="submit">Đăng nhập</button></p>
</form>`
  );
}

function rows(list, withActions, user) {
  if (!list.length) return '<p data-testid="empty-list">Không có đơn nào.</p>';
  return `<table data-testid="request-table"><thead><tr><th>Mã</th><th>Từ ngày</th><th>Đến ngày</th><th>Số ngày</th><th>Lý do</th><th>Trạng thái</th>${withActions ? '<th>Thao tác</th>' : ''}</tr></thead><tbody>
${list
  .map(
    (
      r
    ) => `<tr data-testid="request-row" data-id="${r.id}"><td><a href="/requests/${r.id}">#${r.id}</a></td><td>${r.fromDate}</td><td>${r.toDate}</td><td>${days(r)}</td>
<td data-testid="request-reason">${esc(r.reason)}</td><td><span class="badge ${r.status}" data-testid="request-status">${STATUS[r.status]}</span></td>
${withActions ? `<td>${withActions && days(r) >= LONG_LEAVE_DAYS && !user.canApproveLong ? `<button class="btn" data-testid="approve-${r.id}" disabled>Duyệt</button> <span data-testid="need-senior-${r.id}">Cần quản lý cấp cao duyệt</span>` : `<button class="btn" data-testid="approve-${r.id}" onclick="decide(${r.id},'approve')">Duyệt</button>`} <button class="btn danger" data-testid="reject-${r.id}" onclick="decide(${r.id},'reject')">Từ chối</button></td>` : ''}</tr>`
  )
  .join('\n')}
</tbody></table>`;
}

function listView(user, status, created) {
  const mine = requests
    .filter((r) => r.userId === user.id && (!status || r.status === status))
    .sort((a, b) => b.id - a.id);
  const opts = [['', 'Tất cả'], ...Object.entries(STATUS)]
    .map(([v, l]) => `<option value="${v}"${v === (status || '') ? ' selected' : ''}>${l}</option>`)
    .join('');
  const flash = !created
    ? ''
    : CREATED_TOAST_DELAY_MS
      ? `<div id="flash-slot"></div><script>setTimeout(()=>{document.getElementById('flash-slot').innerHTML='<div class="flash" data-testid="flash-message">${MSG.created}</div>'},${CREATED_TOAST_DELAY_MS})</script>`
      : `<div class="flash" data-testid="flash-message">${MSG.created}</div>`;
  return page(
    'Đơn của tôi',
    user,
    `${flash}<div class="toolbar"><h1>Đơn nghỉ phép của tôi</h1><a class="btn" href="/requests/new" data-testid="new-request">Tạo đơn</a></div>
<form method="get" action="/requests"><label for="status-filter">Trạng thái</label>
<select id="status-filter" name="status">${opts}</select> <button class="btn secondary" type="submit" data-testid="filter-submit">Lọc</button></form>
${rows(mine, false)}`
  );
}

function newView(user, error, v = {}) {
  return page(
    'Tạo đơn',
    user,
    `<h1>Tạo đơn nghỉ phép</h1>
${error ? `<div class="error" data-testid="form-error">${esc(error)}</div>` : ''}
<form method="post" action="/requests">
  <label for="from-date">Từ ngày</label><input id="from-date" name="fromDate" type="text" placeholder="YYYY-MM-DD" inputmode="numeric" value="${esc(v.fromDate)}">
  <label for="to-date">Đến ngày</label><input id="to-date" name="toDate" type="text" placeholder="YYYY-MM-DD" inputmode="numeric" value="${esc(v.toDate)}">
  <label for="reason">Lý do</label><textarea id="reason" name="reason" rows="3">${esc(v.reason)}</textarea>
  <p><button class="btn" type="submit" data-testid="submit-request">Gửi đơn</button> <a class="btn secondary" href="/requests">Huỷ</a></p>
</form>`
  );
}

function detailView(user, r) {
  return page(
    `Đơn #${r.id}`,
    user,
    `<h1>Đơn nghỉ phép #${r.id}</h1>
<table><tbody><tr><th>Nhân viên</th><td>${esc(users.find((u) => u.id === r.userId).name)}</td></tr>
<tr><th>Từ ngày</th><td>${r.fromDate}</td></tr><tr><th>Đến ngày</th><td>${r.toDate}</td></tr><tr><th>Số ngày</th><td>${days(r)}</td></tr>
<tr><th>Lý do</th><td>${esc(r.reason)}</td></tr><tr><th>Trạng thái</th><td data-testid="request-status">${STATUS[r.status]}</td></tr></tbody></table>
<p class="no-print"><button class="btn" data-testid="print-request" onclick="window.print()">In đơn</button> <a class="btn secondary" href="/requests">Quay lại</a></p>`
  );
}

function approvalsView(user) {
  const pending = requests.filter((r) => r.status === 'pending').sort((a, b) => a.id - b.id);
  return page(
    'Duyệt đơn',
    user,
    `<div id="toast-slot"></div><h1>Đơn chờ duyệt</h1>${rows(pending, true, user)}
<script>
const MSG = ${JSON.stringify({ approve: MSG.approved, reject: MSG.rejected })};
async function decide(id, action) {
  const res = await fetch('/api/leave-requests/' + id + '/' + action, { method: 'POST' });
  if (!res.ok) return alert('Có lỗi xảy ra (' + res.status + ')');
  document.querySelector('tr[data-id="' + id + '"]').remove();
  document.getElementById('toast-slot').innerHTML = '<div class="flash" data-testid="toast">' + MSG[action] + '</div>';
}
</script>`
  );
}

// ---------- routing ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  const user = currentUser(req);
  const isApi = path.startsWith('/api/');

  // Public
  if (req.method === 'GET' && path === '/login')
    return user ? redirect(res, HOME[user.role]) : send(res, 200, loginView());
  if (req.method === 'POST' && path === '/login') {
    const body = await readBody(req);
    const u = users.find((x) => x.email === body.email && x.password === body.password);
    if (!u) return send(res, 200, loginView(MSG.loginFailed, body.email));
    startSession(res, u, 'form');
    return redirect(res, HOME[u.role]);
  }
  if (req.method === 'POST' && path === '/api/auth/login') {
    const body = await readBody(req);
    const u = body && users.find((x) => x.email === body.email && x.password === body.password);
    if (!u) return json(res, 401, { error: MSG.loginFailed });
    startSession(res, u, 'API');
    return json(res, 200, { data: { id: u.id, name: u.name, role: u.role } });
  }
  if (req.method === 'GET' && path === '/health') return json(res, 200, { ok: true });

  // Authenticated
  if (!user) return isApi ? json(res, 401, { error: 'Unauthenticated' }) : redirect(res, '/login');
  if (req.method === 'POST' && path === '/logout') {
    const sid = (req.headers.cookie || '').match(new RegExp(`${COOKIE}=([^;]+)`))?.[1];
    sessions.delete(sid);
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0`);
    return redirect(res, '/login');
  }
  if (req.method === 'GET' && path === '/') return redirect(res, HOME[user.role]);
  if (req.method === 'GET' && path === '/api/me')
    return json(res, 200, { data: { id: user.id, name: user.name, role: user.role } });

  const forbidden = () =>
    isApi
      ? json(res, 403, { error: 'Forbidden' })
      : send(res, 403, page('Không có quyền', user, '<h1>Bạn không có quyền truy cập trang này</h1>'));

  // Employee
  if (req.method === 'GET' && path === '/requests') {
    if (user.role !== 'employee') return forbidden();
    const status = STATUS[url.searchParams.get('status')] ? url.searchParams.get('status') : '';
    return send(res, 200, listView(user, status, url.searchParams.has('created')));
  }
  if (req.method === 'GET' && path === '/requests/new')
    return user.role === 'employee' ? send(res, 200, newView(user)) : forbidden();
  if (req.method === 'POST' && path === '/requests') {
    if (user.role !== 'employee') return forbidden();
    const body = await readBody(req);
    const error = validate(body);
    if (error) return send(res, 200, newView(user, error, body));
    addRequest({ userId: user.id, fromDate: body.fromDate, toDate: body.toDate, reason: body.reason.trim() });
    return redirect(res, '/requests?created=1');
  }
  let m = path.match(/^\/requests\/(\d+)$/);
  if (req.method === 'GET' && m) {
    const r = requests.find((x) => x.id === Number(m[1]));
    if (!r) return send(res, 404, page('Không tìm thấy', user, '<h1>Không tìm thấy đơn</h1>'));
    if (user.role === 'employee' && r.userId !== user.id) return forbidden();
    return send(res, 200, detailView(user, r));
  }

  // Manager
  if (req.method === 'GET' && path === '/approvals')
    return user.role === 'manager' ? send(res, 200, approvalsView(user)) : forbidden();
  m = path.match(/^\/api\/leave-requests\/(\d+)\/(approve|reject)$/);
  if (req.method === 'POST' && m) {
    if (user.role !== 'manager') return forbidden();
    const r = requests.find((x) => x.id === Number(m[1]));
    if (!r) return json(res, 404, { error: 'Not found' });
    if (r.status !== 'pending') return json(res, 409, { error: 'Đơn đã được xử lý' });
    if (m[2] === 'approve' && days(r) >= LONG_LEAVE_DAYS && !user.canApproveLong)
      return json(res, 403, { error: 'Cần quản lý cấp cao duyệt' });
    r.status = m[2] === 'approve' ? 'approved' : 'rejected';
    return json(res, 200, { data: r });
  }

  // REST API used by test-data seeding (owner = logged-in employee)
  if (req.method === 'POST' && path === '/api/leave-requests') {
    if (user.role !== 'employee') return forbidden();
    const body = await readBody(req);
    if (!body) return json(res, 400, { error: 'Invalid JSON' });
    const error = validate(body);
    if (error) return json(res, 422, { error });
    const status = body.status && STATUS[body.status] ? body.status : 'pending';
    const created = addRequest({
      userId: user.id,
      fromDate: body.fromDate,
      toDate: body.toDate,
      reason: String(body.reason).trim(),
      status,
    });
    log(`[API] tạo đơn #${created.id} (${STATUS[status]})`);
    return json(res, 201, { data: created });
  }
  m = path.match(/^\/api\/leave-requests\/(\d+)$/);
  if (req.method === 'DELETE' && m) {
    const i = requests.findIndex((x) => x.id === Number(m[1]) && x.userId === user.id);
    if (i < 0) return json(res, 404, { error: 'Not found' });
    requests.splice(i, 1);
    log(`[API] xoá đơn #${m[1]}`);
    return json(res, 204);
  }

  return isApi
    ? json(res, 404, { error: 'Not found' })
    : send(res, 404, page('Không tìm thấy', user, '<h1>Không tìm thấy trang</h1>'));
}

http
  .createServer((req, res) =>
    handle(req, res).catch((err) => {
      console.error(err);
      send(res, 500, 'Internal error', 'text/plain');
    })
  )
  .listen(PORT, () => console.log(`Leave demo app (${IS_V2 ? 'v2' : 'v1'}) on http://localhost:${PORT}`));
