'use strict';
const { one, all } = require('./db');

const TZ_OFFSET_MS = Number(process.env.TZ_OFFSET_HOURS ?? 5) * 3600e3; // Toshkent: UTC+5
const dayNo = ts => Math.floor((ts + TZ_OFFSET_MS) / 864e5);

/** Latest finished attempt per topic for one student. */
function latestResults(userId) {
  return all(`SELECT a.id, a.topic_id, a.correct, a.total, a.score, a.started_at, a.finished_at, a.auto,
                (SELECT COUNT(*) FROM attempts x WHERE x.user_id = a.user_id AND x.topic_id = a.topic_id AND x.status = 'done') AS tries
              FROM attempts a
              WHERE a.user_id = ? AND a.status = 'done'
                AND a.id = (SELECT MAX(id) FROM attempts b WHERE b.user_id = a.user_id AND b.topic_id = a.topic_id AND b.status = 'done')`, userId);
}

function levelFromXp(xp) {
  // Level n needs 50·n·(n-1) XP: 0, 100, 300, 600, 1000 …
  let level = 1;
  while (50 * (level + 1) * level <= xp) level++;
  const from = 50 * level * (level - 1), to = 50 * (level + 1) * level;
  return { level, from, to, pct: Math.round((xp - from) / (to - from) * 100) };
}

function xpOf(userId) {
  const mat = one('SELECT COUNT(*) AS n FROM progress WHERE user_id = ?', userId).n;
  const tests = latestResults(userId);
  const quiz = one('SELECT COALESCE(SUM(best),0) AS s FROM quiz_best WHERE user_id = ?', userId).s;
  return mat * 5 + Math.round(tests.reduce((s, t) => s + t.score * 10, 0)) + Math.floor(quiz / 50);
}

function streakOf(userId) {
  const days = new Set([
    ...all('SELECT at FROM progress WHERE user_id = ?', userId).map(r => dayNo(r.at)),
    ...all("SELECT finished_at AS at FROM attempts WHERE user_id = ? AND status='done'", userId).map(r => dayNo(r.at))
  ]);
  let d = dayNo(Date.now());
  if (!days.has(d)) d--; // yesterday still keeps the streak alive
  let n = 0;
  while (days.has(d)) { n++; d--; }
  return n;
}

const BADGES = [
  { id: 'first', icon: '🚀', name: 'Birinchi qadam', desc: 'Birinchi testni topshirish' },
  { id: 'perfect', icon: '💯', name: 'Mukammal', desc: 'Testdan 10 ball olish' },
  { id: 'scholar', icon: '🎓', name: 'Bilimdon', desc: '5 ta testni topshirish' },
  { id: 'steady', icon: '🏅', name: "A'lochi", desc: "3 ta testdan 8+ ball olish" },
  { id: 'explorer', icon: '🧭', name: 'Izlanuvchan', desc: "10 ta materialni o'rganish" },
  { id: 'gamer', icon: '🎮', name: 'Viktorina ustasi', desc: "Viktorinada 1000+ ball to'plash" },
  { id: 'streak', icon: '🔥', name: 'Olovli seriya', desc: '3 kun ketma-ket faollik' }
];

function badgesOf(userId, ctx) {
  const tests = ctx.tests, mat = ctx.materials, quizMax = ctx.quizMax, streak = ctx.streak;
  const earned = new Set();
  if (tests.length >= 1) earned.add('first');
  if (tests.some(t => t.score >= 10)) earned.add('perfect');
  if (tests.length >= 5) earned.add('scholar');
  if (tests.filter(t => t.score >= 8).length >= 3) earned.add('steady');
  if (mat >= 10) earned.add('explorer');
  if (quizMax >= 1000) earned.add('gamer');
  if (streak >= 3) earned.add('streak');
  return BADGES.map(b => ({ ...b, earned: earned.has(b.id) }));
}

function studentSummary(userId) {
  const tests = latestResults(userId);
  const materials = one('SELECT COUNT(*) AS n FROM progress WHERE user_id = ?', userId).n;
  const quizMax = one('SELECT COALESCE(MAX(best),0) AS m FROM quiz_best WHERE user_id = ?', userId).m;
  const streak = streakOf(userId);
  const xp = xpOf(userId);
  const avg = tests.length ? tests.reduce((s, t) => s + t.score, 0) / tests.length : null;
  return { xp, ...levelFromXp(xp), streak, avg, testsDone: tests.length, materials, badges: badgesOf(userId, { tests, materials, quizMax, streak }) };
}

/** Class leaderboard ordered by XP. */
function classBoard(classId) {
  const studs = all("SELECT id, name FROM users WHERE role='student' AND active=1 AND class_id = ?", classId);
  return studs.map(s => {
    const tests = latestResults(s.id);
    return { id: s.id, name: s.name, xp: xpOf(s.id), tests: tests.length, avg: tests.length ? tests.reduce((a, t) => a + t.score, 0) / tests.length : null };
  }).sort((a, b) => b.xp - a.xp || (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name));
}

module.exports = { latestResults, levelFromXp, xpOf, streakOf, studentSummary, classBoard, BADGES, dayNo };
