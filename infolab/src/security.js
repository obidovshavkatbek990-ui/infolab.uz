'use strict';
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { one, run } = require('./db');

const SESSION_DAYS = 7;
const COOKIE = 'infolab_sid';
const IS_PROD = process.env.NODE_ENV === 'production';
const COOKIE_SECURE = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === '1' : IS_PROD;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

async function hashPassword(p) { return bcrypt.hash(String(p), 10); }
async function checkPassword(p, hash) { try { return await bcrypt.compare(String(p), hash); } catch { return false; } }

// A dummy hash so failed logins for unknown users take as long as for real ones
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);

/** Readable random password for students: no look-alike characters (0/O, 1/l). */
function generatePassword(len = 8) {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function setSessionCookie(res, token, maxAgeSec) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (COOKIE_SECURE) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function createSession(res, userId) {
  const token = randomToken();
  const csrf = randomToken(24);
  const now = Date.now();
  run('INSERT INTO sessions(token_hash, user_id, csrf, expires_at, created_at) VALUES(?,?,?,?,?)',
    sha256(token), userId, csrf, now + SESSION_DAYS * 864e5, now);
  run('DELETE FROM sessions WHERE expires_at < ?', now);
  setSessionCookie(res, token, SESSION_DAYS * 86400);
  return csrf;
}

function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
  setSessionCookie(res, '', 0);
}

/** Attaches req.user and req.session if a valid session cookie is present. */
function loadSession(req, _res, next) {
  req.user = null;
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) {
    const row = one(`SELECT s.token_hash, s.csrf, s.expires_at, u.id, u.role, u.name, u.login, u.class_id, u.active, u.news_seen_at
                     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`, sha256(token));
    if (row && row.expires_at > Date.now() && row.active) {
      req.session = { tokenHash: row.token_hash, csrf: row.csrf };
      req.user = { id: row.id, role: row.role, name: row.name, login: row.login, classId: row.class_id, newsSeenAt: row.news_seen_at };
    }
  }
  next();
}

/** Double-submit CSRF protection for every state-changing request made with a session. */
function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !req.session) return next();
  const sent = req.get('X-CSRF-Token') || '';
  const a = Buffer.from(sent), b = Buffer.from(req.session.csrf);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return next(new HttpError(403, "Xavfsizlik tokeni noto'g'ri. Sahifani yangilang."));
  next();
}

const requireAuth = (req, _res, next) => req.user ? next() : next(new HttpError(401, 'Avval tizimga kiring'));
const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new HttpError(401, 'Avval tizimga kiring'));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, "Bu amal uchun ruxsat yo'q"));
  next();
};
const requireTeacher = requireRole('admin', 'teacher');
const requireStudent = requireRole('student');

/** Small in-memory rate limiter (fixed window). */
function rateLimit({ windowMs, max, key, message }) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  return (req, _res, next) => {
    const k = key(req);
    const now = Date.now();
    let h = hits.get(k);
    if (!h || h.reset < now) { h = { n: 0, reset: now + windowMs }; hits.set(k, h); }
    h.n++;
    if (h.n > max) return next(new HttpError(429, message || "Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring."));
    next();
  };
}

/**
 * Counts only FAILED attempts (successful ones never lock anybody out).
 * check() refuses when the key has too many recent failures; fail() records one; reset() clears on success.
 */
function failureLimiter({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  const get = k => { const h = hits.get(k); return h && h.reset > Date.now() ? h : null; };
  return {
    blocked: k => { const h = get(k); return !!h && h.n >= max; },
    fail: k => { let h = get(k); if (!h) { h = { n: 0, reset: Date.now() + windowMs }; hits.set(k, h); } h.n++; },
    reset: k => hits.delete(k)
  };
}

module.exports = {
  failureLimiter,
  HttpError, fail, sha256, randomToken, hashPassword, checkPassword, DUMMY_HASH, generatePassword,
  createSession, destroySession, loadSession, csrfGuard, requireAuth, requireTeacher, requireStudent, requireRole, rateLimit
};
