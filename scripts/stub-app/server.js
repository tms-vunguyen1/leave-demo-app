#!/usr/bin/env node
/**
 * Minimal local app for the multi-account checks: a login form, a session cookie tied to the
 * account, `/api/me`, a token login for API seeding, and test-only endpoints to drop an account's
 * server session and to dump what happened. NOT the real application — see the report that uses it.
 *
 *   STUB_PORT=4010 STUB_USERS="a@x:pa,b@x:pb" [STUB_KICK=1] node tests/stub-app/server.js
 *
 * STUB_KICK=1 reproduces the assumed worst case: a new login of an account ends that account's
 * other browser sessions.
 */
const crypto = require('crypto');
const http = require('http');
const { URLSearchParams } = require('url');

const PORT = Number(process.env.STUB_PORT || 4010);
const KICK = process.env.STUB_KICK === '1';
const users = new Map(
  (process.env.STUB_USERS || '')
    .split(',')
    .filter(Boolean)
    .map((pair) => pair.split(':'))
);

const sessions = new Map(); // sid -> email
const products = new Map(); // id -> owner email (token or session cookie)
const names = new Map(); // id -> name the client sent
const logins = {}; // email -> { ui, api }
const events = [];
let productSeq = 0;

const count = (email, kind) => {
  logins[email] = logins[email] || { ui: 0, api: 0 };
  logins[email][kind] += 1;
};
const note = (text) => events.push(text);

function emailOf(req) {
  const bearer = /^Bearer tok:(.+)$/.exec(req.headers.authorization || '');
  if (bearer) return bearer[1];
  const sid = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '')?.[1];
  return sid ? sessions.get(sid) : undefined;
}

const loginPage = (error = '') => `<!doctype html><html><body>
<h1>Login</h1>${error ? `<p id="error">${error}</p>` : ''}
<form method="post" action="/login">
<input id="email" name="email" type="text"><input name="password" type="password">
<button type="submit">Sign in</button></form></body></html>`;

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const send = (code, payload, headers = {}) => {
        const isJson = payload !== undefined && typeof payload !== 'string';
        res.writeHead(code, { 'content-type': isJson ? 'application/json' : 'text/html', ...headers });
        res.end(payload === undefined ? '' : isJson ? JSON.stringify(payload) : payload);
      };
      const url = new URL(req.url, 'http://stub');

      if (req.method === 'GET' && url.pathname === '/login') return send(200, loginPage());
      if (req.method === 'POST' && url.pathname === '/login') {
        const form = new URLSearchParams(body);
        const email = form.get('email');
        if (!users.has(email) || users.get(email) !== form.get('password'))
          return send(401, loginPage('Invalid login'));
        if (KICK) {
          for (const [sid, owner] of sessions) if (owner === email) sessions.delete(sid);
        }
        const sid = crypto.randomBytes(8).toString('hex');
        sessions.set(sid, email);
        count(email, 'ui');
        note(`ui-login ${email}`);
        return send(302, '', { location: '/home', 'set-cookie': `sid=${sid}; Path=/; HttpOnly` });
      }
      if (req.method === 'GET' && url.pathname === '/home') return send(200, '<html><body><h1>Home</h1></body></html>');
      if (req.method === 'GET' && url.pathname === '/api/me') {
        const email = emailOf(req);
        return email ? send(200, { email }) : send(401, { error: 'unauthenticated' });
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const { email, password } = JSON.parse(body || '{}');
        if (!users.has(email) || users.get(email) !== password) return send(401, { error: 'invalid' });
        count(email, 'api');
        note(`api-login ${email}`);
        return send(200, { token: `tok:${email}` });
      }
      if (req.method === 'POST' && url.pathname === '/api/products') {
        const owner = emailOf(req);
        if (!owner) return send(401, { error: 'unauthenticated' });
        const id = String(++productSeq);
        products.set(id, owner);
        try {
          names.set(id, JSON.parse(body || '{}').name);
        } catch {
          // not JSON: no name
        }
        note(`create ${id} by ${owner}`);
        return send(201, { id });
      }
      if (req.method === 'DELETE' && url.pathname.startsWith('/api/products/')) {
        const id = url.pathname.split('/').pop();
        note(`delete ${id} by ${emailOf(req)}`);
        products.delete(id);
        names.delete(id);
        return send(204);
      }
      // Test-only
      if (req.method === 'POST' && url.pathname === '/__drop') {
        const { email } = JSON.parse(body || '{}');
        let dropped = 0;
        for (const [sid, owner] of sessions) {
          if (owner === email) {
            sessions.delete(sid);
            dropped += 1;
          }
        }
        note(`drop ${email} (${dropped} session(s))`);
        return send(200, { dropped });
      }
      if (req.method === 'GET' && url.pathname === '/__state') {
        return send(200, { logins, products: Object.fromEntries(products), names: Object.fromEntries(names), events });
      }
      return send(404, { error: 'not found' });
    });
  })
  .listen(PORT, () => console.log(`stub app on http://localhost:${PORT}${KICK ? ' (kick on)' : ''}`));
