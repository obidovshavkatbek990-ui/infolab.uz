// Shared helpers: API client, rendering utilities, router, dialogs, event delegation.
export const app = { me: null, csrf: '', school: 'Informatika va AT' };
/** LOCAL = demo build (Claude artifact): no server, data lives in this browser. */
export const LOCAL = !!window.INFOLAB_LOCAL;
export const ss = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch { } } };

/* ---------------- Brand ---------------- */
export const LOGO = `<svg aria-hidden="true" viewBox="0 0 64 64"><defs><linearGradient id="lgbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d3f91"/><stop offset="1" stop-color="#0c7d84"/></linearGradient><linearGradient id="lgau" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde9a8"/><stop offset="1" stop-color="#f2a93b"/></linearGradient></defs><rect width="64" height="64" rx="17" fill="url(#lgbg)"/><g fill="none" stroke="url(#lgau)" stroke-width="2.8" stroke-linejoin="round"><rect x="18" y="18" width="28" height="28"/><rect x="18" y="18" width="28" height="28" transform="rotate(45 32 32)"/></g><g stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".5"><path d="M32 32 18 18M32 32l14-14M32 32l14 14M32 32 18 46M32 32V12.2M32 32h19.8M32 32v19.8M32 32H12.2"/></g><g fill="#fff"><circle cx="32" cy="32" r="4.6"/><circle cx="18" cy="18" r="2.4"/><circle cx="46" cy="18" r="2.4"/><circle cx="46" cy="46" r="2.4"/><circle cx="18" cy="46" r="2.4"/><circle cx="32" cy="12.2" r="2.4"/><circle cx="51.8" cy="32" r="2.4"/><circle cx="32" cy="51.8" r="2.4"/><circle cx="12.2" cy="32" r="2.4"/></g></svg>`;
export const logoMark = () => `<span class="logo-mark">${LOGO}</span>`;
export const wordmark = () => `<span class="wordmark">Info<em>Lab</em></span>`;

/* ---------------- Formatting ---------------- */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
export const pad = n => String(n).padStart(2, '0');
export const letter = i => String.fromCharCode(65 + i);
export const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
export const firstName = n => { const p = String(n || '').trim().split(/\s+/); return p[1] || p[0] || ''; };
export const scoreCls = s => s == null ? 'faint' : s >= 8 ? 'c-green' : s >= 5 ? 'c-amber' : 'c-red';
export const fmtScore = s => s == null ? '—' : (Math.round(s * 10) / 10).toString();
export function fmtDate(ts, withTime = true) {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` + (withTime ? ` ${pad(d.getHours())}:${pad(d.getMinutes())}` : '');
}
export function fmtDur(sec) { if (sec == null || isNaN(sec)) return '—'; const m = Math.floor(sec / 60), s = sec % 60; return m ? `${m} daq ${s} s` : `${s} s`; }
export function timeAgo(ts) {
  if (!ts) return 'hech qachon';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'hozirgina'; if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`; if (s < 7 * 86400) return `${Math.floor(s / 86400)} kun oldin`;
  return fmtDate(ts, false);
}
const WEEK = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const today = () => { const d = new Date(); return `${WEEK[d.getDay()]}, ${d.getDate()}-${MONTHS[d.getMonth()]}`; };
export const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Xayrli tun' : h < 11 ? 'Xayrli tong' : h < 17 ? 'Xayrli kun' : 'Xayrli kech'; };
export const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = (...a) => { clearTimeout(t); return fn(...a); }; d.cancel = () => clearTimeout(t); return d; };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------------- API ---------------- */
export class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
export async function api(method, url, body, opts = {}) {
  if (LOCAL) {
    const { handle } = await import('./local-api.js');
    try { return await handle(method, url, body); }
    catch (e) {
      if (e.status === 401 && !opts.allow401 && app.me) { app.me = null; go('#/login'); }
      throw new ApiError(e.status || 500, e.status ? e.message : 'Kutilmagan xatolik: ' + e.message);
    }
  }
  const headers = { 'X-CSRF-Token': app.csrf };
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' }); }
  catch { throw new ApiError(0, "Server bilan aloqa yo'q. Internetni tekshiring."); }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    if (res.status === 401 && !opts.allow401 && app.me) { app.me = null; toast('Sessiya tugadi — qaytadan kiring', 'warn'); go('#/login'); }
    throw new ApiError(res.status, data.error || `Xatolik (${res.status})`);
  }
  return data;
}
export const GET = url => api('GET', url);
export const POST = (url, body = {}) => api('POST', url, body);
export const PUT = (url, body = {}) => api('PUT', url, body);
export const PATCH = (url, body = {}) => api('PATCH', url, body);
export const DEL = url => api('DELETE', url);

