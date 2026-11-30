'use strict';
// End-to-end API tests: run with `npm test`. Uses a throwaway database.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'infolab-test-'));
const { createApp } = require('../server');
const { run } = require('../src/db');

let server, base;
test.before(async () => { server = createApp().listen(0); await new Promise(r => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => server.close());

/** Minimal cookie-keeping client. */
function client() {
  const c = { cookie: '', csrf: '' };
  c.req = async (method, url, body, { csrf = true, raw } = {}) => {
    const headers = {};
    if (c.cookie) headers.cookie = c.cookie;
    if (csrf && c.csrf) headers['x-csrf-token'] = c.csrf;
    let payload;
    if (raw) payload = raw; else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers, body: payload });
    const set = res.headers.get('set-cookie'); if (set) c.cookie = set.split(';')[0];
    const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text();
    if (data && data.csrf) c.csrf = data.csrf;
    return { status: res.status, data, headers: res.headers };
  };
  return c;
}

const admin = client();
let demo, student, studentId, topicId;

test('setup creates the admin exactly once', async () => {
  const st = await admin.req('GET', '/api/setup-status');
  assert.equal(st.data.needsSetup, true);
  const r = await admin.req('POST', '/api/setup', { school: 'Test maktab', name: 'Ustoz', login: 'ustoz', password: 'secret123', demo: true });
  assert.equal(r.status, 200);
  demo = r.data.demo; assert.ok(demo.password.length >= 8);
  const again = await client().req('POST', '/api/setup', { school: 'X', name: 'Hacker', login: 'hack', password: 'secret123' });
  assert.equal(again.status, 409);
});

test('security headers are present', async () => {
  const r = await admin.req('GET', '/');
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(!r.headers.get('x-powered-by'));
});

test('login: wrong password rejected, session cookie is HttpOnly', async () => {
  const bad = await client().req('POST', '/api/login', { login: demo.login, password: 'nope' });
  assert.equal(bad.status, 401);
  student = client();
  const r = await student.req('POST', '/api/login', { login: demo.login.toUpperCase(), password: demo.password });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /HttpOnly/);
  assert.match(r.headers.get('set-cookie'), /SameSite=Lax/);
  const me = await student.req('GET', '/api/me');
  assert.equal(me.data.user.role, 'student'); studentId = me.data.user.id;
});

test('state-changing requests without the CSRF token are refused', async () => {
  const r = await admin.req('POST', '/api/t/classes', { grade: 9, letter: 'Z' }, { csrf: false });
  assert.equal(r.status, 403);
  const form = await admin.req('POST', '/api/t/classes', null, { raw: 'grade=9&letter=Z' });
  assert.ok([403, 415].includes(form.status));
});

test('students cannot use teacher endpoints', async () => {
  assert.equal((await student.req('GET', '/api/t/overview')).status, 403);
  assert.equal((await student.req('GET', '/api/t/students')).status, 403);
  assert.equal((await client().req('GET', '/api/s/overview')).status, 401);
});

test('lecture HTML is sanitised (no XSS)', async () => {
  const r = await admin.req('POST', '/api/t/topics', {
    grade: 10, num: 9, quarter: 2, title: 'XSS sinov', type: 'Oddiy dars',
    lecture_html: '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a>',
    lecture_url: '', slides_url: '', video_url: '', test_time: 1, shuffle: true, show_answers: false, published: true,
    tests: [{ text: '2+2?', options: ['3', '4', '5', ''], answer: 1 }, { text: 'Bit?', options: ['0/1', 'A', 'B'], answer: 0 }], quiz: []
  });
  assert.equal(r.status, 200); topicId = r.data.id;
  const t = await admin.req('GET', `/api/t/topics/${topicId}`);
  assert.doesNotMatch(t.data.lecture_html, /script|onerror|javascript:/i);
  const bad = await admin.req('POST', '/api/t/topics', { grade: 10, num: 1, quarter: 1, title: 'x', lecture_url: 'javascript:alert(1)', tests: [] });
  assert.equal(bad.status, 400);
});

test('test flow: answers never sent to the student; graded on the server', async () => {
  const start = await student.req('POST', `/api/s/topics/${topicId}/attempt`);
  assert.equal(start.status, 200);
  const json = JSON.stringify(start.data);
  assert.doesNotMatch(json, /"answer"|"perm"|"ans"/);
  const qs = start.data.questions; assert.equal(qs.length, 2);
  // resume returns the same attempt
  const again = await student.req('POST', `/api/s/topics/${topicId}/attempt`);
  assert.equal(again.data.attemptId, start.data.attemptId);
  // choose the right options by their text
  const answers = {};
  qs.forEach(q => { answers[q.i] = q.options.findIndex(o => o === '4' || o === '0/1'); });
  const sub = await student.req('POST', `/api/s/attempts/${start.data.attemptId}/submit`, { answers });
  assert.equal(sub.status, 200);
  assert.equal(sub.data.result.score, 10);
  assert.equal(sub.data.review[0].answer, undefined, 'answers hidden when show_answers is off');
  // second attempt is refused
  const third = await student.req('POST', `/api/s/topics/${topicId}/attempt`);
  assert.equal(third.status, 409);
  // submitting again does nothing
  assert.equal((await student.req('POST', `/api/s/attempts/${start.data.attemptId}/submit`, { answers: {} })).status, 409);
});

