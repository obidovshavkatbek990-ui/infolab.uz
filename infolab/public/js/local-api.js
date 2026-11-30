// In-browser stand-in for the Node server, used only by the demo build (Claude artifact).
// It answers the same /api routes with the same shapes, keeping data in this browser.
const KEY = 'infolab-demo-v2';
const TZ = 5 * 3600e3;
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (s, m) => { throw new HttpError(s, m); };
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const now = () => Date.now();
const dayNo = ts => Math.floor((ts + TZ) / 864e5);
const avgOf = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

async function hash(p, salt) {
  const data = new TextEncoder().encode(salt + ':' + p);
  try { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), b => b.toString(16).padStart(2, '0')).join(''); }
  catch { let h = 2166136261; for (const b of data) { h ^= b; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
}
async function setPass(u, p) { u.salt = rid(); u.pass_hash = await hash(p, u.salt); }
const genPass = (n = 8) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), b => a[b % a.length]).join(''); };

/* ---------------- storage ---------------- */
let S = null, memory = null;
function load() {
  if (S) return S;
  try { const raw = localStorage.getItem(KEY); if (raw) S = JSON.parse(raw); } catch { }
  if (!S && memory) S = memory;
  return S;
}
function save() { memory = S; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }
const nextId = t => (S.seq[t] = (S.seq[t] || 0) + 1);

/* ---------------- validation ---------------- */
const v = {
  str(val, name, { min = 0, max = 500, optional = false, trim = true } = {}) {
    if (val == null) { if (optional) return ''; fail(400, `${name} kiritilmagan`); }
    const s = trim ? String(val).trim() : String(val);
    if (s.length < min) fail(400, min === 1 ? `${name} bo'sh bo'lmasligi kerak` : `${name} kamida ${min} belgidan iborat bo'lsin`);
    if (s.length > max) fail(400, `${name} juda uzun (maks. ${max} belgi)`);
    return s;
  },
  int(val, name, { min = -Infinity, max = Infinity, optional = false, fallback = null } = {}) {
    if ((val == null || val === '') && optional) return fallback;
    const n = Number(val); if (!Number.isInteger(n)) fail(400, `${name} butun son bo'lishi kerak`);
    if (n < min || n > max) fail(400, `${name} ${min}–${max} oralig'ida bo'lishi kerak`); return n;
  },
  bool: x => x === true || x === 1 || x === '1' || x === 'true',
  login(val) { const s = v.str(val, 'Login', { min: 3, max: 32 }); if (!/^[a-zA-Z0-9._-]+$/.test(s)) fail(400, "Login faqat lotin harflari, raqamlar va . _ - belgilaridan iborat bo'lsin"); return s; },
  password: (val, name = 'Parol') => v.str(val, name, { min: 6, max: 128, trim: false }),
  url(val, name) {
    const s = v.str(val ?? '', name, { max: 1000, optional: true }); if (!s) return '';
    let u; try { u = new URL(s); } catch { fail(400, `${name}: havola noto'g'ri`); }
    if (!['http:', 'https:'].includes(u.protocol)) fail(400, `${name}: faqat http/https havolalar qabul qilinadi`);
    return u.toString();
  }
};
const TYPES = ['Oddiy dars', "Amaliy mashg'ulot", 'Nazorat ishi', 'Summativ baholash'];

