'use strict';
// Regression tests for bugs found during review.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const test = require('node:test'), assert = require('node:assert/strict');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'infolab-bugs-'));
const { createApp } = require('../server');
const { run } = require('../src/db');
let server, base;
test.before(async () => { server = createApp().listen(0); await new Promise(r => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => server.close());
function client() {
  const c = { cookie: '', csrf: '' };
  c.req = async (method, url, body) => {
    const headers = {}; if (c.cookie) headers.cookie = c.cookie; if (c.csrf) headers['x-csrf-token'] = c.csrf;
    let payload; if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers, body: payload });
    const set = res.headers.get('set-cookie'); if (set) c.cookie = set.split(';')[0];
    const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text();
    if (data && data.csrf) c.csrf = data.csrf;
    return { status: res.status, data };
  };
  return c;
}
const admin = client(); let demo;

test('setup', async () => {
  const r = await admin.req('POST', '/api/setup', { school: 'Test maktab', name: 'Ustoz', login: 'ustoz', password: 'secret123', demo: true });
  demo = r.data.demo; assert.equal(r.status, 200);
});

test('successful logins do not count toward the brute-force limit', async () => {
  for (let i = 0; i < 12; i++) {
    const r = await client().req('POST', '/api/login', { login: 'ustoz', password: 'secret123' });
    assert.equal(r.status, 200, `login #${i + 1} was refused`);
  }
});

test('a whole class behind one school IP can log in', async () => {
  const cls = (await admin.req('GET', '/api/t/classes')).data[0];
  const names = Array.from({ length: 45 }, (_, i) => `Oquvchi Bola${String.fromCharCode(97 + (i % 26))}${i}`);
  const created = (await admin.req('POST', '/api/t/students/bulk', { classId: cls.id, names: names.slice(0, 45) })).data;
  for (const s of created) {
    const r = await client().req('POST', '/api/login', { login: s.login, password: s.password });
    assert.equal(r.status, 200, `${s.login} was refused: ${JSON.stringify(r.data)}`);
  }
});

test('dashboard lists topics without tests or materials', async () => {
  await admin.req('POST', '/api/t/topics', { grade: 9, num: 1, quarter: 1, title: "Bo'sh dars", type: 'Oddiy dars', tests: [], quiz: [], published: true });
  const o = await admin.req('GET', '/api/t/overview');
  assert.equal(o.status, 200);
  assert.ok(o.data.issues.some(x => x.title === "Bo'sh dars"));
});

test('a retake permission still works after the due date', async () => {
  const student = client();
  await student.req('POST', '/api/login', { login: demo.login, password: demo.password });
  const t = (await student.req('GET', '/api/s/topics')).data.topics.find(x => x.tests > 0);
  const a = await student.req('POST', `/api/s/topics/${t.id}/attempt`);
  await student.req('POST', `/api/s/attempts/${a.data.attemptId}/submit`, { answers: {} });
  run('UPDATE topics SET due_at = ? WHERE id = ?', Date.now() - 864e5, t.id);
  const me = (await student.req('GET', '/api/me')).data.user;
  await admin.req('POST', '/api/t/retake', { userId: me.id, topicId: t.id, allow: true });
  const st = (await student.req('GET', `/api/s/topics/${t.id}`)).data.test.state;
  assert.equal(st, 'open');
  assert.equal((await student.req('POST', `/api/s/topics/${t.id}/attempt`)).status, 200);
});

test('old-portal import skips broken questions instead of failing', async () => {
  const r = await admin.req('POST', '/api/t/import/legacy', [{ grade: 8, id: 3, title: 'Eski dars', tests: [
    { q: 'Yaxshi savol?', opts: ['ha', "yo'q", '', ''], ans: 0 },
    { q: 'Buzuq savol', opts: ['', '', '', ''], ans: 0 },
    { q: "Javobi bo'sh variantda", opts: ['a', 'b', '', ''], ans: 3 }
  ], quizGame: [] }]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const list = (await admin.req('GET', '/api/t/topics?grade=8')).data;
  assert.equal(list.find(x => x.title === 'Eski dars').tests, 1);
});

test('logging in again replaces the old session', async () => {
  const c = client();
  await c.req('POST', '/api/login', { login: 'ustoz', password: 'secret123' });
  const old = c.cookie;
  await c.req('POST', '/api/login', { login: 'ustoz', password: 'secret123' });
  const stale = await fetch(base + '/api/t/overview', { headers: { cookie: old } });
  assert.equal(stale.status, 401);
});

test('bulk import names the line that is invalid', async () => {
  const cls = (await admin.req('GET', '/api/t/classes')).data[0];
  const r = await admin.req('POST', '/api/t/students/bulk', { classId: cls.id, names: ['Karimov Sardor', 'Al'] });
  assert.equal(r.status, 400); assert.match(r.data.error, /Al/);
});
