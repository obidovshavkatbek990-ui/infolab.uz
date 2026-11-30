'use strict';
const express = require('express');
const multer = require('multer');
const { one, all, run, tx, getSetting, setSetting } = require('../db');
const sec = require('../security');
const v = require('../validate');
const A = require('../attempts');
const S = require('../stats');
const QZ = require('../questions');
const { insertTopic } = require('../seed');

const r = express.Router();
r.use(sec.requireTeacher);
const requireAdmin = sec.requireRole('admin');

const TYPES = ['Oddiy dars', "Amaliy mashg'ulot", 'Nazorat ishi', 'Summativ baholash'];
const docUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

/* =================== DASHBOARD =================== */
r.get('/overview', (_req, res) => {
  A.finalizeExpired();
  const weekAgo = Date.now() - 7 * 864e5;
  const counts = {
    students: one("SELECT COUNT(*) AS n FROM users WHERE role='student'").n,
    activeStudents: one("SELECT COUNT(DISTINCT user_id) AS n FROM attempts WHERE started_at > ?", weekAgo).n,
    classes: one('SELECT COUNT(*) AS n FROM classes').n,
    topics: one('SELECT COUNT(*) AS n FROM topics').n,
    attempts: one("SELECT COUNT(*) AS n FROM attempts WHERE status='done'").n,
    attemptsWeek: one("SELECT COUNT(*) AS n FROM attempts WHERE status='done' AND finished_at > ?", weekAgo).n,
    avg: one("SELECT AVG(score) AS a FROM attempts WHERE status='done'").a
  };
  const classes = all(`SELECT c.id, c.grade, c.letter,
      (SELECT COUNT(*) FROM users u WHERE u.class_id = c.id AND u.role='student') AS students,
      (SELECT AVG(a.score) FROM attempts a JOIN users u ON u.id = a.user_id WHERE u.class_id = c.id AND a.status='done') AS avg
    FROM classes c ORDER BY c.grade, c.letter`);
  const recent = all(`SELECT a.id, a.score, a.finished_at, u.name, c.grade, c.letter, t.title, t.num FROM attempts a
      JOIN users u ON u.id = a.user_id LEFT JOIN classes c ON c.id = u.class_id JOIN topics t ON t.id = a.topic_id
      WHERE a.status='done' ORDER BY a.finished_at DESC LIMIT 8`);
  const hardest = all(`SELECT t.id, t.grade, t.num, t.title, AVG(a.score) AS avg, COUNT(*) AS n FROM attempts a JOIN topics t ON t.id = a.topic_id
      WHERE a.status='done' GROUP BY t.id HAVING n >= 1 ORDER BY avg ASC LIMIT 5`);
  const issues = all(`SELECT t.id, t.grade, t.num, t.title,
      (SELECT COUNT(*) FROM questions q WHERE q.topic_id=t.id AND q.kind='test') AS tests,
      (t.lecture_url = '' AND t.lecture_html = '' AND t.slides_url = '' AND t.video_url = '') AS empty, t.published
    FROM topics t WHERE tests = 0 OR empty = 1 OR t.published = 0 ORDER BY t.grade, t.num LIMIT 8`);
  const activity = all(`SELECT finished_at FROM attempts WHERE status='done' AND finished_at > ?`, Date.now() - 14 * 864e5).map(x => S.dayNo(x.finished_at));
  const today = S.dayNo(Date.now());
  const days = Array.from({ length: 14 }, (_, i) => ({ day: today - 13 + i, n: activity.filter(d => d === today - 13 + i).length }));
  res.json({ counts, classes, recent, hardest, issues, days });
});