function cleanHtml(html) {
  const ok = new Set(['H1', 'H2', 'H3', 'H4', 'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'SUB', 'SUP', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'HR', 'A', 'SPAN']);
  const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
  const walk = node => [...node.children].forEach(el => {
    if (!ok.has(el.tagName)) { if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE'].includes(el.tagName)) el.remove(); else { walk(el); el.replaceWith(...el.childNodes); } return; }
    [...el.attributes].forEach(a => { const keep = (el.tagName === 'A' && a.name === 'href' && /^(https?:|mailto:)/i.test(a.value)) || (['TD', 'TH'].includes(el.tagName) && ['colspan', 'rowspan'].includes(a.name)); if (!keep) el.removeAttribute(a.name); });
    if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    walk(el);
  });
  const root = doc.body.firstChild; walk(root); return root.innerHTML.slice(0, 400000);
}
function cleanQuestions(list, label) {
  if (!Array.isArray(list)) return [];
  if (list.length > 100) fail(400, `${label}: savollar soni 100 tadan oshmasin`);
  return list.map((q, i) => {
    const text = String(q?.text ?? '').trim();
    const filled = (Array.isArray(q?.options) ? q.options.slice(0, 4) : []).map((o, j) => ({ o: String(o ?? '').trim(), j })).filter(x => x.o);
    const ans = filled.findIndex(x => x.j === Number(q?.answer));
    if (!text) fail(400, `${label}: ${i + 1}-savol matni bo'sh`);
    if (filled.length < 2) fail(400, `${label}: ${i + 1}-savolda kamida 2 ta variant bo'lsin`);
    if (ans < 0) fail(400, `${label}: ${i + 1}-savolda to'g'ri javob to'ldirilgan variantda belgilanmagan`);
    return { text, options: filled.map(x => x.o), answer: ans };
  });
}

/* ---------------- question import (same rules as the server) ---------------- */
function parseQuestionsText(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n'); const out = [];
  if (/\+{4,}/.test(text) && /={4,}/.test(text)) {
    text.split(/\+{4,}/).forEach(block => {
      const parts = block.split(/={4,}/).map(s => s.trim()).filter(Boolean); if (parts.length < 3) return;
      let opts = parts.slice(1).map(o => ({ t: o.replace(/^#\s*/, '').replace(/\s+/g, ' '), ok: o.startsWith('#') }));
      if (!opts.some(o => o.ok)) opts[0].ok = true;
      if (opts.length > 4) { const c = opts.find(o => o.ok); opts = [c, ...opts.filter(o => o !== c).slice(0, 3)]; }
      out.push({ text: parts[0].replace(/\s+/g, ' '), options: opts.map(o => o.t), answer: opts.findIndex(o => o.ok) });
    });
    if (out.length) return out;
  }
  const qRe = /^(?:(?:\d{1,3}|savol\s*\d*)\s*[.)\-:]|\?)\s*(.+)$/i;
  const oRe = /^([*+#✓])?\s*([A-Da-dАБВГабвг])\s*[).]\s*(.*?)\s*([*+✓]|\(to['‘’`ʻ]?g['‘’`ʻ]?ri\))?$/i;
  const pmRe = /^([+\-])\s+(.+)$/;
  const aRe = /^(?:to['‘’`ʻ]?g['‘’`ʻ]?ri\s+)?(?:javob|answer|ответ)\s*[:\-–—]\s*([A-Da-dАБВГабвг1-4])\b/i;
  const L2I = { a: 0, b: 1, c: 2, d: 3, 'а': 0, 'б': 1, 'в': 2, 'г': 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  let cur = null;
  const push = () => { if (cur && cur.text && cur.options.length >= 2 && cur.answer >= 0 && cur.answer < Math.min(4, cur.options.length)) out.push({ text: cur.text.trim(), options: cur.options.slice(0, 4), answer: cur.answer }); cur = null; };
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const inline = (line.match(/(?:^|\s)[*+]?[A-Da-d]\)\s/g) || []).length >= 2;
    for (const ln of inline ? line.split(/\s+(?=[*+]?[A-Da-d]\)\s)/) : [line]) {
      let m;
      if (cur && (m = ln.match(aRe))) { cur.answer = L2I[m[1].toLowerCase()]; continue; }
      if (cur && (m = ln.match(oRe))) { cur.options.push(m[3]); if (m[1] || m[4]) cur.answer = cur.options.length - 1; continue; }
      if (cur && (m = ln.match(pmRe))) { cur.options.push(m[2]); if (m[1] === '+') cur.answer = cur.options.length - 1; continue; }
      if ((m = ln.match(qRe))) { push(); cur = { text: m[1], options: [], answer: -1 }; continue; }
      if (cur && !cur.options.length) cur.text += ' ' + ln;
    }
  }
  push(); return out;
}
function generateQuestions(raw, title) {
  const text = String(raw).replace(/\s+/g, ' ').trim();
  const STOP = new Set(['bilan', 'uchun', 'hamda', 'lekin', 'biroq', 'chunki', "ya'ni", 'orqali', 'haqida', 'asosida', "bo'yicha", 'hisoblanadi', 'mumkin', 'kerak', 'lozim', "bo'lgan", 'qilish', 'etish', 'beradi', 'oladi', 'ularning', 'bunday', 'shunday', 'qanday', 'barcha', 'yordamida', 'sifatida', 'deyiladi', 'aytiladi', "bo'ladi", 'ishlatiladi', 'mavjud', 'boshqa', 'ushbu', 'quyidagi']);
  const wordRe = /[A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ0-9'‘’ʻʼ-]+/g;
  const clean = w => w.replace(/^['‘’ʻʼ-]+|['‘’ʻʼ-]+$/g, '');
  const good = w => w.length >= 5 && w.length <= 22 && !STOP.has(w.toLowerCase()) && !/^\d+$/.test(w);
  const words = (text.match(wordRe) || []).map(clean).filter(good);
  const freq = new Map(); words.forEach(w => freq.set(w.toLowerCase(), (freq.get(w.toLowerCase()) || 0) + 1));
  const pool = [...new Map(words.map(w => [w.toLowerCase(), w])).values()];
  const sentences = [...new Set(text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length >= 30 && s.length <= 240))];
  const FB = ['algoritm', 'axborot', 'dastur', 'protsessor', 'interfeys', 'operator', 'massiv', 'tarmoq', 'brauzer', 'xotira'];
  const makeQ = s => {
    const cands = (s.match(wordRe) || []).map(clean).filter(good); if (!cands.length) return null;
    cands.sort((a, b) => ((freq.get(b.toLowerCase()) || 0) * 3 + b.length) - ((freq.get(a.toLowerCase()) || 0) * 3 + a.length));
    const target = cands[0], lowT = target.toLowerCase(), lowS = s.toLowerCase();
    let dis = shuffle(pool.filter(w => w.toLowerCase() !== lowT && Math.abs(w.length - target.length) <= 4 && !lowS.includes(w.toLowerCase())));
    if (dis.length < 3) dis = dis.concat(shuffle(pool.filter(w => w.toLowerCase() !== lowT && !dis.includes(w) && !lowS.includes(w.toLowerCase()))));
    dis = dis.slice(0, 3);
    for (const f of FB) { if (dis.length >= 3) break; if (f !== lowT && !dis.some(d => d.toLowerCase() === f)) dis.push(f); }
    const options = shuffle([target, ...dis]);
    return { text: `Nuqtalar o'rniga mos so'zni qo'ying: «${s.replace(target, '_____')}»`, options, answer: options.indexOf(target) };
  };
  const want = Math.min(sentences.length, 15), picked = [];
  for (let i = 0; i < want; i++) picked.push(sentences[Math.floor(i * sentences.length / want)]);
  const qs = picked.map(makeQ).filter(Boolean);
  if (!qs.length) qs.push({ text: `«${title}» mavzusi qaysi fanga tegishli?`, options: ['Informatika va AT', 'Kimyo', 'Tarix', 'Biologiya'], answer: 0 });
  return { tests: qs.slice(0, 10), quiz: qs.slice(10, 15) };
}

/* ---------------- attempts & stats ---------------- */
const GRACE = 30e3;
function buildSnapshot(t) {
  let qs = t.tests.map((q, i) => ({ qid: i, text: q.text, options: [...q.options], answer: q.answer }));
  if (t.shuffle) qs = shuffle(qs);
  return qs.map(q => { const idx = q.options.map((_, i) => i); return { ...q, perm: t.shuffle ? shuffle(idx) : idx }; });
}
const publicQs = snap => snap.map((q, i) => ({ i, text: q.text, options: q.perm.map(o => q.options[o]) }));
function sanitizeAnswers(snap, answers) {
  const out = {}; if (!answers || typeof answers !== 'object') return out;
  for (const [k, val] of Object.entries(answers)) { const i = Number(k), c = Number(val); if (Number.isInteger(i) && i >= 0 && i < snap.length && Number.isInteger(c) && c >= 0 && c < snap[i].perm.length) out[i] = c; }
  return out;
}
function grade(a, answers, auto) {
  const clean = sanitizeAnswers(a.snapshot, answers); let correct = 0;
  a.snapshot.forEach((q, i) => { if (clean[i] !== undefined && q.perm[clean[i]] === q.answer) correct++; });
  Object.assign(a, { status: 'done', answers: clean, finished_at: a.deadline_at ? Math.min(now(), a.deadline_at) : now(), correct, total: a.snapshot.length, score: a.snapshot.length ? Math.round(correct / a.snapshot.length * 100) / 10 : 0, auto: auto ? 1 : 0 });
  return a;
}
function finalizeExpired() { let ch = false; S.attempts.forEach(a => { if (a.status === 'active' && a.deadline_at && a.deadline_at < now() - GRACE) { grade(a, a.answers, true); ch = true; } }); if (ch) save(); }
const review = (a, withAns) => a.snapshot.map((q, i) => { const chosen = a.answers[i] !== undefined ? q.perm[a.answers[i]] : null; return { text: q.text, options: q.options, chosen, correct: chosen === q.answer, answer: withAns ? q.answer : undefined }; });
const summary = a => a ? { id: a.id, correct: a.correct, total: a.total, score: a.score, startedAt: a.started_at, finishedAt: a.finished_at, duration: Math.round((a.finished_at - a.started_at) / 1000), auto: !!a.auto } : null;
const doneOf = (uid, tid) => S.attempts.filter(a => a.user_id === uid && a.topic_id === tid && a.status === 'done');
function latestResults(uid) {
  const map = new Map();
  S.attempts.filter(a => a.user_id === uid && a.status === 'done').forEach(a => { const c = map.get(a.topic_id); if (!c || a.id > c.id) map.set(a.topic_id, a); });
  return [...map.values()].map(a => ({ ...a, tries: doneOf(uid, a.topic_id).length }));
}
function levelFromXp(xp) { let level = 1; while (50 * (level + 1) * level <= xp) level++; const from = 50 * level * (level - 1), to = 50 * (level + 1) * level; return { level, from, to, pct: Math.round((xp - from) / (to - from) * 100) }; }
function xpOf(uid) {
  const mat = S.progress.filter(p => p.user_id === uid).length;
  const quiz = Object.entries(S.quizBest).filter(([k]) => k.startsWith(uid + ':')).reduce((s, [, x]) => s + x.best, 0);
  return mat * 5 + Math.round(latestResults(uid).reduce((s, t) => s + t.score * 10, 0)) + Math.floor(quiz / 50);
}
function streakOf(uid) {
  const days = new Set([...S.progress.filter(p => p.user_id === uid).map(p => dayNo(p.at)), ...S.attempts.filter(a => a.user_id === uid && a.status === 'done').map(a => dayNo(a.finished_at))]);
  let d = dayNo(now()); if (!days.has(d)) d--; let n = 0; while (days.has(d)) { n++; d--; } return n;
}
const BADGES = [
  { id: 'first', icon: '🚀', name: 'Birinchi qadam', desc: 'Birinchi testni topshirish' }, { id: 'perfect', icon: '💯', name: 'Mukammal', desc: 'Testdan 10 ball olish' },
  { id: 'scholar', icon: '🎓', name: 'Bilimdon', desc: '5 ta testni topshirish' }, { id: 'steady', icon: '🏅', name: "A'lochi", desc: '3 ta testdan 8+ ball olish' },
  { id: 'explorer', icon: '🧭', name: 'Izlanuvchan', desc: "10 ta materialni o'rganish" }, { id: 'gamer', icon: '🎮', name: 'Viktorina ustasi', desc: "Viktorinada 1000+ ball to'plash" },
  { id: 'streak', icon: '🔥', name: 'Olovli seriya', desc: '3 kun ketma-ket faollik' }
];
function studentSummary(uid) {
  const tests = latestResults(uid), materials = S.progress.filter(p => p.user_id === uid).length;
  const quizMax = Math.max(0, ...Object.entries(S.quizBest).filter(([k]) => k.startsWith(uid + ':')).map(([, x]) => x.best));
  const streak = streakOf(uid), xp = xpOf(uid);
  const e = new Set();
  if (tests.length) e.add('first'); if (tests.some(t => t.score >= 10)) e.add('perfect'); if (tests.length >= 5) e.add('scholar');
  if (tests.filter(t => t.score >= 8).length >= 3) e.add('steady'); if (materials >= 10) e.add('explorer'); if (quizMax >= 1000) e.add('gamer'); if (streak >= 3) e.add('streak');
  return { xp, ...levelFromXp(xp), streak, avg: avgOf(tests.map(t => t.score)), testsDone: tests.length, materials, badges: BADGES.map(b => ({ ...b, earned: e.has(b.id) })) };
}
function classBoard(cid) {
  return S.users.filter(u => u.role === 'student' && u.active && u.class_id === cid).map(s => { const t = latestResults(s.id); return { id: s.id, name: s.name, xp: xpOf(s.id), tests: t.length, avg: avgOf(t.map(x => x.score)) }; })
    .sort((a, b) => b.xp - a.xp || (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name));
}

/* ---------------- seed ---------------- */
const Q = (text, options, answer) => ({ text, options, answer });
const DEMO = [
  { grade: 10, num: 1, quarter: 1, title: 'Algoritm va uning xossalari', type: 'Oddiy dars', test_time: 10, video_url: 'https://www.youtube.com/watch?v=6hfOvs8pY1k', summary: 'Algoritm tushunchasi, xossalari, turlari va blok-sxemalar.',
    lecture_html: `<h2>Algoritm nima?</h2><p><b>Algoritm</b> — biror masalani yechish uchun bajariladigan aniq va tartiblangan amallar ketma-ketligi. Bu atama IX asrda yashagan buyuk vatandoshimiz <b>Muhammad al-Xorazmiy</b> nomidan kelib chiqqan.</p><h3>Algoritmning xossalari</h3><ul><li><b>Diskretlik</b> — algoritm alohida qadamlardan iborat.</li><li><b>Tushunarlilik</b> — har bir buyruq ijrochiga tushunarli.</li><li><b>Aniqlik</b> — har bir qadam bir ma'noli.</li><li><b>Natijaviylik</b> — chekli qadamdan so'ng natijaga olib keladi.</li><li><b>Ommaviylik</b> — bir turdagi barcha masalalar uchun yaroqli.</li></ul><h3>Blok-sxema</h3><p>Shart <b>romb</b>, boshlanish va tugash <b>oval</b>, amal esa <b>to'rtburchak</b> shaklida chiziladi.</p><h3>Algoritm turlari</h3><ul><li><b>Chiziqli</b> — buyruqlar ketma-ket bajariladi.</li><li><b>Tarmoqlanuvchi</b> — shartga qarab turli yo'nalishda davom etadi.</li><li><b>Takrorlanuvchi (siklik)</b> — ayrim amallar bir necha marta takrorlanadi.</li></ul>`,
    tests: [Q("«Algoritm» atamasi qaysi olim nomi bilan bog'liq?", ['Abu Rayhon Beruniy', 'Muhammad al-Xorazmiy', 'Ibn Sino', "Mirzo Ulug'bek"], 1), Q("Algoritmning alohida qadamlardan iborat bo'lish xossasi?", ['Ommaviylik', 'Natijaviylik', 'Diskretlik', 'Aniqlik'], 2), Q("Shartga qarab turli yo'nalishda bajariladigan algoritm?", ['Tarmoqlanuvchi', 'Chiziqli', 'Takrorlanuvchi', 'Ommaviy'], 0), Q("Chekli qadamdan so'ng natija berish qaysi xossa?", ['Diskretlik', 'Tushunarlilik', 'Ommaviylik', 'Natijaviylik'], 3), Q('Blok-sxemada shart qaysi shakl bilan tasvirlanadi?', ["To'rtburchak", 'Romb', 'Oval', 'Parallelogramm'], 1), Q('Ayrim amallar takrorlanadigan algoritm qanday ataladi?', ['Chiziqli', 'Tarmoqlanuvchi', 'Takrorlanuvchi (siklik)', 'Diskret'], 2)],
    quiz: [Q('1 bayt necha bitga teng?', ['4', '8', '16', '2'], 1), Q('Blok-sxemada boshlanish va tugash qaysi shaklda?', ['Oval', 'Romb', 'Kvadrat', 'Uchburchak'], 0), Q('CPU nima?', ['Monitor', 'Markaziy protsessor', 'Tezkor xotira', 'Klaviatura'], 1)] },
  { grade: 10, num: 2, quarter: 1, title: 'Python: for va while sikllari', type: "Amaliy mashg'ulot", test_time: 15, summary: 'range() funksiyasi, for va while sikllari, break va continue.',
    lecture_html: `<h2>Sikl operatorlari</h2><p><b>Sikl</b> — amallarni bir necha marta takrorlash imkonini beruvchi konstruksiya. Python tilida ikki xil sikl bor: <code>for</code> va <code>while</code>.</p><h3>for sikli</h3><pre><code>for i in range(5):\n    print(i)      # 0 1 2 3 4</code></pre><p><code>range(start, stop, step)</code> — <i>start</i> dan <i>stop</i> gacha (stop kirmaydi) <i>step</i> qadam bilan sonlar hosil qiladi.</p><h3>while sikli</h3><pre><code>n = 1\nwhile n &lt;= 3:\n    print(n)\n    n += 1</code></pre><h3>break va continue</h3><ul><li><code>break</code> — siklni to'liq to'xtatadi.</li><li><code>continue</code> — joriy qadamni o'tkazib, keyingisiga o'tadi.</li></ul>`,
    tests: [Q("Python'dagi sikl operatorlari qaysilar?", ['if va else', 'for va while', 'def va return', 'try va except'], 1), Q('range(5) qaysi sonlarni hosil qiladi?', ['1, 2, 3, 4, 5', '0, 1, 2, 3, 4, 5', '0, 1, 2, 3, 4', '1, 2, 3, 4'], 2), Q("Siklni to'liq to'xtatuvchi operator?", ['break', 'continue', 'pass', 'return'], 0), Q('continue operatori nima qiladi?', ["Dasturni to'xtatadi", 'Siklni tugatadi', 'Hech narsa qilmaydi', "Joriy qadamni o'tkazib, keyingisiga o'tadi"], 3), Q('for i in range(2, 10, 3) da i qiymatlari?', ['2, 4, 6, 8', '2, 5, 8', '3, 6, 9', '2, 5, 8, 11'], 1), Q("while sikli qachon to'xtaydi?", ["Shart False bo'lganda", "Shart True bo'lganda", '10 marta takrorlangach', 'Hech qachon'], 0), Q('Qaysi biri cheksiz sikl?', ['for i in range(10):', "for c in 'abc':", 'while True:', 'while False:'], 2), Q('sum(range(1, 5)) natijasi?', ['15', '5', '4', '10'], 3)],
    quiz: [Q("print(len('Python')) natijasi?", ['5', '6', '7', 'Xato'], 1), Q('Bit nechta qiymat qabul qiladi?', ['2', '8', '10', '16'], 0), Q("Python'da izoh qaysi belgi bilan yoziladi?", ['//', '#', '--', '/*'], 1)] },
  { grade: 10, num: 3, quarter: 2, title: "Ma'lumotlar bazasi asoslari", type: 'Oddiy dars', test_time: 0, summary: 'Jadval, yozuv, maydon, kalit tushunchalari.',
    lecture_html: `<h2>Ma'lumotlar bazasi</h2><p><b>Ma'lumotlar bazasi (MB)</b> — tartiblangan holda saqlanadigan o'zaro bog'liq ma'lumotlar majmui. Relyatsion MB ma'lumotlarni <b>jadvallar</b> ko'rinishida saqlaydi: satrlar — <b>yozuvlar</b>, ustunlar — <b>maydonlar</b>.</p><p>Har bir yozuvni yagona aniqlovchi maydon <b>birlamchi kalit</b> deyiladi. Ma'lumotlarni so'rash uchun <b>SQL</b> tili ishlatiladi.</p>`,
    tests: [Q("Relyatsion MB ma'lumotlarni qanday saqlaydi?", ['Jadvallarda', 'Rasmlarda', "Daraxt ko'rinishida", 'Audio fayllarda'], 0), Q('Jadvaldagi ustun nima deb ataladi?', ['Yozuv', 'Maydon', 'Kalit', 'Hisobot'], 1), Q('Yozuvni yagona aniqlovchi maydon?', ['Indeks', 'Formula', 'Birlamchi kalit', 'Filtr'], 2), Q("Ma'lumotlarni so'rash tili?", ['HTML', 'CSS', 'Python', 'SQL'], 3)], quiz: [] },
  { grade: 11, num: 1, quarter: 1, title: 'Kompyuter tarmoqlari va Internet', type: 'Oddiy dars', test_time: 0, summary: 'LAN, WAN, IP-manzil, protokollar.',
    lecture_html: `<h2>Kompyuter tarmog'i</h2><p><b>Kompyuter tarmog'i</b> — ma'lumot almashish uchun o'zaro bog'langan qurilmalar majmui.</p><ul><li><b>LAN</b> — lokal tarmoq.</li><li><b>MAN</b> — shahar tarmog'i.</li><li><b>WAN</b> — global tarmoq (Internet).</li></ul><p>Qurilma tarmoqda <b>IP-manzil</b> orqali aniqlanadi; veb-sahifalar <b>HTTP/HTTPS</b> orqali uzatiladi.</p>`,
    tests: [Q('LAN qanday tarmoq?', ['Global', 'Lokal', "Shahar tarmog'i", "Sun'iy yo'ldosh"], 1), Q('IP-manzil vazifasi?', ['Qurilmani tarmoqda aniqlash', 'Faylni siqish', 'Virusdan himoya', 'Ekranni sozlash'], 0), Q('Veb-sahifalar qaysi protokol orqali uzatiladi?', ['FTP', 'SMTP', 'HTTP/HTTPS', 'POP3'], 2)],
    quiz: [Q('Wi-Fi qanday aloqa?', ['Simli', 'Simsiz', 'Optik', 'Telefon liniyasi'], 1)] }
];
function makeTopic(d) {
  const t = { id: nextId('topic'), grade: d.grade, num: d.num, quarter: d.quarter, title: d.title, type: d.type, summary: d.summary || '', lecture_url: d.lecture_url || '', slides_url: d.slides_url || '', video_url: d.video_url || '', lecture_html: d.lecture_html || '', test_time: d.test_time || 0, shuffle: 1, show_answers: 1, published: 1, due_at: d.due_at ?? null, created_at: now(), updated_at: now(), tests: d.tests || [], quiz: d.quiz || [] };
  S.topics.push(t); return t;
}
async function seed() {
  S = { seq: {}, school: '12-maktab (demo)', classes: [], users: [], topics: [], attempts: [], retakes: [], progress: [], quizBest: {}, news: [], session: null };
  const c10 = { id: nextId('class'), grade: 10, letter: 'A' }, c11 = { id: nextId('class'), grade: 11, letter: 'B' }; S.classes.push(c10, c11);
  const mk = async (role, name, login, pass, class_id = null) => { const u = { id: nextId('user'), role, name, login, class_id, active: 1, news_seen_at: 0, created_at: now() }; await setPass(u, pass); S.users.push(u); return u; };
  const admin = await mk('admin', 'Karimova Dilnoza', 'ustoz', 'ustoz123');
  await mk('student', "Sinov O'quvchi", 'demo10a', 'demo123', c10.id);
  const others = [];
  for (const n of ['Karimov Sardor', 'Rahimova Nilufar', 'Toshmatov Jasur', 'Yusupova Madina', 'Aliyev Bekzod']) others.push(await mk('student', n, n.split(' ')[1].toLowerCase() + '10a', genPass(), c10.id));
  await mk('student', 'Ergasheva Sevara', 'sevara11b', genPass(), c11.id);
  DEMO.forEach(d => makeTopic(d));
  S.topics[2].due_at = now() + 4 * 864e5;
  // Sample results so the gradebook, charts and rating are not empty
  const rnd = (n) => Math.floor(Math.random() * n);
  others.forEach((u, k) => [S.topics[0], S.topics[1]].forEach((t, j) => {
    if (k === 4 && j === 1) return;
    const snap = buildSnapshot(t), skill = [0.9, 0.75, 0.55, 0.95, 0.4][k];
    const answers = {}; snap.forEach((q, i) => { answers[i] = Math.random() < skill ? q.perm.indexOf(q.answer) : rnd(q.perm.length); });
    const started = now() - (6 - k - j) * 864e5 - rnd(3600e3);
    const a = { id: nextId('attempt'), user_id: u.id, topic_id: t.id, status: 'active', snapshot: snap, answers: {}, started_at: started, deadline_at: null };
    grade(a, answers, false); a.finished_at = started + (240 + rnd(400)) * 1000; S.attempts.push(a);
    S.progress.push({ user_id: u.id, topic_id: t.id, item: 'lecture', at: started - 600e3 });
  }));
  S.news.push({ id: nextId('news'), author_id: admin.id, target: 'all', text: "Portalga xush kelibsiz! 🎉 Har bir darsni bosqichma-bosqich o'ting: ma'ruza → taqdimot → video → viktorina → test.", pinned: 1, created_at: now() - 864e5 });
  S.news.push({ id: nextId('news'), author_id: admin.id, target: 'g:10', text: "10-sinflar: «Ma'lumotlar bazasi» testini muddatigacha topshiring!", pinned: 0, created_at: now() - 3600e3 });
  save();
}

/* ---------------- helpers ---------------- */
const me = () => { const u = S.session && S.users.find(x => x.id === S.session && x.active); if (!u) fail(401, 'Avval tizimga kiring'); return u; };
const need = (...roles) => { const u = me(); if (!roles.includes(u.role)) fail(403, "Bu amal uchun ruxsat yo'q"); return u; };
const clsById = id => S.classes.find(c => c.id === id) || null;
const topicById = id => { const t = S.topics.find(x => x.id === Number(id)); if (!t) fail(404, 'Mavzu topilmadi'); return t; };
const classAvg = cid => avgOf(S.attempts.filter(a => a.status === 'done' && S.users.find(u => u.id === a.user_id)?.class_id === cid).map(a => a.score));
const newsFor = c => S.news.filter(n => n.target === 'all' || (c && (n.target === 'g:' + c.grade || n.target === 'c:' + c.id))).sort((a, b) => b.pinned - a.pinned || b.created_at - a.created_at);
const userView = u => { const c = clsById(u.class_id); return { id: u.id, role: u.role, name: u.name, login: u.login, class: c ? { id: c.id, grade: c.grade, letter: c.letter } : null }; };
const CYR = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'x', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya', 'ў': 'o', 'қ': 'q', 'ғ': 'g', 'ҳ': 'h' };
const translit = s => String(s).toLowerCase().split('').map(c => CYR[c] ?? c).join('').replace(/[^a-z0-9]/g, '');
const loginTaken = (l, except) => S.users.some(u => u.login.toLowerCase() === String(l).toLowerCase() && u.id !== except);
function makeLogin(name, c) { const p = String(name).trim().split(/\s+/); const base = (translit(p[1] || p[0]) || 'oquvchi').slice(0, 14), suf = c.grade + translit(c.letter); let l = base + suf, i = 2; while (loginTaken(l)) l = base + suf + i++; return l; }
function testState(uid, t) {
  const total = t.tests.length;
  const last = doneOf(uid, t.id).sort((a, b) => b.id - a.id)[0];
  const active = S.attempts.find(a => a.user_id === uid && a.topic_id === t.id && a.status === 'active');
  const retake = S.retakes.includes(uid + ':' + t.id), overdue = !!(t.due_at && now() > t.due_at);
  let state = 'none'; if (total) state = active ? 'active' : retake ? 'open' : last ? 'done' : overdue ? 'closed' : 'open';
  return { total, state, retake, result: summary(last), dueAt: t.due_at, timeLimit: t.test_time };
}
const visible = (u, id) => { const c = clsById(u.class_id); const t = c && S.topics.find(x => x.id === Number(id) && x.grade === c.grade && x.published); if (!t) fail(404, 'Mavzu topilmadi'); return t; };
const quizSessions = new Map();

/* ---------------- routes ---------------- */
const R = [];
const on = (method, path, fn) => R.push({ method, re: new RegExp('^' + path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

on('GET', '/api/health', () => ({ ok: true }));
on('GET', '/api/setup-status', () => ({ needsSetup: false, tokenRequired: false, school: S.school }));
on('GET', '/api/me', () => { const u = S.session && S.users.find(x => x.id === S.session && x.active); return u ? { user: userView(u), csrf: 'local', school: S.school } : { user: null, school: S.school }; });
on('POST', '/api/login', async (_p, _q, b) => {
  const login = v.str(b.login, 'Login', { min: 1, max: 64 }), pw = v.str(b.password, 'Parol', { min: 1, max: 128, trim: false });
  const u = S.users.find(x => x.login.toLowerCase() === login.toLowerCase());
  if (!u || (await hash(pw, u.salt)) !== u.pass_hash) fail(401, "Login yoki parol noto'g'ri");
  if (!u.active) fail(403, "Hisobingiz bloklangan. O'qituvchingizga murojaat qiling.");
  S.session = u.id; save(); return { ok: true, csrf: 'local' };
});
on('POST', '/api/logout', () => { S.session = null; save(); return { ok: true }; });
on('POST', '/api/me/password', async (_p, _q, b) => {
  const u = me(); const cur = v.str(b.current, 'Joriy parol', { min: 1, max: 128, trim: false }), nx = v.password(b.next, 'Yangi parol');
  if ((await hash(cur, u.salt)) !== u.pass_hash) fail(400, "Joriy parol noto'g'ri");
  if (cur === nx) fail(400, 'Yangi parol eskisidan farq qilishi kerak');
  await setPass(u, nx); save(); return { ok: true, csrf: 'local' };
});

/* student */
on('GET', '/api/s/overview', () => {
  const u = need('student'); finalizeExpired(); const c = clsById(u.class_id); const sum = studentSummary(u.id);
  const topics = c ? S.topics.filter(t => t.grade === c.grade && t.published).sort((a, b) => a.quarter - b.quarter || a.num - b.num) : [];
  const done = new Set(latestResults(u.id).map(x => x.topic_id)), seen = new Set(S.progress.filter(p => p.user_id === u.id).map(p => p.topic_id));
  const next = topics.find(t => !seen.has(t.id) || (t.tests.length && !done.has(t.id)));
  const recent = S.attempts.filter(a => a.user_id === u.id && a.status === 'done').sort((a, b) => b.finished_at - a.finished_at).slice(0, 5).map(a => { const t = S.topics.find(x => x.id === a.topic_id) || {}; return { score: a.score, correct: a.correct, total: a.total, finished_at: a.finished_at, title: t.title, num: t.num }; });
  const news = newsFor(c), board = c ? classBoard(c.id) : [];
  return {
    cls: c, summary: sum, next: next ? { id: next.id, num: next.num, title: next.title } : null,
    deadlines: topics.filter(t => t.due_at && t.due_at > now() && t.tests.length && !done.has(t.id)).sort((a, b) => a.due_at - b.due_at).slice(0, 4).map(t => ({ id: t.id, num: t.num, title: t.title, due_at: t.due_at })),
    recent, news: news.slice(0, 4), unread: news.filter(n => n.created_at > u.news_seen_at).length,
    rank: board.findIndex(b => b.id === u.id) + 1, classSize: board.length,
    course: { topics: topics.length, seen: topics.filter(t => seen.has(t.id)).length, tests: topics.filter(t => t.tests.length).length, testsDone: topics.filter(t => done.has(t.id)).length }
  };
});
on('GET', '/api/s/topics', () => {
  const u = need('student'); finalizeExpired(); const c = clsById(u.class_id); if (!c) return { cls: null, topics: [] };
  const done = new Map(latestResults(u.id).map(x => [x.topic_id, x]));
  return { cls: c, topics: S.topics.filter(t => t.grade === c.grade && t.published).sort((a, b) => a.quarter - b.quarter || a.num - b.num).map(t => ({
    id: t.id, num: t.num, quarter: t.quarter, title: t.title, type: t.type, summary: t.summary, due_at: t.due_at, test_time: t.test_time,
    has_lecture: !!(t.lecture_url || t.lecture_html), has_slides: !!t.slides_url, has_video: !!t.video_url, tests: t.tests.length, quiz: t.quiz.length,
    seen: S.progress.filter(p => p.user_id === u.id && p.topic_id === t.id).map(p => p.item), score: done.get(t.id)?.score ?? null })) };
});
on('GET', '/api/s/topics/:id', p => {
  const u = need('student'); finalizeExpired(); const t = visible(u, p.id);
  return { id: t.id, num: t.num, quarter: t.quarter, grade: t.grade, title: t.title, type: t.type, summary: t.summary, lectureUrl: t.lecture_url, slidesUrl: t.slides_url, videoUrl: t.video_url, lectureHtml: t.lecture_html,
    quizCount: t.quiz.length, quizBest: S.quizBest[u.id + ':' + t.id]?.best || 0, seen: S.progress.filter(x => x.user_id === u.id && x.topic_id === t.id).map(x => x.item), test: testState(u.id, t) };
});
on('POST', '/api/s/topics/:id/progress', (p, _q, b) => {
  const u = need('student'), t = visible(u, p.id); const item = b.item;
  if (!['lecture', 'slides', 'video'].includes(item)) fail(400, 'Material noto\'g\'ri');
  if (!{ lecture: t.lecture_url || t.lecture_html, slides: t.slides_url, video: t.video_url }[item]) fail(400, 'Bu material mavjud emas');
  if (S.progress.some(x => x.user_id === u.id && x.topic_id === t.id && x.item === item)) return { ok: true, gained: 0 };
  S.progress.push({ user_id: u.id, topic_id: t.id, item, at: now() }); save(); return { ok: true, gained: 5 };
});
const activePayload = a => ({ attemptId: a.id, deadlineAt: a.deadline_at, serverNow: now(), questions: publicQs(a.snapshot), answers: clone(a.answers) });
on('POST', '/api/s/topics/:id/attempt', p => {
  const u = need('student'); finalizeExpired(); const t = visible(u, p.id);
  const active = S.attempts.find(a => a.user_id === u.id && a.topic_id === t.id && a.status === 'active'); if (active) return activePayload(active);
  const st = testState(u.id, t);
  if (!st.total) fail(400, "Bu mavzuda test yo'q");
  if (st.state === 'done') fail(409, "Siz bu testni topshirgansiz. Qayta topshirish uchun o'qituvchi ruxsati kerak.");
  if (st.state === 'closed') fail(409, 'Test topshirish muddati tugagan');
  const a = { id: nextId('attempt'), user_id: u.id, topic_id: t.id, status: 'active', snapshot: buildSnapshot(t), answers: {}, started_at: now(), deadline_at: t.test_time ? now() + t.test_time * 60e3 : null };
  S.attempts.push(a); S.retakes = S.retakes.filter(k => k !== u.id + ':' + t.id); save(); return activePayload(a);
});
const ownAttempt = (u, id) => { const a = S.attempts.find(x => x.id === Number(id) && x.user_id === u.id); if (!a) fail(404, 'Urinish topilmadi'); return a; };
on('PUT', '/api/s/attempts/:id', (p, _q, b) => {
  const u = need('student'), a = ownAttempt(u, p.id);
  if (a.status !== 'active') fail(409, 'Test allaqachon yakunlangan');
  if (a.deadline_at && now() > a.deadline_at + GRACE) { grade(a, a.answers, true); save(); fail(409, 'Vaqt tugagan — test yakunlandi'); }
  a.answers = sanitizeAnswers(a.snapshot, b.answers); save(); return { ok: true, saved: Object.keys(a.answers).length };
});
on('POST', '/api/s/attempts/:id/submit', (p, _q, b) => {
  const u = need('student'), a = ownAttempt(u, p.id);
  if (a.status !== 'active') fail(409, 'Test allaqachon yakunlangan');
  const late = a.deadline_at && now() > a.deadline_at + GRACE;
  grade(a, late ? a.answers : b.answers, late || v.bool(b.auto)); save();
  const t = topicById(a.topic_id); return { result: summary(a), review: review(a, !!t.show_answers), showAnswers: !!t.show_answers };
});
on('GET', '/api/s/topics/:id/result', p => {
  const u = need('student'), t = visible(u, p.id); const a = doneOf(u.id, t.id).sort((x, y) => y.id - x.id)[0];
  if (!a) fail(404, "Natija yo'q"); return { result: summary(a), review: review(a, !!t.show_answers), showAnswers: !!t.show_answers };
});
on('POST', '/api/s/topics/:id/quiz', p => {
  const u = need('student'), t = visible(u, p.id);
  const qs = shuffle(t.quiz).map(q => { const perm = shuffle(q.options.map((_, i) => i)); return { text: q.text, options: perm.map(i => q.options[i]), answer: perm.indexOf(q.answer) }; });
  if (!qs.length) fail(400, "Bu mavzuda viktorina yo'q");
  const sid = rid(); quizSessions.clear(); quizSessions.set(sid, { uid: u.id, tid: t.id, qs, idx: 0, score: 0, correct: 0, streak: 0, shownAt: now() });
  return { sid, seconds: 20, questions: qs.map(q => ({ text: q.text, options: q.options })) };
});
on('POST', '/api/s/quiz/:sid/answer', (p, _q, b) => {
  const u = need('student'), s = quizSessions.get(p.sid); if (!s || s.uid !== u.id) fail(404, "O'yin sessiyasi topilmadi — qaytadan boshlang");
  const idx = v.int(b.index, 'Savol', { min: 0, max: s.qs.length - 1 }); if (idx !== s.idx) fail(409, 'Savol tartibi buzildi');
  const choice = v.int(b.choice, 'Javob', { min: -1, max: 3 }), q = s.qs[idx], el = (now() - s.shownAt) / 1000, ok = choice === q.answer && el <= 22;
  let gained = 0; if (ok) { s.streak++; s.correct++; gained = 100 + Math.max(0, Math.round(20 - el)) * 10 + (s.streak - 1) * 25; s.score += gained; } else s.streak = 0;
  s.idx++; s.shownAt = now() + 1300;
  const out = { ok, answer: q.answer, gained, score: s.score, streak: s.streak, done: s.idx >= s.qs.length };
  if (out.done) {
    quizSessions.delete(p.sid); const k = u.id + ':' + s.tid, prev = S.quizBest[k]?.best || 0;
    S.quizBest[k] = { best: Math.max(prev, s.score), plays: (S.quizBest[k]?.plays || 0) + 1 }; save();
    Object.assign(out, { correct: s.correct, total: s.qs.length, best: Math.max(prev, s.score), record: s.score > prev && prev > 0 });
  }
  return out;
});
on('GET', '/api/s/results', () => { const u = need('student'); finalizeExpired(); return S.attempts.filter(a => a.user_id === u.id && a.status === 'done').sort((a, b) => a.finished_at - b.finished_at).map(a => { const t = S.topics.find(x => x.id === a.topic_id) || { title: "O'chirilgan mavzu", num: 0, quarter: 0 }; return { topic_id: a.topic_id, score: a.score, correct: a.correct, total: a.total, started_at: a.started_at, finished_at: a.finished_at, auto: a.auto, title: t.title, num: t.num, quarter: t.quarter }; }); });
on('GET', '/api/s/leaderboard', () => { const u = need('student'), c = clsById(u.class_id); return { cls: c, me: u.id, rows: c ? classBoard(c.id).map(x => ({ ...x, ...levelFromXp(x.xp) })) : [] }; });
on('GET', '/api/s/news', () => { const u = need('student'); const list = newsFor(clsById(u.class_id)).map(n => ({ ...n, unread: n.created_at > u.news_seen_at })); u.news_seen_at = now(); save(); return list; });
on('GET', '/api/s/profile', () => { const u = need('student'); return { summary: studentSummary(u.id), cls: clsById(u.class_id) }; });

/* teacher */
const T = () => need('admin', 'teacher');
on('GET', '/api/t/overview', () => {
  T(); finalizeExpired(); const week = now() - 7 * 864e5, done = S.attempts.filter(a => a.status === 'done');
  const userOf = a => S.users.find(u => u.id === a.user_id);
  const hardest = S.topics.map(t => { const r = done.filter(a => a.topic_id === t.id); return { id: t.id, grade: t.grade, num: t.num, title: t.title, avg: avgOf(r.map(a => a.score)), n: r.length }; }).filter(x => x.n).sort((a, b) => a.avg - b.avg).slice(0, 5);
  const today = dayNo(now());
  return {
    counts: { students: S.users.filter(u => u.role === 'student').length, activeStudents: new Set(S.attempts.filter(a => a.started_at > week).map(a => a.user_id)).size, classes: S.classes.length, topics: S.topics.length, attempts: done.length, attemptsWeek: done.filter(a => a.finished_at > week).length, avg: avgOf(done.map(a => a.score)) },
    classes: [...S.classes].sort((a, b) => a.grade - b.grade || a.letter.localeCompare(b.letter)).map(c => ({ ...c, students: S.users.filter(u => u.class_id === c.id && u.role === 'student').length, avg: classAvg(c.id) })),
    recent: done.sort((a, b) => b.finished_at - a.finished_at).slice(0, 8).map(a => { const u = userOf(a) || {}, c = clsById(u.class_id) || {}, t = S.topics.find(x => x.id === a.topic_id) || {}; return { id: a.id, score: a.score, finished_at: a.finished_at, name: u.name, grade: c.grade, letter: c.letter, title: t.title, num: t.num }; }),
    hardest,
    issues: S.topics.map(t => ({ id: t.id, grade: t.grade, num: t.num, title: t.title, tests: t.tests.length, empty: !t.lecture_url && !t.lecture_html && !t.slides_url && !t.video_url ? 1 : 0, published: t.published })).filter(x => !x.tests || x.empty || !x.published).slice(0, 8),
    days: Array.from({ length: 14 }, (_, i) => ({ day: today - 13 + i, n: done.filter(a => dayNo(a.finished_at) === today - 13 + i).length }))
  };
});
on('GET', '/api/t/classes', () => { T(); return [...S.classes].sort((a, b) => a.grade - b.grade || a.letter.localeCompare(b.letter)).map(c => ({ ...c, students: S.users.filter(u => u.class_id === c.id && u.role === 'student').length, avg: classAvg(c.id), topics: S.topics.filter(t => t.grade === c.grade && t.published).length })); });
on('POST', '/api/t/classes', (_p, _q, b) => {
  T(); const grade = v.int(b.grade, 'Sinf', { min: 5, max: 11 }), letter = v.str(b.letter, 'Sinf harfi', { min: 1, max: 3 }).toUpperCase();
  if (!/^[A-ZА-ЯЎҚҒҲ]{1,3}$/.test(letter)) fail(400, "Sinf harfi faqat harflardan iborat bo'lsin");
  if (S.classes.some(c => c.grade === grade && c.letter === letter)) fail(409, `${grade}-${letter} sinfi allaqachon mavjud`);
  const c = { id: nextId('class'), grade, letter }; S.classes.push(c); save(); return { id: c.id };
});
on('DELETE', '/api/t/classes/:id', p => { T(); const id = Number(p.id); if (S.users.some(u => u.class_id === id && u.role === 'student')) fail(409, "Sinfda o'quvchilar bor. Avval ularni boshqa sinfga o'tkazing yoki o'chiring."); S.classes = S.classes.filter(c => c.id !== id); save(); return { ok: true }; });
const getClass = id => { const c = clsById(Number(id)); if (!c) fail(404, 'Sinf topilmadi'); return c; };
const getStudent = id => { const s = S.users.find(u => u.id === Number(id) && u.role === 'student'); if (!s) fail(404, "O'quvchi topilmadi"); return s; };
const lastSeen = uid => Math.max(0, ...S.progress.filter(p => p.user_id === uid).map(p => p.at), ...S.attempts.filter(a => a.user_id === uid).map(a => a.started_at)) || null;
on('GET', '/api/t/students', (_p, q) => {
  T(); const cid = q.class_id ? Number(q.class_id) : null;
  return S.users.filter(u => u.role === 'student' && (!cid || u.class_id === cid)).map(u => { const c = clsById(u.class_id) || {}, r = latestResults(u.id); return { id: u.id, name: u.name, login: u.login, active: u.active, class_id: u.class_id, grade: c.grade, letter: c.letter, created_at: u.created_at, avg: avgOf(r.map(x => x.score)), tests: r.length, last_seen: lastSeen(u.id) }; })
    .sort((a, b) => (a.grade || 0) - (b.grade || 0) || String(a.letter).localeCompare(String(b.letter)) || a.name.localeCompare(b.name));
});
on('POST', '/api/t/students', async (_p, _q, b) => {
  T(); const name = v.str(b.name, 'F.I.Sh', { min: 3, max: 80 }), c = getClass(b.classId);
  const login = b.login ? v.login(b.login) : makeLogin(name, c); if (loginTaken(login)) fail(409, `«${login}» logini band`);
  const password = b.password ? v.password(b.password) : genPass();
  const u = { id: nextId('user'), role: 'student', name, login, class_id: c.id, active: 1, news_seen_at: 0, created_at: now() }; await setPass(u, password); S.users.push(u); save();
  return { id: u.id, name, login, password, cls: `${c.grade}-${c.letter}` };
});
on('POST', '/api/t/students/bulk', async (_p, _q, b) => {
  T(); const c = getClass(b.classId);
  const names = (Array.isArray(b.names) ? b.names : []).map(n => String(n || '').replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  if (!names.length) fail(400, "Ro'yxat bo'sh"); if (names.length > 60) fail(400, "Bir martada 60 tadan ko'p o'quvchi qo'shib bo'lmaydi");
  names.forEach((n, i) => { if (n.length < 3 || n.length > 80) fail(400, `${i + 1}-qator («${n.slice(0, 40)}»): F.I.Sh 3–80 belgidan iborat bo'lsin`); });
  const out = [];
  for (const name of names) { const password = genPass(), u = { id: nextId('user'), role: 'student', name, login: makeLogin(name, c), class_id: c.id, active: 1, news_seen_at: 0, created_at: now() }; await setPass(u, password); S.users.push(u); out.push({ name, login: u.login, password, cls: `${c.grade}-${c.letter}` }); }
  save(); return out;
});
on('PATCH', '/api/t/students/:id', (p, _q, b) => {
  T(); const s = getStudent(p.id);
  const name = b.name !== undefined ? v.str(b.name, 'F.I.Sh', { min: 3, max: 80 }) : s.name, login = b.login !== undefined ? v.login(b.login) : s.login;
  if (loginTaken(login, s.id)) fail(409, `«${login}» logini band`);
  Object.assign(s, { name, login, class_id: b.classId !== undefined ? getClass(b.classId).id : s.class_id, active: b.active !== undefined ? (v.bool(b.active) ? 1 : 0) : s.active });
  save(); return { ok: true };
});
on('POST', '/api/t/students/:id/reset-password', async p => { T(); const s = getStudent(p.id), password = genPass(); await setPass(s, password); if (S.session === s.id) S.session = null; save(); return { name: s.name, login: s.login, password }; });
on('DELETE', '/api/t/students/:id', p => { T(); const s = getStudent(p.id); S.users = S.users.filter(u => u.id !== s.id); S.attempts = S.attempts.filter(a => a.user_id !== s.id); S.progress = S.progress.filter(x => x.user_id !== s.id); save(); return { ok: true }; });
on('GET', '/api/t/students/:id', p => {
  T(); const s = getStudent(p.id);
  return { id: s.id, name: s.name, login: s.login, active: !!s.active, cls: clsById(s.class_id), summary: studentSummary(s.id),
    results: S.attempts.filter(a => a.user_id === s.id && a.status === 'done').sort((a, b) => b.finished_at - a.finished_at).map(a => { const t = S.topics.find(x => x.id === a.topic_id) || {}; return { id: a.id, score: a.score, correct: a.correct, total: a.total, finished_at: a.finished_at, started_at: a.started_at, auto: a.auto, title: t.title, num: t.num }; }) };
});
on('GET', '/api/t/topics', (_p, q) => {
  T(); const g = q.grade ? Number(q.grade) : null;
  return S.topics.filter(t => !g || t.grade === g).sort((a, b) => a.grade - b.grade || a.quarter - b.quarter || a.num - b.num).map(t => { const d = S.attempts.filter(a => a.topic_id === t.id && a.status === 'done');
    return { id: t.id, grade: t.grade, num: t.num, quarter: t.quarter, title: t.title, type: t.type, published: t.published, due_at: t.due_at, test_time: t.test_time, updated_at: t.updated_at, has_lecture: t.lecture_url || t.lecture_html ? 1 : 0, has_slides: t.slides_url ? 1 : 0, has_video: t.video_url ? 1 : 0, tests: t.tests.length, quiz: t.quiz.length, done: new Set(d.map(a => a.user_id)).size, avg: avgOf(d.map(a => a.score)) }; });
});
on('GET', '/api/t/topics/:id', p => { T(); return clone(topicById(p.id)); });
function readTopic(b) {
  return { grade: v.int(b.grade, 'Sinf', { min: 5, max: 11 }), num: v.int(b.num, 'Dars raqami', { min: 1, max: 200 }), quarter: v.int(b.quarter, 'Chorak', { min: 1, max: 4 }),
    title: v.str(b.title, 'Mavzu nomi', { min: 2, max: 200 }), type: TYPES.includes(b.type) ? b.type : fail(400, "Dars turi noto'g'ri"), summary: v.str(b.summary ?? '', 'Qisqa tavsif', { max: 500, optional: true }),
    lecture_url: v.url(b.lecture_url, "Ma'ruza havolasi"), slides_url: v.url(b.slides_url, 'Taqdimot havolasi'), video_url: v.url(b.video_url, 'Video havolasi'), lecture_html: cleanHtml(b.lecture_html),
    test_time: v.int(b.test_time ?? 0, 'Test vaqti', { min: 0, max: 180 }), shuffle: v.bool(b.shuffle) ? 1 : 0, show_answers: v.bool(b.show_answers) ? 1 : 0, published: v.bool(b.published) ? 1 : 0,
    due_at: v.int(b.due_at, 'Muddat', { min: 0, optional: true, fallback: null }), tests: cleanQuestions(b.tests || [], 'Test'), quiz: cleanQuestions(b.quiz || [], 'Viktorina') };
}
on('POST', '/api/t/topics', (_p, _q, b) => { T(); const t = makeTopic(readTopic(b)); save(); return { id: t.id }; });
on('PUT', '/api/t/topics/:id', (p, _q, b) => { T(); const t = topicById(p.id); Object.assign(t, readTopic(b), { updated_at: now() }); save(); return { ok: true }; });
on('PATCH', '/api/t/topics/:id', (p, _q, b) => {
  T(); const t = topicById(p.id);
  if (b.published !== undefined) t.published = v.bool(b.published) ? 1 : 0;
  if (b.quarter !== undefined) t.quarter = v.int(b.quarter, 'Chorak', { min: 1, max: 4 });
  if (b.num !== undefined) t.num = v.int(b.num, 'Dars raqami', { min: 1, max: 200 });
  t.updated_at = now(); save(); return { ok: true };
});
on('POST', '/api/t/topics/:id/duplicate', p => { T(); const t = topicById(p.id); const n = makeTopic({ ...clone(t), title: t.title + ' (nusxa)', num: Math.max(0, ...S.topics.filter(x => x.grade === t.grade).map(x => x.num)) + 1, due_at: null }); n.published = 0; save(); return { id: n.id }; });
on('DELETE', '/api/t/topics/:id', p => { T(); const t = topicById(p.id); S.topics = S.topics.filter(x => x.id !== t.id); S.attempts = S.attempts.filter(a => a.topic_id !== t.id); S.progress = S.progress.filter(x => x.topic_id !== t.id); save(); return { ok: true }; });
const latestDone = (filter = () => true) => { const map = new Map(); S.attempts.filter(a => a.status === 'done' && filter(a)).forEach(a => { const k = a.user_id + ':' + a.topic_id, c = map.get(k); if (!c || a.id > c.id) map.set(k, a); }); return [...map.values()]; };
on('GET', '/api/t/topics/:id/analysis', (p, q) => {
  T(); finalizeExpired(); const t = topicById(p.id), cid = q.class_id ? Number(q.class_id) : null;
  const rows = latestDone(a => a.topic_id === t.id && (!cid || S.users.find(u => u.id === a.user_id)?.class_id === cid));
  const map = new Map(), dist = Array(11).fill(0);
  rows.forEach(a => { dist[Math.floor(a.score)]++; a.snapshot.forEach((qq, i) => {
    if (!map.has(qq.text)) map.set(qq.text, { text: qq.text, options: qq.options, answer: qq.answer, n: 0, ok: 0, picks: qq.options.map(() => 0), skipped: 0 });
    const m = map.get(qq.text); m.n++; if (a.answers[i] === undefined) m.skipped++; else { const o = qq.perm[a.answers[i]]; if (m.picks[o] !== undefined) m.picks[o]++; if (o === qq.answer) m.ok++; } }); });
  return { topic: { id: t.id, title: t.title, grade: t.grade, num: t.num }, students: rows.length, avg: avgOf(rows.map(a => a.score)), dist, questions: [...map.values()].sort((a, b) => a.ok / a.n - b.ok / b.n) };
});
on('POST', '/api/t/import/docx', async (_p, _q, fd) => {
  T(); const file = fd instanceof FormData ? fd.get('file') : null; if (!file) fail(400, 'Fayl tanlanmagan');
  const name = file.name.toLowerCase(); let text = '', html = '';
  if (name.endsWith('.txt')) { text = await file.text(); html = text.split(/\n+/).filter(s => s.trim()).map(s => `<p>${s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p>`).join(''); }
  else if (name.endsWith('.docx')) {
    if (!window.mammoth) fail(500, "Word o'quvchi kutubxona yuklanmadi");
    const buf = await file.arrayBuffer();
    try { text = (await mammoth.extractRawText({ arrayBuffer: buf.slice(0) })).value; html = cleanHtml((await mammoth.convertToHtml({ arrayBuffer: buf.slice(0) })).value); }
    catch { fail(400, "Word faylni o'qib bo'lmadi — fayl shikastlangan bo'lishi mumkin"); }
  } else fail(400, "Faqat .docx yoki .txt fayl qabul qilinadi");
  if (!text.trim()) fail(400, 'Faylda matn topilmadi');
  const parsed = parseQuestionsText(text); if (parsed.length) return { mode: 'parsed', tests: parsed, quiz: [], lectureHtml: '', title: '' };
  const g = generateQuestions(text, fd.get('title') || file.name), first = text.split('\n').map(s => s.trim()).find(Boolean) || '';
  return { mode: 'generated', tests: g.tests, quiz: g.quiz, lectureHtml: html, title: first.length <= 120 ? first : '' };
});
on('POST', '/api/t/import/text', (_p, _q, b) => { T(); return { questions: parseQuestionsText(v.str(b.text, 'Matn', { min: 1, max: 200000, trim: false })) }; });
on('POST', '/api/t/import/legacy', (_p, _q, b) => {
  T(); const list = Array.isArray(b) ? b : Array.isArray(b?.topics) ? b.topics : b?.title ? [b] : null; if (!list || !list.length) fail(400, 'Faylda mavzular topilmadi');
  const map = (arr, key) => (Array.isArray(arr) ? arr : []).map(q => ({ text: q?.q ?? q?.text, options: q?.[key] ?? q?.options ?? q?.opts, answer: q?.ans ?? q?.answer })).filter(q => q.text).flatMap(q => { try { return cleanQuestions([q], 'Savol'); } catch { return []; } });
  const safe = (u, n) => { try { return v.url(u || '', n); } catch { return ''; } };
  list.forEach(r => makeTopic({ grade: Math.min(11, Math.max(5, Number(r.grade) || 10)), num: Math.max(1, Number(r.id ?? r.num) || 1), quarter: Math.min(4, Math.max(1, Number(r.quarter) || 1)), title: v.str(r.title, 'Mavzu nomi', { min: 1, max: 200 }), type: TYPES.includes(r.type) ? r.type : TYPES[0], summary: r.summary || '', lecture_html: cleanHtml(r.lecture || r.lecture_html || ''), test_time: Math.min(180, Math.max(0, Number(r.testTime ?? r.test_time) || 0)), lecture_url: safe(r.lectureUrl ?? r.lecture_url, 'Havola'), slides_url: safe(r.slidesUrl ?? r.preziUrl ?? r.slides_url, 'Havola'), video_url: safe(r.videoUrl ?? r.video_url, 'Havola'), tests: map(r.tests, 'opts'), quiz: map(r.quizGame || r.quiz, 'options') }));
  save(); return { imported: list.length };
});
on('GET', '/api/t/export/topics', (_p, q) => { T(); const g = q.grade ? Number(q.grade) : null; return { format: 'infolab-topics', version: 2, exportedAt: now(), topics: S.topics.filter(t => !g || t.grade === g).map(t => { const { id, created_at, updated_at, published, due_at, shuffle, show_answers, ...rest } = clone(t); return rest; }) }; });
on('POST', '/api/t/files', () => fail(400, "Demo rejimida fayl yuklab bo'lmaydi — Google Drive yoki YouTube havolasidan foydalaning."));
on('GET', '/api/t/gradebook', (_p, q) => {
  T(); finalizeExpired(); const cid = q.class_id ? Number(q.class_id) : null, tid = q.topic_id ? Number(q.topic_id) : null;
  const rows = latestDone(a => (!tid || a.topic_id === tid) && (!cid || S.users.find(u => u.id === a.user_id)?.class_id === cid)).sort((a, b) => b.finished_at - a.finished_at).map(a => {
    const u = S.users.find(x => x.id === a.user_id) || {}, c = clsById(u.class_id) || {}, t = S.topics.find(x => x.id === a.topic_id) || {};
    return { id: a.id, user_id: a.user_id, topic_id: a.topic_id, score: a.score, correct: a.correct, total: a.total, started_at: a.started_at, finished_at: a.finished_at, auto: a.auto, name: u.name, grade: c.grade, letter: c.letter, title: t.title, num: t.num, tries: doneOf(a.user_id, a.topic_id).length, retake: S.retakes.includes(a.user_id + ':' + a.topic_id) ? 1 : 0 };
  });
  let matrix = null;
  if (cid) { const c = getClass(cid); matrix = { students: S.users.filter(u => u.role === 'student' && u.class_id === cid).sort((a, b) => a.name.localeCompare(b.name)).map(u => ({ id: u.id, name: u.name })), topics: S.topics.filter(t => t.grade === c.grade && t.tests.length).sort((a, b) => a.quarter - b.quarter || a.num - b.num).map(t => ({ id: t.id, num: t.num, title: t.title })), cells: rows.map(r => [r.user_id, r.topic_id, r.score]) }; }
  return { rows, matrix };
});
on('GET', '/api/t/attempts/:id', p => {
  T(); const a = S.attempts.find(x => x.id === Number(p.id) && x.status === 'done'); if (!a) fail(404, 'Natija topilmadi');
  const u = S.users.find(x => x.id === a.user_id) || {}, t = S.topics.find(x => x.id === a.topic_id) || {};
  return { name: u.name, title: t.title, num: t.num, userId: a.user_id, topicId: a.topic_id, retake: S.retakes.includes(a.user_id + ':' + a.topic_id), result: summary(a), review: review(a, true) };
});
on('POST', '/api/t/retake', (_p, _q, b) => { T(); const k = getStudent(b.userId).id + ':' + topicById(b.topicId).id; S.retakes = S.retakes.filter(x => x !== k); if (v.bool(b.allow)) S.retakes.push(k); save(); return { ok: true }; });
on('DELETE', '/api/t/attempts/:id', p => { T(); S.attempts = S.attempts.filter(a => !(a.id === Number(p.id) && a.status === 'done')); save(); return { ok: true }; });
on('GET', '/api/t/news', () => { T(); return [...S.news].sort((a, b) => b.pinned - a.pinned || b.created_at - a.created_at).map(n => ({ ...n, author: S.users.find(u => u.id === n.author_id)?.name || '' })); });
on('POST', '/api/t/news', (_p, _q, b) => {
  const u = T(); const text = v.str(b.text, "E'lon matni", { min: 2, max: 2000 }), target = String(b.target || 'all');
  if (target !== 'all' && !/^(g:(5|6|7|8|9|10|11)|c:\d+)$/.test(target)) fail(400, "Qabul qiluvchi noto'g'ri");
  const n = { id: nextId('news'), author_id: u.id, target, text, pinned: v.bool(b.pinned) ? 1 : 0, created_at: now() }; S.news.push(n); save(); return { id: n.id };
});
on('PATCH', '/api/t/news/:id', (p, _q, b) => { T(); const n = S.news.find(x => x.id === Number(p.id)); if (n) { n.pinned = v.bool(b.pinned) ? 1 : 0; save(); } return { ok: true }; });
on('DELETE', '/api/t/news/:id', p => { T(); S.news = S.news.filter(x => x.id !== Number(p.id)); save(); return { ok: true }; });
const A = () => need('admin');
on('PUT', '/api/t/settings', (_p, _q, b) => { A(); S.school = v.str(b.school, 'Maktab nomi', { min: 2, max: 80 }); save(); return { ok: true, school: S.school }; });
on('GET', '/api/t/teachers', () => { A(); return S.users.filter(u => u.role !== 'student').map(u => ({ id: u.id, name: u.name, login: u.login, role: u.role, active: u.active, created_at: u.created_at })); });
on('POST', '/api/t/teachers', async (_p, _q, b) => {
  A(); const name = v.str(b.name, 'Ism', { min: 2, max: 80 }), login = v.login(b.login); if (loginTaken(login)) fail(409, `«${login}» logini band`);
  const password = genPass(10), u = { id: nextId('user'), role: 'teacher', name, login, class_id: null, active: 1, news_seen_at: 0, created_at: now() }; await setPass(u, password); S.users.push(u); save(); return { name, login, password };
});
const getTeacher = id => { const t = S.users.find(u => u.id === Number(id) && u.role === 'teacher'); if (!t) fail(404, "O'qituvchi topilmadi"); return t; };
on('PATCH', '/api/t/teachers/:id', (p, _q, b) => { A(); getTeacher(p.id).active = v.bool(b.active) ? 1 : 0; save(); return { ok: true }; });
on('POST', '/api/t/teachers/:id/reset-password', async p => { A(); const t = getTeacher(p.id), password = genPass(10); await setPass(t, password); save(); return { name: t.name, login: t.login, password }; });
on('DELETE', '/api/t/teachers/:id', p => { A(); const t = getTeacher(p.id); S.users = S.users.filter(u => u.id !== t.id); save(); return { ok: true }; });
on('POST', '/api/t/demo-reset', async () => { A(); try { localStorage.removeItem(KEY); } catch { } S = null; memory = null; await seed(); return { ok: true }; });

export async function handle(method, url, body) {
  if (!load()) await seed();
  const [path, qs] = url.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  for (const r of R) {
    if (r.method !== method) continue;
    const m = path.match(r.re); if (!m) continue;
    const params = Object.fromEntries(Object.entries(m.groups || {}).map(([k, x]) => [k, decodeURIComponent(x)]));
    const b = body instanceof FormData ? body : clone(body ?? {});
    return clone(await r.fn(params, query, b));
  }
  fail(404, 'Topilmadi');
}
