'use strict';
const express = require('express');
const crypto = require('node:crypto');
const { one, all, run, tx } = require('../db');
const sec = require('../security');
const v = require('../validate');
const A = require('../attempts');
const S = require('../stats');
const { shuffle } = require('../questions');

const r = express.Router();
r.use(sec.requireStudent);

/** Class of the student (required to see any lessons). */
function myClass(req) {
  return req.user.classId ? one('SELECT id, grade, letter FROM classes WHERE id = ?', req.user.classId) : null;
}
/** Returns a topic only if it is published and belongs to the student's grade. */
function visibleTopic(req, id) {
  const cls = myClass(req);
  const t = cls && one('SELECT * FROM topics WHERE id = ? AND grade = ? AND published = 1', v.id(id, 'Mavzu'), cls.grade);
  if (!t) sec.fail(404, 'Mavzu topilmadi');
  return t;
}
const newsFor = cls => all(`SELECT id, target, text, pinned, created_at FROM announcements
  WHERE target = 'all' OR target = ? OR target = ? ORDER BY pinned DESC, created_at DESC LIMIT 50`, cls ? 'g:' + cls.grade : '-', cls ? 'c:' + cls.id : '-');

function testState(userId, t) {
  const total = one("SELECT COUNT(*) AS n FROM questions WHERE topic_id = ? AND kind='test'", t.id).n;
  const last = one("SELECT * FROM attempts WHERE user_id=? AND topic_id=? AND status='done' ORDER BY id DESC LIMIT 1", userId, t.id);
  const active = one("SELECT id, deadline_at FROM attempts WHERE user_id=? AND topic_id=? AND status='active'", userId, t.id);
  const retake = !!one('SELECT 1 FROM retakes WHERE user_id=? AND topic_id=?', userId, t.id);
  const overdue = !!(t.due_at && Date.now() > t.due_at);
  let state = 'none';
  // A teacher's retake permission is honoured even after the due date
  if (total) state = active ? 'active' : retake ? 'open' : last ? 'done' : overdue ? 'closed' : 'open';
  return { total, state, retake, result: A.resultSummary(last), dueAt: t.due_at, timeLimit: t.test_time };
}

/* ---------- Dashboard ---------- */
r.get('/overview', (req, res) => {
  A.finalizeExpired({ userId: req.user.id });
  const cls = myClass(req);
  const sum = S.studentSummary(req.user.id);
  const topics = cls ? all('SELECT id, num, quarter, title, type, due_at FROM topics WHERE grade = ? AND published = 1 ORDER BY quarter, num', cls.grade) : [];
  const done = new Map(S.latestResults(req.user.id).map(x => [x.topic_id, x]));
  const seen = new Set(all('SELECT DISTINCT topic_id FROM progress WHERE user_id = ?', req.user.id).map(x => x.topic_id));
  const withTests = new Set(all("SELECT DISTINCT topic_id FROM questions WHERE kind='test'").map(x => x.topic_id));
  const next = topics.find(t => !seen.has(t.id) || (withTests.has(t.id) && !done.has(t.id))) || null;
  const deadlines = topics.filter(t => t.due_at && t.due_at > Date.now() && withTests.has(t.id) && !done.has(t.id)).sort((a, b) => a.due_at - b.due_at).slice(0, 4);
  const recent = all(`SELECT a.score, a.correct, a.total, a.finished_at, t.title, t.num FROM attempts a JOIN topics t ON t.id = a.topic_id
                      WHERE a.user_id = ? AND a.status='done' ORDER BY a.finished_at DESC LIMIT 5`, req.user.id);
  const news = newsFor(cls);
  const board = cls ? S.classBoard(cls.id) : [];
  res.json({
    cls, summary: sum, next, deadlines, recent, news: news.slice(0, 4),
    unread: news.filter(n => n.created_at > req.user.newsSeenAt).length,
    rank: board.findIndex(b => b.id === req.user.id) + 1, classSize: board.length,
    course: { topics: topics.length, seen: topics.filter(t => seen.has(t.id)).length, tests: topics.filter(t => withTests.has(t.id)).length, testsDone: topics.filter(t => done.has(t.id)).length }
  });
});

/* ---------- Course roadmap ---------- */
r.get('/topics', (req, res) => {
  A.finalizeExpired({ userId: req.user.id });
  const cls = myClass(req);
  if (!cls) return res.json({ cls: null, topics: [] });
  const topics = all(`SELECT t.id, t.num, t.quarter, t.title, t.type, t.summary, t.due_at, t.test_time,
      (t.lecture_url <> '' OR t.lecture_html <> '') AS has_lecture, t.slides_url <> '' AS has_slides, t.video_url <> '' AS has_video,
      (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id AND q.kind='test') AS tests,
      (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id AND q.kind='quiz') AS quiz
    FROM topics t WHERE t.grade = ? AND t.published = 1 ORDER BY t.quarter, t.num`, cls.grade);
  const prog = all('SELECT topic_id, item FROM progress WHERE user_id = ?', req.user.id);
  const done = new Map(S.latestResults(req.user.id).map(x => [x.topic_id, x]));
  res.json({
    cls, topics: topics.map(t => ({
      ...t, has_lecture: !!t.has_lecture, has_slides: !!t.has_slides, has_video: !!t.has_video,
      seen: prog.filter(p => p.topic_id === t.id).map(p => p.item),
      score: done.get(t.id)?.score ?? null
    }))
  });
});