/** Runs an async action with the button disabled and a spinner; shows errors as toasts. */
export async function busy(btn, fn) {
  if (btn?.dataset.busy) return;
  const html = btn?.innerHTML;
  if (btn) { btn.dataset.busy = '1'; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + (btn.classList.contains('sq') ? '' : ' Kuting…'); }
  try { return await fn(); }
  catch (e) { toast(e.message || 'Xatolik', 'err'); }
  finally { if (btn && btn.isConnected) { delete btn.dataset.busy; btn.disabled = false; btn.innerHTML = html; } }
}

/* ---------------- Toasts, dialogs ---------------- */
export function toast(msg, type = 'info') {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.innerHTML = `<span>${{ ok: '✅', err: '⛔', warn: '⚠️', info: 'ℹ️' }[type] || 'ℹ️'}</span><div>${esc(msg)}</div>`;
  box.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3800);
}

const stack = [];
/** Opens a modal. Returns its element; resolves `closed` promise when closed. */
export function modal(html, { wide = false, onClose } = {}) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="modal glass ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  scrim.addEventListener('mousedown', e => { if (e.target === scrim) closeModal(); });
  $('#layer').append(scrim);
  stack.push({ el: scrim, onClose });
  setTimeout(() => scrim.querySelector('[autofocus], input, textarea, select, .btn.primary')?.focus(), 40);
  return scrim.firstElementChild;
}
export function closeModal() { const top = stack.pop(); if (!top) return; top.el.remove(); top.onClose?.(); }
export function closeAllModals() { while (stack.length) closeModal(); }
export const modalHead = (title, sub = '') => `<div class="modal-head"><div>${sub ? `<div class="kicker">${esc(sub)}</div>` : ''}<h2>${esc(title)}</h2></div><button class="btn ghost sq" data-act="close-modal" aria-label="Yopish">✕</button></div>`;

export function confirmBox(title, text = '', { ok = 'Ha', cancel = 'Bekor qilish', danger = false, icon } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (done) return; done = true; resolve(v); };
    const el = modal(`<div class="confirm"><div class="em">${icon || (danger ? '🗑️' : '❓')}</div><h2>${esc(title)}</h2>${text ? `<p class="muted" style="margin-top:8px">${esc(text)}</p>` : ''}
      <div class="modal-foot"><button class="btn" data-x="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-x="1" autofocus>${esc(ok)}</button></div></div>`, { onClose: () => finish(false) });
    el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; finish(b.dataset.x === '1'); closeModal(); });
  });
}

/** Shows freshly generated logins/passwords once (they are stored only as hashes). */
export function showCredentials(list, title = "Login va parollar") {
  const rows = list.map(c => `<div class="cred"><div><b>${esc(c.name)}</b><div class="tiny muted">${esc(c.cls || '')}</div></div><code>${esc(c.login)}</code><code>${esc(c.password)}</code></div>`).join('');
  modal(`${modalHead(title)}
    <div class="alert warn">⚠️ Parollar faqat hozir ko'rsatiladi — xavfsizlik uchun serverda shifrlangan holda saqlanadi. Ularni chop eting yoki yozib oling.</div>
    ${rows}
    <div class="modal-foot"><button class="btn" data-act="close-modal">Yopish</button><button class="btn" data-act="copy-creds">📋 Nusxalash</button>${LOCAL ? '' : '<button class="btn primary" data-act="print-creds">🖨 Kartochka qilib chop etish</button>'}</div>`);
  app._lastCreds = list;
}
export function printCredentials(list = app._lastCreds || []) {
  if (!list.length) return;
  $('#print').innerHTML = `<h2>${esc(app.school)} — InfoLab kirish ma'lumotlari</h2><div class="cards">${list.map(c => `<div class="card"><b>${esc(c.name)}</b><br>${esc(c.cls || '')}<br>Sayt: <b>${esc(location.host)}</b><br>Login: <code>${esc(c.login)}</code><br>Parol: <code>${esc(c.password)}</code></div>`).join('')}</div>`;
  document.body.classList.add('printing');
  setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('printing'), 400); }, 60);
}