/* =================== CLASSES =================== */
r.get('/classes', (_req, res) => {
  res.json(all(`SELECT c.id, c.grade, c.letter,
      (SELECT COUNT(*) FROM users u WHERE u.class_id = c.id AND u.role='student') AS students,
      (SELECT AVG(a.score) FROM attempts a JOIN users u ON u.id = a.user_id WHERE u.class_id = c.id AND a.status='done') AS avg,
      (SELECT COUNT(*) FROM topics t WHERE t.grade = c.grade AND t.published = 1) AS topics
    FROM classes c ORDER BY c.grade, c.letter`));
});
r.post('/classes', (req, res) => {
  const grade = v.int(req.body.grade, 'Sinf', { min: 5, max: 11 });
  const letter = v.str(req.body.letter, 'Sinf harfi', { min: 1, max: 3 }).toUpperCase();
  if (!/^[A-ZА-ЯЎҚҒҲ]{1,3}$/.test(letter)) sec.fail(400, "Sinf harfi faqat harflardan iborat bo'lsin");
  if (one('SELECT 1 FROM classes WHERE grade=? AND letter=?', grade, letter)) sec.fail(409, `${grade}-${letter} sinfi allaqachon mavjud`);
  const id = run('INSERT INTO classes(grade, letter) VALUES(?,?)', grade, letter).lastInsertRowid;
  res.json({ id: Number(id) });
});
r.delete('/classes/:id', (req, res) => {
  const id = v.id(req.params.id);
  if (one("SELECT 1 FROM users WHERE class_id = ? AND role='student'", id)) sec.fail(409, "Sinfda o'quvchilar bor. Avval ularni boshqa sinfga o'tkazing yoki o'chiring.");
  run('DELETE FROM classes WHERE id = ?', id);
  res.json({ ok: true });
});

/* =================== STUDENTS =================== */
const CYR = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'x', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya', 'ў': 'o', 'қ': 'q', 'ғ': 'g', 'ҳ': 'h' };
const translit = s => String(s).toLowerCase().split('').map(c => CYR[c] ?? c).join('').replace(/[^a-z0-9]/g, '');
function makeLogin(name, cls) {
  const parts = String(name).trim().split(/\s+/);
  const base = (translit(parts[1] || parts[0]) || 'oquvchi').slice(0, 14);
  const suf = cls.grade + translit(cls.letter);
  let login = base + suf, i = 2;
  while (one('SELECT 1 FROM users WHERE login = ?', login)) login = base + suf + i++;
  return login;
}
const getClass = id => { const c = one('SELECT * FROM classes WHERE id = ?', v.id(id, 'Sinf')); if (!c) sec.fail(404, 'Sinf topilmadi'); return c; };
const getStudent = id => { const s = one("SELECT * FROM users WHERE id = ? AND role='student'", v.id(id, "O'quvchi")); if (!s) sec.fail(404, "O'quvchi topilmadi"); return s; };

r.get('/students', (req, res) => {
  const classId = req.query.class_id ? v.id(req.query.class_id, 'Sinf') : null;
  const rows = all(`SELECT u.id, u.name, u.login, u.active, u.class_id, c.grade, c.letter, u.created_at,
      (SELECT AVG(a.score) FROM attempts a WHERE a.user_id = u.id AND a.status='done'
         AND a.id = (SELECT MAX(id) FROM attempts b WHERE b.user_id = a.user_id AND b.topic_id = a.topic_id AND b.status='done')) AS avg,
      (SELECT COUNT(DISTINCT topic_id) FROM attempts a WHERE a.user_id = u.id AND a.status='done') AS tests,
      (SELECT MAX(at) FROM (SELECT at FROM progress WHERE user_id = u.id UNION ALL SELECT started_at FROM attempts WHERE user_id = u.id)) AS last_seen
    FROM users u LEFT JOIN classes c ON c.id = u.class_id
    WHERE u.role = 'student' ${classId ? 'AND u.class_id = ?' : ''} ORDER BY c.grade, c.letter, u.name`, ...(classId ? [classId] : []));
  res.json(rows);
});

r.post('/students', async (req, res) => {
  const name = v.str(req.body.name, 'F.I.Sh', { min: 3, max: 80 });
  const cls = getClass(req.body.classId);
  const login = req.body.login ? v.login(req.body.login) : makeLogin(name, cls);
  if (one('SELECT 1 FROM users WHERE login = ?', login)) sec.fail(409, `«${login}» logini band`);
  const password = req.body.password ? v.password(req.body.password) : sec.generatePassword();
  const id = run("INSERT INTO users(role, name, login, pass_hash, class_id, created_at) VALUES('student',?,?,?,?,?)",
    name, login, await sec.hashPassword(password), cls.id, Date.now()).lastInsertRowid;
  res.json({ id: Number(id), name, login, password, cls: `${cls.grade}-${cls.letter}` });
});

