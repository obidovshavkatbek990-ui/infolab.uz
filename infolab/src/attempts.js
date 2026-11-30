'use strict';
const { one, all, run } = require('./db');
const { shuffle } = require('./questions');

const GRACE_MS = 30e3; // network delay tolerance after the timer ends

/** Freezes the questions of a test at start time so later edits never change a running/finished attempt. */
function buildSnapshot(topic) {
  let qs = all("SELECT id, text, options, answer FROM questions WHERE topic_id = ? AND kind = 'test' ORDER BY position", topic.id)
    .map(q => ({ qid: q.id, text: q.text, options: JSON.parse(q.options), answer: q.answer }));
  if (topic.shuffle) qs = shuffle(qs);
  return qs.map(q => {
    const idx = q.options.map((_, i) => i);
    return { ...q, perm: topic.shuffle ? shuffle(idx) : idx };
  });
}

/** What the student sees: shuffled options, never the answer. */
function publicQuestions(snapshot) {
  return snapshot.map((q, i) => ({ i, text: q.text, options: q.perm.map(o => q.options[o]) }));
}

/** Keeps only answers that point at existing questions/options. */
function sanitizeAnswers(snapshot, answers) {
  const out = {};
  if (!answers || typeof answers !== 'object') return out;
  for (const [k, val] of Object.entries(answers)) {
    const i = Number(k), c = Number(val);
    if (Number.isInteger(i) && i >= 0 && i < snapshot.length && Number.isInteger(c) && c >= 0 && c < snapshot[i].perm.length) out[i] = c;
  }
  return out;
}

function grade(attempt, answers, auto) {
  const snap = JSON.parse(attempt.snapshot);
  const clean = sanitizeAnswers(snap, answers);
  let correct = 0;
  snap.forEach((q, i) => { if (clean[i] !== undefined && q.perm[clean[i]] === q.answer) correct++; });
  const total = snap.length;
  const score = total ? Math.round(correct / total * 100) / 10 : 0;
  const finishedAt = attempt.deadline_at ? Math.min(Date.now(), attempt.deadline_at) : Date.now();
  run(`UPDATE attempts SET status='done', answers=?, finished_at=?, correct=?, total=?, score=?, auto=? WHERE id=? AND status='active'`,
    JSON.stringify(clean), finishedAt, correct, total, score, auto ? 1 : 0, attempt.id);
  return one('SELECT * FROM attempts WHERE id = ?', attempt.id);
}

/** Any attempt whose timer ran out is graded with the answers that were auto-saved in time. */
function finalizeExpired(filter = {}) {
  const now = Date.now() - GRACE_MS;
  const rows = filter.userId
    ? all("SELECT * FROM attempts WHERE status='active' AND deadline_at IS NOT NULL AND deadline_at < ? AND user_id = ?", now, filter.userId)
    : all("SELECT * FROM attempts WHERE status='active' AND deadline_at IS NOT NULL AND deadline_at < ?", now);
  rows.forEach(a => grade(a, JSON.parse(a.answers), true));
}

function review(attempt, withAnswers) {
  const snap = JSON.parse(attempt.snapshot);
  const ans = JSON.parse(attempt.answers || '{}');
  return snap.map((q, i) => {
    const chosen = ans[i] !== undefined ? q.perm[ans[i]] : null;
    return { text: q.text, options: q.options, chosen, correct: chosen === q.answer, answer: withAnswers ? q.answer : undefined };
  });
}

function resultSummary(a) {
  if (!a) return null;
  return { id: a.id, correct: a.correct, total: a.total, score: a.score, startedAt: a.started_at, finishedAt: a.finished_at, duration: Math.round((a.finished_at - a.started_at) / 1000), auto: !!a.auto };
}

module.exports = { buildSnapshot, publicQuestions, sanitizeAnswers, grade, finalizeExpired, review, resultSummary, GRACE_MS };