export function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#2fd3c1', '#f5b84a', '#1f4fb8', '#fde9a8', '#0f8a8f'];
  for (let i = 0; i < 90; i++) { const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.background = colors[i % 5]; s.style.animationDelay = Math.random() * .6 + 's'; s.style.animationDuration = 2 + Math.random() * 1.5 + 's'; box.append(s); }
  document.body.append(box); setTimeout(() => box.remove(), 4200);
}

export async function download(name, content, mime) {
  if (LOCAL) {
    const d = window.claude?.use ? await window.claude.use('downloads') : null;
    if (!d) return toast("Bu ko'rinishda faylni yuklab bo'lmaydi", 'warn');
    try { await d.save({ filename: name, data: new Blob([content], { type: mime }) }); } catch { toast('Yuklab olish bekor qilindi', 'warn'); }
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const toCSV = rows => '﻿' + rows.map(r => r.map(c => { const s = String(c ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\r\n');

export const empty = (em, title, text = '', extra = '') => `<div class="glass empty"><div class="em">${em}</div><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${extra}</div>`;
export const loader = () => `<div class="empty"><span class="spin" style="width:28px;height:28px"></span></div>`;

/* ---------------- Media embeds (Drive, YouTube, uploaded files) ---------------- */
export function parseMedia(url) {
  const u = String(url || '').trim(); if (!u) return null;
  let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { type: 'youtube', src: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0` };
  for (const re of [/\/file\/d\/([\w-]+)/, /\/presentation\/d\/([\w-]+)/, /\/document\/d\/([\w-]+)/, /\/spreadsheets\/d\/([\w-]+)/, /drive\.google\.com\/.*[?&]id=([\w-]+)/]) {
    m = u.match(re); if (m) return { type: 'drive', src: `https://drive.google.com/file/d/${m[1]}/preview` };
  }
  m = u.match(/^\/files\/[a-f0-9]{32}(?:\.(\w+))?$/);
  if (m) return { type: 'file', src: u, ext: (m[1] || 'pdf').toLowerCase() };
  if (/^https?:\/\//i.test(u)) return { type: 'link', src: u };
  return null;
}
export function embed(url) {
  const m = parseMedia(url); if (!m) return '';
  const mime = m.type === 'file' ? ({ mp4: 'video', webm: 'video', mp3: 'audio', png: 'image', jpg: 'image', webp: 'image' }[m.ext] || 'pdf') : '';
  if (LOCAL && (m.type === 'drive' || m.type === 'youtube')) return `<div class="empty"><div class="em">${m.type === 'youtube' ? '▶️' : '📄'}</div><h3>${m.type === 'youtube' ? 'YouTube video' : 'Google Drive fayli'}</h3><p>Demo rejimida tashqi pleyer o'rnatilmaydi — serverga joylangan versiyada shu yerning o'zida ochiladi.</p><a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Yangi oynada ochish ↗</a></div>`;
  if (m.type === 'link') return `<div class="empty"><div class="em">🔗</div><h3>Tashqi havola</h3><p>Bu material boshqa saytda joylashgan.</p><a class="btn primary" href="${esc(m.src)}" target="_blank" rel="noopener noreferrer">Yangi oynada ochish ↗</a></div>`;
  if (m.type === 'file') {
    if (mime === 'video' || mime === 'audio') return `<div class="embed"><video src="${esc(m.src)}" controls playsinline controlslist="nodownload"></video></div>`;
    if (mime === 'image') return `<div class="embed" style="background:transparent"><img src="${esc(m.src)}" alt=""></div>`;
    return `<div class="embed"><iframe src="${esc(m.src)}" title="Hujjat"></iframe></div>`;
  }
  return `<div class="embed"><iframe src="${esc(m.src)}" title="Material" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>${m.type === 'drive' ? '<div class="shield" aria-hidden="true"></div>' : ''}</div>`;
}

/* ---------------- Event delegation (no inline handlers → strict CSP) ---------------- */
const handlers = { click: {}, input: {}, change: {}, submit: {} };
export function on(type, map) { Object.assign(handlers[type], map); }
export const act = map => on('click', map);
const attr = { click: 'act', input: 'input', change: 'change', submit: 'submit' };
for (const type of Object.keys(handlers)) {
  document.addEventListener(type, e => {
    const el = e.target.closest(`[data-${attr[type]}]`); if (!el) return;
    const fn = handlers[type][el.dataset[attr[type]]]; if (!fn) return;
    if (type === 'submit' || (type === 'click' && el.tagName === 'A' && el.getAttribute('href') === '#')) e.preventDefault();
    fn(el, e);
  });
}
act({
  'close-modal': () => closeModal(),
  'print-creds': () => printCredentials(),
  'copy-creds': async () => {
    const txt = (app._lastCreds || []).map(c => `${c.name} (${c.cls || ''}) — login: ${c.login}, parol: ${c.password}`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('Nusxalandi', 'ok'); } catch { toast("Nusxalab bo'lmadi — qo'lda yozib oling", 'warn'); }
  },
  'toggle-pw': el => { const i = el.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) closeModal(); });
window.addEventListener('afterprint', () => document.body.classList.remove('printing'));

/* ---------------- Theme ---------------- */
export function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('infolab-theme', t); } catch { } }
export const toggleTheme = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
try { setTheme(localStorage.getItem('infolab-theme') || 'dark'); } catch { }

/* ---------------- Router ---------------- */
const routes = [];
let leaveFns = [];
export function route(pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ re, keys, handler, ...opts });
}
/** Registers cleanup for timers etc. of the current page. */
export const onLeave = fn => leaveFns.push(fn);
let memHash = '#/';
export const getHash = () => LOCAL ? memHash : location.hash;
/** Changes the current route. silent = only update the address, without re-rendering. */
export function setHash(h, silent) {
  if (LOCAL) { memHash = h; if (!silent) render(); return; }
  if (silent) history.replaceState(null, '', h); else location.hash = h;
}
export const go = hash => { if (getHash() === hash) render(); else setHash(hash); };
let renderSeq = 0, lastHash = getHash(), ignoreNext = false;
/** A page can block navigation (e.g. unsaved changes) by setting app.guard = async () => boolean. */
export async function render() {
  if (ignoreNext) { ignoreNext = false; return; }
  if (app.guard && getHash() !== lastHash) {
    const ok = await app.guard();
    if (!ok) { if (LOCAL) memHash = lastHash; else { ignoreNext = true; location.hash = lastHash; } return; }
  }
  app.guard = null; lastHash = getHash();
  leaveFns.forEach(f => { try { f(); } catch { } }); leaveFns = [];
  closeAllModals();
  const [path, qs] = (getHash().slice(1) || '/').split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  for (const r of routes) {
    const m = path.match(r.re); if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const seq = ++renderSeq;
    try { await r.handler(params, query, () => seq === renderSeq); }
    catch (e) { if (seq === renderSeq) { const p = $('#page'); if (p) p.innerHTML = empty('⚠️', 'Sahifani yuklab bo\'lmadi', e.message, `<button class="btn" data-act="reload">↻ Qayta urinish</button>`); } }
    return;
  }
  go(defaultRoute());
}
export const defaultRoute = () => !app.me ? '#/login' : app.me.role === 'student' ? '#/s/home' : '#/t/home';
act({ reload: () => render() });
if (LOCAL) document.addEventListener('click', e => { const a = e.target.closest('a[href^="#/"]'); if (!a || e.defaultPrevented) return; e.preventDefault(); go(a.getAttribute('href')); });
else window.addEventListener('hashchange', render);
