'use strict';
const express = require('express');
const { one, run, tx, getSetting, setSetting } = require('../db');
const sec = require('../security');
const v = require('../validate');
const { seedDemo } = require('../seed');

const r = express.Router();

const teacherCount = () => one("SELECT COUNT(*) AS n FROM users WHERE role IN ('admin','teacher')").n;

r.get('/health', (_req, res) => res.json({ ok: true }));

r.get('/setup-status', (_req, res) => {
  res.json({ needsSetup: teacherCount() === 0, tokenRequired: !!process.env.SETUP_TOKEN, school: getSetting('school', 'Informatika va AT') });
});

const setupLimiter = sec.rateLimit({ windowMs: 15 * 60e3, max: 20, key: req => 'setup:' + req.ip });
r.post('/setup', setupLimiter, async (req, res) => {
  if (teacherCount() > 0) sec.fail(409, "Tizim allaqachon sozlangan");
  // On a public server set SETUP_TOKEN so that only you can create the first admin account
  if (process.env.SETUP_TOKEN && String(req.body.token || '') !== process.env.SETUP_TOKEN) sec.fail(403, "Sozlash kodi noto'g'ri");
  const school = v.str(req.body.school, 'Maktab nomi', { min: 2, max: 80 });
  const name = v.str(req.body.name, 'Ism', { min: 2, max: 80 });
  const login = v.login(req.body.login);
  const password = v.password(req.body.password);
  const hash = await sec.hashPassword(password);
  let demo = null;
  const userId = tx(() => {
    if (teacherCount() > 0) sec.fail(409, "Tizim allaqachon sozlangan");
    setSetting('school', school);
    const id = run('INSERT INTO users(role,name,login,pass_hash,created_at) VALUES(?,?,?,?,?)', 'admin', name, login, hash, Date.now()).lastInsertRowid;
    if (v.bool(req.body.demo)) demo = seedDemo(id);
    return id;
  });
  if (demo) {
    // Student password is hashed outside the transaction (bcrypt is async)
    run('UPDATE users SET pass_hash = ? WHERE id = ?', await sec.hashPassword(demo.password), demo.studentId);
  }
  const csrf = sec.createSession(res, Number(userId));
  res.json({ ok: true, csrf, demo: demo ? { login: demo.login, password: demo.password } : null });
});

// Brute-force protection that counts only failed logins:
//  - per login: 8 wrong passwords in 15 min locks that login for the rest of the window
//  - per IP: 100 failures (a whole school often shares one public IP, so this is generous)
const perLogin = sec.failureLimiter({ windowMs: 15 * 60e3, max: 8 });
const perIp = sec.failureLimiter({ windowMs: 15 * 60e3, max: 100 });

r.post('/login', async (req, res) => {
  const login = v.str(req.body.login, 'Login', { min: 1, max: 64 });
  const password = v.str(req.body.password, 'Parol', { min: 1, max: 128, trim: false });
  const lk = 'login:' + login.toLowerCase(), ik = 'ip:' + req.ip;
  if (perLogin.blocked(lk)) sec.fail(429, "Bu login uchun juda ko'p noto'g'ri urinish. 15 daqiqadan so'ng qayta urinib ko'ring.");
  if (perIp.blocked(ik)) sec.fail(429, "Juda ko'p noto'g'ri urinish. Birozdan so'ng qayta urinib ko'ring.");
  const u = one('SELECT id, pass_hash, active FROM users WHERE login = ?', login);
  const ok = await sec.checkPassword(password, u ? u.pass_hash : sec.DUMMY_HASH);
  if (!u || !ok) { perLogin.fail(lk); perIp.fail(ik); sec.fail(401, "Login yoki parol noto'g'ri"); }
  if (!u.active) sec.fail(403, "Hisobingiz bloklangan. O'qituvchingizga murojaat qiling.");
  perLogin.reset(lk);
  sec.destroySession(req, res); // never keep a session that existed before this login
  const csrf = sec.createSession(res, u.id);
  res.json({ ok: true, csrf });
});

r.post('/logout', (req, res) => {
  sec.destroySession(req, res);
  res.json({ ok: true });
});

r.get('/me', (req, res) => {
  if (!req.user) return res.json({ user: null, school: getSetting('school', 'Informatika va AT') });
  let cls = null;
  if (req.user.classId) cls = one('SELECT id, grade, letter FROM classes WHERE id = ?', req.user.classId) || null;
  res.json({ user: { id: req.user.id, role: req.user.role, name: req.user.name, login: req.user.login, class: cls }, csrf: req.session.csrf, school: getSetting('school', 'Informatika va AT') });
});

const pwLimiter = sec.rateLimit({ windowMs: 15 * 60e3, max: 10, key: req => 'pw:' + (req.user?.id || req.ip) });
r.post('/me/password', sec.requireAuth, pwLimiter, async (req, res) => {
  const current = v.str(req.body.current, 'Joriy parol', { min: 1, max: 128, trim: false });
  const next = v.password(req.body.next, 'Yangi parol');
  const u = one('SELECT pass_hash FROM users WHERE id = ?', req.user.id);
  if (!(await sec.checkPassword(current, u.pass_hash))) sec.fail(400, "Joriy parol noto'g'ri");
  if (current === next) sec.fail(400, 'Yangi parol eskisidan farq qilishi kerak');
  run('UPDATE users SET pass_hash = ? WHERE id = ?', await sec.hashPassword(next), req.user.id);
  run('DELETE FROM sessions WHERE user_id = ?', req.user.id); // log out every other device
  const csrf = sec.createSession(res, req.user.id);
  res.json({ ok: true, csrf });
});

module.exports = r;