r.get('/topics/:id', (req, res) => {
  A.finalizeExpired({ userId: req.user.id });
  const t = visibleTopic(req, req.params.id);
  res.json({
    id: t.id, num: t.num, quarter: t.quarter, grade: t.grade, title: t.title, type: t.type, summary: t.summary,
    lectureUrl: t.lecture_url, slidesUrl: t.slides_url, videoUrl: t.video_url, lectureHtml: t.lecture_html,
    quizCount: one("SELECT COUNT(*) AS n FROM questions WHERE topic_id=? AND kind='quiz'", t.id).n,
    quizBest: one('SELECT best FROM quiz_best WHERE user_id=? AND topic_id=?', req.user.id, t.id)?.best || 0,
    seen: all('SELECT item FROM progress WHERE user_id=? AND topic_id=?', req.user.id, t.id).map(x => x.item),
    test: testState(req.user.id, t)
  });
});

r.post('/topics/:id/progress', (req, res) => {
  const t = visibleTopic(req, req.params.id);
  const item = v.oneOf(req.body.item, 'Material', ['lecture', 'slides', 'video']);
  const has = { lecture: t.lecture_url || t.lecture_html, slides: t.slides_url, video: t.video_url }[item];
  if (!has) sec.fail(400, "Bu material mavjud emas");
  const ins = run('INSERT OR IGNORE INTO progress(user_id, topic_id, item, at) VALUES(?,?,?,?)', req.user.id, t.id, item, Date.now());
  res.json({ ok: true, gained: ins.changes ? 5 : 0 });
});

/* ---------- Tests (graded on the server) ---------- */
function activePayload(a) {
  const snap = JSON.parse(a.snapshot);
  return { attemptId: a.id, deadlineAt: a.deadline_at, serverNow: Date.now(), questions: A.publicQuestions(snap), answers: JSON.parse(a.answers || '{}') };
}

r.post('/topics/:id/attempt', (req, res) => {
  A.finalizeExpired({ userId: req.user.id });
  const t = visibleTopic(req, req.params.id);
  const payload = tx(() => {
    const active = one("SELECT * FROM attempts WHERE user_id=? AND topic_id=? AND status='active'", req.user.id, t.id);
    if (active) return activePayload(active); // resume after refresh / lost connection
    const st = testState(req.user.id, t);
    if (!st.total) sec.fail(400, "Bu mavzuda test yo'q");
    if (st.state === 'done') sec.fail(409, "Siz bu testni topshirgansiz. Qayta topshirish uchun o'qituvchi ruxsati kerak.");
    if (st.state === 'closed') sec.fail(409, "Test topshirish muddati tugagan");
    const snap = A.buildSnapshot(t);
    const now = Date.now();
    const deadline = t.test_time ? now + t.test_time * 60e3 : null;
    const id = run("INSERT INTO attempts(user_id, topic_id, status, snapshot, started_at, deadline_at) VALUES(?,?,'active',?,?,?)",
      req.user.id, t.id, JSON.stringify(snap), now, deadline).lastInsertRowid;
    run('DELETE FROM retakes WHERE user_id=? AND topic_id=?', req.user.id, t.id); // a retake permission is single-use
    return activePayload(one('SELECT * FROM attempts WHERE id = ?', id));
  });
  res.json(payload);
});

function ownActive(req) {
  const a = one("SELECT * FROM attempts WHERE id = ? AND user_id = ?", v.id(req.params.id, 'Urinish'), req.user.id);
  if (!a) sec.fail(404, 'Urinish topilmadi');
  return a;
}

r.put('/attempts/:id', (req, res) => {
  const a = ownActive(req);
  if (a.status !== 'active') sec.fail(409, 'Test allaqachon yakunlangan');
  if (a.deadline_at && Date.now() > a.deadline_at + A.GRACE_MS) { A.grade(a, JSON.parse(a.answers), true); sec.fail(409, 'Vaqt tugagan — test yakunlandi'); }
  const clean = A.sanitizeAnswers(JSON.parse(a.snapshot), req.body.answers);
  run("UPDATE attempts SET answers=? WHERE id=? AND status='active'", JSON.stringify(clean), a.id);
  res.json({ ok: true, saved: Object.keys(clean).length });
});

r.post('/attempts/:id/submit', (req, res) => {
  const a = ownActive(req);
  if (a.status !== 'active') sec.fail(409, 'Test allaqachon yakunlangan');
  const late = a.deadline_at && Date.now() > a.deadline_at + A.GRACE_MS;
  // After the deadline only what was auto-saved in time counts
  const done = A.grade(a, late ? JSON.parse(a.answers) : req.body.answers, late || v.bool(req.body.auto));
  const t = one('SELECT show_answers FROM topics WHERE id = ?', a.topic_id);
  res.json({ result: A.resultSummary(done), review: A.review(done, !!t.show_answers), showAnswers: !!t.show_answers });
});

