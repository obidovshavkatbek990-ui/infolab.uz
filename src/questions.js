'use strict';
const mammoth = require('mammoth');
const sanitizeHtml = require('sanitize-html');
const { fail } = require('./security');

const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Only safe formatting tags survive — no scripts, styles, event handlers or external embeds. */
function cleanLectureHtml(html) {
  return sanitizeHtml(String(html || ''), {
    allowedTags: ['h1', 'h2', 'h3', 'h4', 'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'sub', 'sup', 'ul', 'ol', 'li',
      'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'a', 'span'],
    allowedAttributes: { a: ['href', 'title'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) }
  }).slice(0, 400000);
}

/** Reads a .docx (or .txt) buffer into plain text + sanitised HTML. */
async function readDocument(buffer, filename) {
  const name = String(filename || '').toLowerCase();
  if (name.endsWith('.txt')) {
    const text = buffer.toString('utf8');
    return { text, html: text.split(/\n+/).map(s => s.trim()).filter(Boolean).map(p => `<p>${escapeHtml(p)}</p>`).join('') };
  }
  if (!name.endsWith('.docx')) fail(400, "Faqat .docx yoki .txt fayl qabul qilinadi (eski .doc faylni Word'da .docx qilib saqlang)");
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) fail(400, "Fayl haqiqiy .docx formatida emas");
  try {
    const [{ value: text }, { value: html }] = await Promise.all([
      mammoth.extractRawText({ buffer }),
      mammoth.convertToHtml({ buffer }, { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) })
    ]);
    return { text: text.replace(/\r\n/g, '\n'), html: cleanLectureHtml(html) };
  } catch {
    fail(400, "Word faylni o'qib bo'lmadi — fayl shikastlangan bo'lishi mumkin");
  }
}
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Detects ready-made tests in several common formats:
 *  1) "1. Savol" + "A) ..." lines + "Javob: B"  (or *B) / B)… * markers, also inline "A) x B) y")
 *  2) "? Savol" + "+ to'g'ri" / "- noto'g'ri"
 *  3) HEMIS:  Savol ==== #to'g'ri ==== variant ... ++++
 */