r.post('/students/bulk', async (req, res) => {
  const cls = getClass(req.body.classId);
  const names = (Array.isArray(req.body.names) ? req.body.names : [])
    .map(n => String(n || '').replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  if (!names.length) sec.fail(400, "Ro'yxat bo'sh");
  if (names.length > 60) sec.fail(400, "Bir martada 60 tadan ko'p o'quvchi qo'shib bo'lmaydi");
  names.forEach((n, i) => { if (n.length < 3 || n.length > 80) sec.fail(400, `${i + 1}-qator («${n.slice(0, 40)}»): F.I.Sh 3–80 belgidan iborat bo'lsin`); });
  const prepared = await Promise.all(names.map(async name => { const password = sec.generatePassword(); return { name, password, hash: await sec.hashPassword(password) }; }));
  const out = tx(() => prepared.map(p => {
    const login = makeLogin(p.name, cls);
    run("INSERT INTO users(role, name, login, pass_hash, class_id, created_at) VALUES('student',?,?,?,?,?)", p.name, login, p.hash, cls.id, Date.now());
    return { name: p.name, login, password: p.password, cls: `${cls.grade}-${cls.letter}` };
  }));
  res.json(out);
});

r.patch('/students/:id', (req, res) => {
  const s = getStudent(req.params.id);
  const name = req.body.name !== undefined ? v.str(req.body.name, 'F.I.Sh', { min: 3, max: 80 }) : s.name;
  const login = req.body.login !== undefined ? v.login(req.body.login) : s.login;
  if (login.toLowerCase() !== s.login.toLowerCase() && one('SELECT 1 FROM users WHERE login = ?', login)) sec.fail(409, `«${login}» logini band`);
  const classId = req.body.classId !== undefined ? getClass(req.body.classId).id : s.class_id;
  const active = req.body.active !== undefined ? (v.bool(req.body.active) ? 1 : 0) : s.active;
  run('UPDATE users SET name=?, login=?, class_id=?, active=? WHERE id=?', name, login, classId, active, s.id);
  if (!active) run('DELETE FROM sessions WHERE user_id = ?', s.id); // a blocked student is logged out immediately
  res.json({ ok: true });
});

r.post('/students/:id/reset-password', async (req, res) => {
  const s = getStudent(req.params.id);
  const password = sec.generatePassword();
  run('UPDATE users SET pass_hash = ? WHERE id = ?', await sec.hashPassword(password), s.id);
  run('DELETE FROM sessions WHERE user_id = ?', s.id);
  res.json({ name: s.name, login: s.login, password });
});

r.delete('/students/:id', (req, res) => {
  const s = getStudent(req.params.id);
  run('DELETE FROM users WHERE id = ?', s.id); // attempts, progress, sessions cascade
  res.json({ ok: true });
});

r.get('/students/:id', (req, res) => {
  const s = getStudent(req.params.id);
  const cls = s.class_id ? one('SELECT * FROM classes WHERE id=?', s.class_id) : null;
  const results = all(`SELECT a.id, a.score, a.correct, a.total, a.finished_at, a.started_at, a.auto, t.title, t.num FROM attempts a
      JOIN topics t ON t.id = a.topic_id WHERE a.user_id = ? AND a.status='done' ORDER BY a.finished_at DESC`, s.id);
  res.json({ id: s.id, name: s.name, login: s.login, active: !!s.active, cls, summary: S.studentSummary(s.id), results });
});

/* =================== TOPICS =================== */
r.get('/topics', (req, res) => {
  const grade = req.query.grade ? v.int(req.query.grade, 'Sinf', { min: 5, max: 11 }) : null;
  res.json(all(`SELECT t.id, t.grade, t.num, t.quarter, t.title, t.type, t.published, t.due_at, t.test_time, t.updated_at,
      t.lecture_url <> '' OR t.lecture_html <> '' AS has_lecture, t.slides_url <> '' AS has_slides, t.video_url <> '' AS has_video,
      (SELECT COUNT(*) FROM questions q WHERE q.topic_id=t.id AND q.kind='test') AS tests,
      (SELECT COUNT(*) FROM questions q WHERE q.topic_id=t.id AND q.kind='quiz') AS quiz,
      (SELECT COUNT(DISTINCT user_id) FROM attempts a WHERE a.topic_id=t.id AND a.status='done') AS done,
      (SELECT AVG(score) FROM attempts a WHERE a.topic_id=t.id AND a.status='done') AS avg
    FROM topics t ${grade ? 'WHERE t.grade = ?' : ''} ORDER BY t.grade, t.quarter, t.num`, ...(grade ? [grade] : [])));
});

const loadQuestions = (id, kind) => all('SELECT text, options, answer FROM questions WHERE topic_id=? AND kind=? ORDER BY position', id, kind)
  .map(q => ({ text: q.text, options: JSON.parse(q.options), answer: q.answer }));
const getTopic = id => { const t = one('SELECT * FROM topics WHERE id = ?', v.id(id, 'Mavzu')); if (!t) sec.fail(404, 'Mavzu topilmadi'); return t; };

r.get('/topics/:id', (req, res) => {
  const t = getTopic(req.params.id);
  res.json({ ...t, tests: loadQuestions(t.id, 'test'), quiz: loadQuestions(t.id, 'quiz') });
});

function readTopicBody(b) {
  return {
    grade: v.int(b.grade, 'Sinf', { min: 5, max: 11 }),
    num: v.int(b.num, 'Dars raqami', { min: 1, max: 200 }),
    quarter: v.int(b.quarter, 'Chorak', { min: 1, max: 4 }),
    title: v.str(b.title, 'Mavzu nomi', { min: 2, max: 200 }),
    type: v.oneOf(b.type || TYPES[0], 'Dars turi', TYPES),
    summary: v.str(b.summary ?? '', 'Qisqa tavsif', { max: 500, optional: true }),
    lecture_url: v.url(b.lecture_url, "Ma'ruza havolasi"),
    slides_url: v.url(b.slides_url, 'Taqdimot havolasi'),
    video_url: v.url(b.video_url, 'Video havolasi'),
    lecture_html: QZ.cleanLectureHtml(v.str(b.lecture_html ?? '', "Ma'ruza matni", { max: 2_000_000, optional: true, trim: false })),
    test_time: v.int(b.test_time ?? 0, 'Test vaqti', { min: 0, max: 180 }),
    shuffle: v.bool(b.shuffle) ? 1 : 0,
    show_answers: v.bool(b.show_answers) ? 1 : 0,
    published: v.bool(b.published) ? 1 : 0,
    due_at: v.int(b.due_at, 'Muddat', { min: 0, optional: true, fallback: null }),
    tests: QZ.cleanQuestions(b.tests || [], 'Test'),
    quiz: QZ.cleanQuestions(b.quiz || [], 'Viktorina')
  };
}
function writeQuestions(topicId, tests, quiz) {
  run('DELETE FROM questions WHERE topic_id = ?', topicId);
  const ins = (kind, list) => list.forEach((q, i) => run('INSERT INTO questions(topic_id,kind,position,text,options,answer) VALUES(?,?,?,?,?,?)', topicId, kind, i, q.text, JSON.stringify(q.options), q.answer));
  ins('test', tests); ins('quiz', quiz);
}

r.post('/topics', (req, res) => {
  const d = readTopicBody(req.body);
  const now = Date.now();
  const id = tx(() => {
    const id = Number(run(`INSERT INTO topics(grade,num,quarter,title,type,summary,lecture_url,slides_url,video_url,lecture_html,test_time,shuffle,show_answers,published,due_at,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, d.grade, d.num, d.quarter, d.title, d.type, d.summary, d.lecture_url, d.slides_url, d.video_url, d.lecture_html,
      d.test_time, d.shuffle, d.show_answers, d.published, d.due_at, now, now).lastInsertRowid);
    writeQuestions(id, d.tests, d.quiz);
    return id;
  });
  res.json({ id });
});

r.put('/topics/:id', (req, res) => {
  const t = getTopic(req.params.id);
  const d = readTopicBody(req.body);
  tx(() => {
    run(`UPDATE topics SET grade=?,num=?,quarter=?,title=?,type=?,summary=?,lecture_url=?,slides_url=?,video_url=?,lecture_html=?,test_time=?,shuffle=?,show_answers=?,published=?,due_at=?,updated_at=? WHERE id=?`,
      d.grade, d.num, d.quarter, d.title, d.type, d.summary, d.lecture_url, d.slides_url, d.video_url, d.lecture_html, d.test_time, d.shuffle, d.show_answers, d.published, d.due_at, Date.now(), t.id);
    writeQuestions(t.id, d.tests, d.quiz); // running attempts are unaffected: they use their own snapshot
  });
  res.json({ ok: true });
});

/** Quick changes from the course board: publish toggle, move between quarters, reorder. */
r.patch('/topics/:id', (req, res) => {
  const t = getTopic(req.params.id);
  const published = req.body.published !== undefined ? (v.bool(req.body.published) ? 1 : 0) : t.published;
  const quarter = req.body.quarter !== undefined ? v.int(req.body.quarter, 'Chorak', { min: 1, max: 4 }) : t.quarter;
  const num = req.body.num !== undefined ? v.int(req.body.num, 'Dars raqami', { min: 1, max: 200 }) : t.num;
  run('UPDATE topics SET published=?, quarter=?, num=?, updated_at=? WHERE id=?', published, quarter, num, Date.now(), t.id);
  res.json({ ok: true });
});

r.post('/topics/:id/duplicate', (req, res) => {
  const t = getTopic(req.params.id);
  const num = (one('SELECT MAX(num) AS m FROM topics WHERE grade = ?', t.grade).m || 0) + 1;
  const id = tx(() => {
    const now = Date.now();
    const id = Number(run(`INSERT INTO topics(grade,num,quarter,title,type,summary,lecture_url,slides_url,video_url,lecture_html,test_time,shuffle,show_answers,published,due_at,created_at,updated_at)
      SELECT grade,?,quarter,title || ' (nusxa)',type,summary,lecture_url,slides_url,video_url,lecture_html,test_time,shuffle,show_answers,0,NULL,?,? FROM topics WHERE id=?`, num, now, now, t.id).lastInsertRowid);
    run('INSERT INTO questions(topic_id,kind,position,text,options,answer) SELECT ?,kind,position,text,options,answer FROM questions WHERE topic_id=?', id, t.id);
    return id;
  });
  res.json({ id });
});

r.delete('/topics/:id', (req, res) => {
  const t = getTopic(req.params.id);
  run('DELETE FROM topics WHERE id = ?', t.id);
  res.json({ ok: true });
});

/** Per-question statistics: which questions the class gets wrong most often. */
r.get('/topics/:id/analysis', (req, res) => {
  A.finalizeExpired();
  const t = getTopic(req.params.id);
  const classId = req.query.class_id ? v.id(req.query.class_id, 'Sinf') : null;
  const rows = all(`SELECT a.snapshot, a.answers, a.score FROM attempts a JOIN users u ON u.id = a.user_id
      WHERE a.topic_id = ? AND a.status = 'done' ${classId ? 'AND u.class_id = ?' : ''}
        AND a.id = (SELECT MAX(id) FROM attempts b WHERE b.user_id = a.user_id AND b.topic_id = a.topic_id AND b.status='done')`, t.id, ...(classId ? [classId] : []));
  const map = new Map();
  const dist = Array(11).fill(0);
  rows.forEach(a => {
    dist[Math.floor(a.score)]++;
    const snap = JSON.parse(a.snapshot), ans = JSON.parse(a.answers || '{}');
    snap.forEach((q, i) => {
      const k = q.text;
      if (!map.has(k)) map.set(k, { text: q.text, options: q.options, answer: q.answer, n: 0, ok: 0, picks: q.options.map(() => 0), skipped: 0 });
      const m = map.get(k); m.n++;
      if (ans[i] === undefined) m.skipped++;
      else { const o = q.perm[ans[i]]; if (m.picks[o] !== undefined) m.picks[o]++; if (o === q.answer) m.ok++; }
    });
  });
  res.json({
    topic: { id: t.id, title: t.title, grade: t.grade, num: t.num }, students: rows.length,
    avg: rows.length ? rows.reduce((s, a) => s + a.score, 0) / rows.length : null, dist,
    questions: [...map.values()].sort((a, b) => a.ok / a.n - b.ok / b.n)
  });
});

/* =================== IMPORT =================== */
r.post('/import/docx', docUpload.single('file'), async (req, res) => {
  if (!req.file) sec.fail(400, 'Fayl tanlanmagan');
  const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  const { text, html } = await QZ.readDocument(req.file.buffer, name);
  if (!text.trim()) sec.fail(400, "Faylda matn topilmadi");
  const parsed = QZ.parseQuestionsText(text);
  if (parsed.length) return res.json({ mode: 'parsed', tests: parsed, quiz: [], lectureHtml: '', title: '' });
  const gen = QZ.generateQuestions(text, req.body.title || name);
  const first = text.split('\n').map(s => s.trim()).find(Boolean) || '';
  res.json({ mode: 'generated', tests: gen.tests, quiz: gen.quiz, lectureHtml: html, title: first.length <= 120 ? first : '' });
});

r.post('/import/text', (req, res) => {
  const text = v.str(req.body.text, 'Matn', { min: 1, max: 200000, trim: false });
  res.json({ questions: QZ.parseQuestionsText(text) });
});

/** Imports topics from the old single-file portal (its .json exports or backup). */
r.post('/import/legacy', (req, res) => {
  const body = req.body;
  const list = Array.isArray(body) ? body : Array.isArray(body?.topics) ? body.topics : body?.title ? [body] : null;
  if (!list || !list.length) sec.fail(400, 'Faylda mavzular topilmadi');
  if (list.length > 500) sec.fail(400, "Juda ko'p mavzu");
  // Old files may contain half-filled questions: import the good ones, skip the rest
  const keepValid = list => list.filter(q => q.text).flatMap(q => { try { return QZ.cleanQuestions([q], 'Savol'); } catch { return []; } }).slice(0, 100);
  const map = (arr, key) => (Array.isArray(arr) ? arr : []).map(q => ({ text: q?.q ?? q?.text, options: q?.[key] ?? q?.options ?? q?.opts, answer: q?.ans ?? q?.answer }));
  const n = tx(() => {
    let n = 0;
    list.forEach(raw => {
      const tests = keepValid(map(raw.tests, 'opts'));
      const quiz = keepValid(map(raw.quizGame || raw.quiz, 'options'));
      const grade = Math.min(11, Math.max(5, Number(raw.grade) || 10));
      const safeUrl = (u, n) => { try { return v.url(u || '', n); } catch { return ''; } };
      const id = insertTopic({ grade, num: Math.max(1, Number(raw.id ?? raw.num) || 1), quarter: Math.min(4, Math.max(1, Number(raw.quarter) || 1)), title: v.str(raw.title, 'Mavzu nomi', { min: 1, max: 200 }), type: TYPES.includes(raw.type) ? raw.type : TYPES[0], lecture_html: QZ.cleanLectureHtml(raw.lecture || raw.lecture_html || ''), test_time: Math.min(180, Math.max(0, Number(raw.testTime ?? raw.test_time) || 0)), tests, quiz });
      run('UPDATE topics SET lecture_url=?, slides_url=?, video_url=? WHERE id=?', safeUrl(raw.lectureUrl ?? raw.lecture_url, 'Havola'), safeUrl(raw.slidesUrl ?? raw.preziUrl ?? raw.slides_url, 'Havola'), safeUrl(raw.videoUrl ?? raw.video_url, 'Havola'), id);
      n++;
    });
    return n;
  });
  res.json({ imported: n });
});

r.get('/export/topics', (req, res) => {
  const grade = req.query.grade ? v.int(req.query.grade, 'Sinf', { min: 5, max: 11 }) : null;
  const topics = all(`SELECT * FROM topics ${grade ? 'WHERE grade = ?' : ''} ORDER BY grade, quarter, num`, ...(grade ? [grade] : []))
    .map(t => ({ grade: t.grade, num: t.num, quarter: t.quarter, title: t.title, type: t.type, summary: t.summary, lecture_url: t.lecture_url, slides_url: t.slides_url, video_url: t.video_url, lecture_html: t.lecture_html, test_time: t.test_time, tests: loadQuestions(t.id, 'test'), quiz: loadQuestions(t.id, 'quiz') }));
  res.setHeader('Content-Disposition', `attachment; filename="mavzular${grade ? '_' + grade + '-sinf' : ''}.json"`);
  res.json({ format: 'infolab-topics', version: 2, exportedAt: Date.now(), topics });
});

/* =================== GRADEBOOK =================== */
r.get('/gradebook', (req, res) => {
  A.finalizeExpired();
  const classId = req.query.class_id ? v.id(req.query.class_id, 'Sinf') : null;
  const topicId = req.query.topic_id ? v.id(req.query.topic_id, 'Mavzu') : null;
  const where = ["a.status = 'done'", 'a.id = (SELECT MAX(id) FROM attempts b WHERE b.user_id = a.user_id AND b.topic_id = a.topic_id AND b.status = \'done\')'];
  const params = [];
  if (classId) { where.push('u.class_id = ?'); params.push(classId); }
  if (topicId) { where.push('a.topic_id = ?'); params.push(topicId); }
  const rows = all(`SELECT a.id, a.user_id, a.topic_id, a.score, a.correct, a.total, a.started_at, a.finished_at, a.auto,
      u.name, c.grade, c.letter, t.title, t.num,
      (SELECT COUNT(*) FROM attempts x WHERE x.user_id = a.user_id AND x.topic_id = a.topic_id AND x.status='done') AS tries,
      EXISTS(SELECT 1 FROM retakes rt WHERE rt.user_id = a.user_id AND rt.topic_id = a.topic_id) AS retake
    FROM attempts a JOIN users u ON u.id = a.user_id LEFT JOIN classes c ON c.id = u.class_id JOIN topics t ON t.id = a.topic_id
    WHERE ${where.join(' AND ')} ORDER BY a.finished_at DESC LIMIT 2000`, ...params);
  let matrix = null;
  if (classId) {
    const cls = getClass(classId);
    const students = all("SELECT id, name FROM users WHERE role='student' AND class_id = ? ORDER BY name", classId);
    const topics = all("SELECT id, num, title FROM topics WHERE grade = ? AND EXISTS(SELECT 1 FROM questions q WHERE q.topic_id = topics.id AND q.kind='test') ORDER BY quarter, num", cls.grade);
    matrix = { students, topics, cells: rows.map(x => [x.user_id, x.topic_id, x.score]) };
  }
  res.json({ rows, matrix });
});

r.get('/attempts/:id', (req, res) => {
  const a = one('SELECT a.*, u.name, t.title, t.num FROM attempts a JOIN users u ON u.id=a.user_id JOIN topics t ON t.id=a.topic_id WHERE a.id = ?', v.id(req.params.id));
  if (!a || a.status !== 'done') sec.fail(404, 'Natija topilmadi');
  const latest = one("SELECT MAX(id) AS id FROM attempts WHERE user_id=? AND topic_id=? AND status='done'", a.user_id, a.topic_id).id;
  res.json({ name: a.name, title: a.title, num: a.num, userId: a.user_id, topicId: a.topic_id, latest: latest === a.id,
    retake: !!one('SELECT 1 FROM retakes WHERE user_id=? AND topic_id=?', a.user_id, a.topic_id), result: A.resultSummary(a), review: A.review(a, true) });
});

r.post('/retake', (req, res) => {
  const userId = getStudent(req.body.userId).id;
  const topicId = getTopic(req.body.topicId).id;
  if (v.bool(req.body.allow)) run('INSERT OR IGNORE INTO retakes(user_id, topic_id) VALUES(?,?)', userId, topicId);
  else run('DELETE FROM retakes WHERE user_id=? AND topic_id=?', userId, topicId);
  res.json({ ok: true });
});

r.delete('/attempts/:id', (req, res) => {
  run("DELETE FROM attempts WHERE id = ? AND status='done'", v.id(req.params.id));
  res.json({ ok: true });
});

/* =================== ANNOUNCEMENTS =================== */
r.get('/news', (_req, res) => {
  res.json(all('SELECT n.*, u.name AS author FROM announcements n LEFT JOIN users u ON u.id = n.author_id ORDER BY pinned DESC, created_at DESC LIMIT 200'));
});
r.post('/news', (req, res) => {
  const text = v.str(req.body.text, "E'lon matni", { min: 2, max: 2000 });
  const target = String(req.body.target || 'all');
  if (target !== 'all') {
    const m = target.match(/^(g|c):(\d+)$/);
    if (!m) sec.fail(400, 'Qabul qiluvchi noto\'g\'ri');
    if (m[1] === 'g') v.int(m[2], 'Sinf', { min: 5, max: 11 }); else getClass(m[2]);
  }
  const id = run('INSERT INTO announcements(author_id, target, text, pinned, created_at) VALUES(?,?,?,?,?)', req.user.id, target, text, v.bool(req.body.pinned) ? 1 : 0, Date.now()).lastInsertRowid;
  res.json({ id: Number(id) });
});
r.patch('/news/:id', (req, res) => { run('UPDATE announcements SET pinned = ? WHERE id = ?', v.bool(req.body.pinned) ? 1 : 0, v.id(req.params.id)); res.json({ ok: true }); });
r.delete('/news/:id', (req, res) => { run('DELETE FROM announcements WHERE id = ?', v.id(req.params.id)); res.json({ ok: true }); });

/* =================== SETTINGS & TEACHERS (admin) =================== */
r.put('/settings', requireAdmin, (req, res) => {
  setSetting('school', v.str(req.body.school, 'Maktab nomi', { min: 2, max: 80 }));
  res.json({ ok: true, school: getSetting('school') });
});
r.get('/teachers', requireAdmin, (_req, res) => {
  res.json(all("SELECT id, name, login, role, active, created_at FROM users WHERE role IN ('admin','teacher') ORDER BY role, name"));
});
r.post('/teachers', requireAdmin, async (req, res) => {
  const name = v.str(req.body.name, 'Ism', { min: 2, max: 80 });
  const login = v.login(req.body.login);
  if (one('SELECT 1 FROM users WHERE login = ?', login)) sec.fail(409, `«${login}» logini band`);
  const password = sec.generatePassword(10);
  run("INSERT INTO users(role, name, login, pass_hash, created_at) VALUES('teacher',?,?,?,?)", name, login, await sec.hashPassword(password), Date.now());
  res.json({ name, login, password });
});
r.patch('/teachers/:id', requireAdmin, (req, res) => {
  const id = v.id(req.params.id);
  if (id === req.user.id) sec.fail(400, "O'z hisobingizni bloklay olmaysiz");
  const t = one("SELECT * FROM users WHERE id=? AND role='teacher'", id); if (!t) sec.fail(404, "O'qituvchi topilmadi");
  const active = v.bool(req.body.active) ? 1 : 0;
  run('UPDATE users SET active=? WHERE id=?', active, id);
  if (!active) run('DELETE FROM sessions WHERE user_id = ?', id);
  res.json({ ok: true });
});
r.post('/teachers/:id/reset-password', requireAdmin, async (req, res) => {
  const t = one("SELECT * FROM users WHERE id=? AND role='teacher'", v.id(req.params.id)); if (!t) sec.fail(404, "O'qituvchi topilmadi");
  const password = sec.generatePassword(10);
  run('UPDATE users SET pass_hash=? WHERE id=?', await sec.hashPassword(password), t.id);
  run('DELETE FROM sessions WHERE user_id = ?', t.id);
  res.json({ name: t.name, login: t.login, password });
});
r.delete('/teachers/:id', requireAdmin, (req, res) => {
  const t = one("SELECT * FROM users WHERE id=? AND role='teacher'", v.id(req.params.id)); if (!t) sec.fail(404, "O'qituvchi topilmadi");
  run('DELETE FROM users WHERE id=?', t.id);
  res.json({ ok: true });
});

module.exports = r;