test('retake permission is single-use', async () => {
  assert.equal((await admin.req('POST', '/api/t/retake', { userId: studentId, topicId, allow: true })).status, 200);
  const s = await student.req('POST', `/api/s/topics/${topicId}/attempt`);
  assert.equal(s.status, 200);
  await student.req('POST', `/api/s/attempts/${s.data.attemptId}/submit`, { answers: {} });
  assert.equal((await student.req('POST', `/api/s/topics/${topicId}/attempt`)).status, 409);
  const gb = await admin.req('GET', `/api/t/gradebook?topic_id=${topicId}`);
  assert.equal(gb.data.rows[0].score, 0); assert.equal(gb.data.rows[0].tries, 2);
});

test('expired timer: late submissions only count auto-saved answers', async () => {
  await admin.req('POST', '/api/t/retake', { userId: studentId, topicId, allow: true });
  const s = await student.req('POST', `/api/s/topics/${topicId}/attempt`);
  run('UPDATE attempts SET deadline_at = ? WHERE id = ?', Date.now() - 120e3, s.data.attemptId);
  const all = {}; s.data.questions.forEach(q => { all[q.i] = q.options.findIndex(o => o === '4' || o === '0/1'); });
  const sub = await student.req('POST', `/api/s/attempts/${s.data.attemptId}/submit`, { answers: all });
  assert.equal(sub.data.result.score, 0); assert.equal(sub.data.result.auto, true);
});

test("a student cannot touch another student's attempt", async () => {
  const add = await admin.req('POST', '/api/t/students', { name: 'Boshqa Bola', classId: 1 });
  const other = client();
  await other.req('POST', '/api/login', { login: add.data.login, password: add.data.password });
  const own = await other.req('POST', `/api/s/topics/${topicId}/attempt`);
  assert.equal((await student.req('PUT', `/api/s/attempts/${own.data.attemptId}`, { answers: { 0: 1 } })).status, 404);
  assert.equal((await student.req('POST', `/api/s/attempts/${own.data.attemptId}/submit`, {})).status, 404);
  // blocking logs the student out immediately
  await admin.req('PATCH', `/api/t/students/${add.data.id}`, { active: false });
  assert.equal((await other.req('GET', '/api/s/overview')).status, 401);
});

test('quiz is checked on the server', async () => {
  const demoTopic = (await student.req('GET', '/api/s/topics')).data.topics.find(t => t.quiz > 0);
  const q = await student.req('POST', `/api/s/topics/${demoTopic.id}/quiz`);
  assert.doesNotMatch(JSON.stringify(q.data), /"answer"/);
  let last;
  for (let i = 0; i < q.data.questions.length; i++) last = await student.req('POST', `/api/s/quiz/${q.data.sid}/answer`, { index: i, choice: 0 });
  assert.equal(last.data.done, true);
  assert.equal((await student.req('POST', `/api/s/quiz/${q.data.sid}/answer`, { index: 0, choice: 0 })).status, 404);
});

test('uploads: only real media/PDF files; downloads need login', async () => {
  const fd = new FormData();
  fd.append('file', new Blob(['<html><script>alert(1)</script>']), 'evil.pdf');
  const bad = await fetch(base + '/api/t/files', { method: 'POST', body: fd, headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrf } });
  assert.equal(bad.status, 400);
  const ok = new FormData();
  ok.append('file', new Blob(['%PDF-1.4\n%test\n']), 'dars.pdf');
  const r = await fetch(base + '/api/t/files', { method: 'POST', body: ok, headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrf } });
  const j = await r.json(); assert.equal(r.status, 200); assert.match(j.url, /^\/files\/[a-f0-9]{32}\.pdf$/);
  assert.equal((await fetch(base + j.url)).status, 401);
  const got = await fetch(base + j.url, { headers: { cookie: student.cookie } });
  assert.equal(got.status, 200); assert.equal(got.headers.get('content-type'), 'application/pdf');
  // students cannot upload
  const st = await fetch(base + '/api/t/files', { method: 'POST', body: ok, headers: { cookie: student.cookie, 'x-csrf-token': student.csrf } });
  assert.equal(st.status, 403);
});

test('question parser understands common formats', () => {
  const { parseQuestionsText } = require('../src/questions');
  const a = parseQuestionsText('1. Bit nima?\nA) birlik\nB) xotira\nJavob: A\n2. 1 bayt? A) 4 *B) 8 C) 16');
  assert.deepEqual(a.map(q => q.answer), [0, 1]);
  const h = parseQuestionsText('Savol?\n====\nyo\'q\n====\n#ha\n++++\nIkki?\n====\n#bir\n====\nikki');
  assert.deepEqual(h.map(q => q.answer), [1, 0]);
  const pm = parseQuestionsText('? Wi-Fi\n- kabel\n+ simsiz');
  assert.equal(pm[0].answer, 1);
});

test('password change requires the current password and rotates the session', async () => {
  assert.equal((await student.req('POST', '/api/me/password', { current: 'wrong', next: 'newpass123' })).status, 400);
  const old = student.cookie;
  assert.equal((await student.req('POST', '/api/me/password', { current: demo.password, next: 'newpass123' })).status, 200);
  const stale = await fetch(base + '/api/s/overview', { headers: { cookie: old } });
  assert.equal(stale.status, 401);
  assert.equal((await student.req('GET', '/api/s/overview')).status, 200);
});

test('login brute force is rate limited', async () => {
  const c = client(); let last;
  for (let i = 0; i < 10; i++) last = await c.req('POST', '/api/login', { login: 'ustoz', password: 'bad' + i });
  assert.equal(last.status, 429);
});