function parseQuestionsText(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n');
  const out = [];
  if (/\+{4,}/.test(text) && /={4,}/.test(text)) {
    text.split(/\+{4,}/).forEach(block => {
      const parts = block.split(/={4,}/).map(s => s.trim()).filter(Boolean);
      if (parts.length < 3) return;
      let opts = parts.slice(1).map(o => ({ t: o.replace(/^#\s*/, '').replace(/\s+/g, ' '), ok: o.startsWith('#') }));
      if (!opts.some(o => o.ok)) opts[0].ok = true;
      if (opts.length > 4) { const c = opts.find(o => o.ok); opts = [c, ...opts.filter(o => o !== c).slice(0, 3)]; }
      out.push({ text: parts[0].replace(/\s+/g, ' '), options: opts.map(o => o.t), answer: opts.findIndex(o => o.ok) });
    });
    if (out.length) return out;
  }
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const qRe = /^(?:(?:\d{1,3}|savol\s*\d*)\s*[.)\-:]|\?)\s*(.+)$/i;
  const oRe = /^([*+#✓])?\s*([A-Da-dАБВГабвг])\s*[).]\s*(.*?)\s*([*+✓]|\(to['‘’`ʻ]?g['‘’`ʻ]?ri\))?$/i;
  const pmRe = /^([+\-])\s+(.+)$/;
  const aRe = /^(?:to['‘’`ʻ]?g['‘’`ʻ]?ri\s+)?(?:javob|answer|ответ)\s*[:\-–—]\s*([A-Da-dАБВГабвг1-4])\b/i;
  const L2I = { a: 0, b: 1, c: 2, d: 3, 'а': 0, 'б': 1, 'в': 2, 'г': 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  let cur = null;
  const push = () => {
    if (cur && cur.text && cur.options.length >= 2 && cur.answer >= 0 && cur.answer < Math.min(4, cur.options.length))
      out.push({ text: cur.text.trim(), options: cur.options.slice(0, 4), answer: cur.answer });
    cur = null;
  };
  for (const line of lines) {
    const inline = (line.match(/(?:^|\s)[*+]?[A-Da-d]\)\s/g) || []).length >= 2;
    const pieces = inline ? line.split(/\s+(?=[*+]?[A-Da-d]\)\s)/) : [line];
    for (const ln of pieces) {
      let m;
      if (cur && (m = ln.match(aRe))) { cur.answer = L2I[m[1].toLowerCase()]; continue; }
      if (cur && (m = ln.match(oRe))) { cur.options.push(m[3]); if (m[1] || m[4]) cur.answer = cur.options.length - 1; continue; }
      if (cur && (m = ln.match(pmRe))) { cur.options.push(m[2]); if (m[1] === '+') cur.answer = cur.options.length - 1; continue; }
      if ((m = ln.match(qRe))) { push(); cur = { text: m[1], options: [], answer: -1 }; continue; }
      if (cur && !cur.options.length) cur.text += ' ' + ln;
    }
  }
  push();
  return out;
}

/** Builds fill-in-the-blank questions from lecture text (used when no ready-made tests are found). */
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
  function makeQ(s) {
    const cands = (s.match(wordRe) || []).map(clean).filter(good);
    if (!cands.length) return null;
    cands.sort((a, b) => ((freq.get(b.toLowerCase()) || 0) * 3 + b.length) - ((freq.get(a.toLowerCase()) || 0) * 3 + a.length));
    const target = cands[0], lowT = target.toLowerCase(), lowS = s.toLowerCase();
    let dis = shuffle(pool.filter(w => w.toLowerCase() !== lowT && Math.abs(w.length - target.length) <= 4 && !lowS.includes(w.toLowerCase())));
    if (dis.length < 3) dis = dis.concat(shuffle(pool.filter(w => w.toLowerCase() !== lowT && !dis.includes(w) && !lowS.includes(w.toLowerCase()))));
    dis = dis.slice(0, 3);
    for (const f of FB) { if (dis.length >= 3) break; if (f !== lowT && !dis.some(d => d.toLowerCase() === f)) dis.push(f); }
    const options = shuffle([target, ...dis]);
    return { text: `Nuqtalar o'rniga mos so'zni qo'ying: «${s.replace(target, '_____')}»`, options, answer: options.indexOf(target) };
  }
  const want = Math.min(sentences.length, 15);
  const picked = [];
  for (let i = 0; i < want; i++) picked.push(sentences[Math.floor(i * sentences.length / want)]);
  const qs = picked.map(makeQ).filter(Boolean);
  if (!qs.length) qs.push({ text: `«${title}» mavzusi qaysi fanga tegishli?`, options: ['Informatika va AT', 'Kimyo', 'Tarix', 'Biologiya'], answer: 0 });
  return { tests: qs.slice(0, 10), quiz: qs.slice(10, 15) };
}

/** Validates and normalises a list of questions coming from the editor. */
function cleanQuestions(list, label) {
  if (!Array.isArray(list)) return [];
  if (list.length > 100) fail(400, `${label}: savollar soni 100 tadan oshmasin`);
  return list.map((q, i) => {
    const text = String(q?.text ?? '').trim();
    const raw = Array.isArray(q?.options) ? q.options.slice(0, 4) : [];
    const filled = raw.map((o, j) => ({ o: String(o ?? '').trim(), j })).filter(x => x.o);
    const ans = filled.findIndex(x => x.j === Number(q?.answer));
    if (!text) fail(400, `${label}: ${i + 1}-savol matni bo'sh`);
    if (text.length > 2000 || filled.some(x => x.o.length > 500)) fail(400, `${label}: ${i + 1}-savol juda uzun`);
    if (filled.length < 2) fail(400, `${label}: ${i + 1}-savolda kamida 2 ta variant bo'lsin`);
    if (ans < 0) fail(400, `${label}: ${i + 1}-savolda to'g'ri javob to'ldirilgan variantda belgilanmagan`);
    return { text, options: filled.map(x => x.o), answer: ans };
  });
}

module.exports = { readDocument, parseQuestionsText, generateQuestions, cleanQuestions, cleanLectureHtml, shuffle };