r.get('/topics/:id/result', (req, res) => {
  const t = visibleTopic(req, req.params.id);
  const a = one("SELECT * FROM attempts WHERE user_id=? AND topic_id=? AND status='done' ORDER BY id DESC LIMIT 1", req.user.id, t.id);
  if (!a) sec.fail(404, "Natija yo'q");
  res.json({ result: A.resultSummary(a), review: A.review(a, !!t.show_answers), showAnswers: !!t.show_answers });
});

/* ---------- Quiz game (answers checked on the server, points by speed) ---------- */
const QUIZ_SEC = 20, FEEDBACK_MS = 1300;
const quizSessions = new Map();
setInterval(() => { const old = Date.now() - 3600e3; for (const [k, s] of quizSessions) if (s.created < old) quizSessions.delete(k); }, 600e3).unref();

r.post('/topics/:id/quiz', (req, res) => {
  const t = visibleTopic(req, req.params.id);
  const qs = shuffle(all("SELECT id, text, options, answer FROM questions WHERE topic_id=? AND kind='quiz'", t.id)).map(q => {
    const options = JSON.parse(q.options); const perm = shuffle(options.map((_, i) => i));
    return { text: q.text, options: perm.map(i => options[i]), answer: perm.indexOf(q.answer) };
  });
  if (!qs.length) sec.fail(400, "Bu mavzuda viktorina yo'q");
  for (const [k, s] of quizSessions) if (s.userId === req.user.id) quizSessions.delete(k); // one game at a time
  const sid = crypto.randomBytes(16).toString('hex');
  quizSessions.set(sid, { userId: req.user.id, topicId: t.id, qs, idx: 0, score: 0, correct: 0, streak: 0, shownAt: Date.now(), created: Date.now() });
  res.json({ sid, seconds: QUIZ_SEC, questions: qs.map(q => ({ text: q.text, options: q.options })) });
});

r.post('/quiz/:sid/answer', (req, res) => {
  const s = quizSessions.get(String(req.params.sid));
  if (!s || s.userId !== req.user.id) sec.fail(404, "O'yin sessiyasi topilmadi — qaytadan boshlang");
  const idx = v.int(req.body.index, 'Savol', { min: 0, max: s.qs.length - 1 });
  if (idx !== s.idx) sec.fail(409, 'Savol tartibi buzildi');
  const choice = v.int(req.body.choice, 'Javob', { min: -1, max: 3 });
  const q = s.qs[idx];
  const elapsed = (Date.now() - s.shownAt) / 1000;
  const ok = choice === q.answer && elapsed <= QUIZ_SEC + 2;
  let gained = 0;
  if (ok) { s.streak++; s.correct++; gained = 100 + Math.max(0, Math.round(QUIZ_SEC - elapsed)) * 10 + (s.streak - 1) * 25; s.score += gained; } else s.streak = 0;
  s.idx++; s.shownAt = Date.now() + FEEDBACK_MS;
  const out = { ok, answer: q.answer, gained, score: s.score, streak: s.streak, done: s.idx >= s.qs.length };
  if (out.done) {
    quizSessions.delete(req.params.sid);
    const prev = one('SELECT best FROM quiz_best WHERE user_id=? AND topic_id=?', req.user.id, s.topicId)?.best || 0;
    run(`INSERT INTO quiz_best(user_id, topic_id, best, plays) VALUES(?,?,?,1)
         ON CONFLICT(user_id, topic_id) DO UPDATE SET best = MAX(best, excluded.best), plays = plays + 1`, req.user.id, s.topicId, s.score);
    Object.assign(out, { correct: s.correct, total: s.qs.length, best: Math.max(prev, s.score), record: s.score > prev && prev > 0 });
  }
  res.json(out);
});

/* ---------- Results, leaderboard, news, profile ---------- */
r.get('/results', (req, res) => {
  A.finalizeExpired({ userId: req.user.id });
  res.json(all(`SELECT a.topic_id, a.score, a.correct, a.total, a.started_at, a.finished_at, a.auto, t.title, t.num, t.quarter
                FROM attempts a JOIN topics t ON t.id = a.topic_id WHERE a.user_id = ? AND a.status = 'done' ORDER BY a.finished_at`, req.user.id));
});

r.get('/leaderboard', (req, res) => {
  const cls = myClass(req);
  res.json({ cls, me: req.user.id, rows: cls ? S.classBoard(cls.id).map(x => ({ ...x, ...S.levelFromXp(x.xp) })) : [] });
});

r.get('/news', (req, res) => {
  const news = newsFor(myClass(req));
  run('UPDATE users SET news_seen_at = ? WHERE id = ?', Date.now(), req.user.id);
  res.json(news.map(n => ({ ...n, unread: n.created_at > req.user.newsSeenAt })));
});

r.get('/profile', (req, res) => {
  res.json({ summary: S.studentSummary(req.user.id), cls: myClass(req) });
});

module.exports = r;
