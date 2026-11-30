'use strict';
const { fail } = require('./security');

/** Small, strict input validators. Each one throws a 400 HttpError with a readable message. */
const v = {
  str(val, name, { min = 0, max = 500, trim = true, optional = false } = {}) {
    if (val === undefined || val === null) { if (optional) return ''; fail(400, `${name} kiritilmagan`); }
    if (typeof val !== 'string' && typeof val !== 'number') fail(400, `${name} noto'g'ri`);
    const s = trim ? String(val).trim() : String(val);
    if (s.length < min) fail(400, min === 1 ? `${name} bo'sh bo'lmasligi kerak` : `${name} kamida ${min} belgidan iborat bo'lsin`);
    if (s.length > max) fail(400, `${name} juda uzun (maks. ${max} belgi)`);
    return s;
  },
  int(val, name, { min = -Infinity, max = Infinity, optional = false, fallback = null } = {}) {
    if ((val === undefined || val === null || val === '') && optional) return fallback;
    const n = Number(val);
    if (!Number.isInteger(n)) fail(400, `${name} butun son bo'lishi kerak`);
    if (n < min || n > max) fail(400, `${name} ${min}–${max} oralig'ida bo'lishi kerak`);
    return n;
  },
  bool(val) { return val === true || val === 1 || val === '1' || val === 'true'; },
  oneOf(val, name, list) { if (!list.includes(val)) fail(400, `${name} noto'g'ri qiymat`); return val; },
  id(val, name = 'ID') { return v.int(val, name, { min: 1 }); },
  login(val) {
    const s = v.str(val, 'Login', { min: 3, max: 32 });
    if (!/^[a-zA-Z0-9._-]+$/.test(s)) fail(400, "Login faqat lotin harflari, raqamlar va . _ - belgilaridan iborat bo'lsin");
    return s;
  },
  password(val, name = 'Parol') { return v.str(val, name, { min: 6, max: 128, trim: false }); },
  /** URL that is either empty, an http(s) link, or a link to an uploaded file. */
  url(val, name) {
    const s = v.str(val ?? '', name, { max: 1000, optional: true });
    if (!s) return '';
    if (/^\/files\/[a-f0-9]{32}(\.(pdf|mp4|webm|mp3|png|jpg|webp))?$/.test(s)) return s;
    let u;
    try { u = new URL(s); } catch { fail(400, `${name}: havola noto'g'ri`); }
    if (!['http:', 'https:'].includes(u.protocol)) fail(400, `${name}: faqat http/https havolalar qabul qilinadi`);
    return u.toString();
  }
};

module.exports = v;
