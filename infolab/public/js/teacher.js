import {
  app, esc, pad, letter, initials, scoreCls, fmtScore, fmtDate, fmtDur, timeAgo, today,
  $, $$, act, on, route, onLeave, getHash, ss, LOCAL, GET, POST, PUT, PATCH, DEL, api, busy, toast, confirmBox, modal, modalHead, closeModal,
  showCredentials, empty, loader, embed, parseMedia, download, toCSV, go
} from './core.js';
import { shell } from './shell.js';

const needTeacher = () => { if (!app.me) { go('#/login'); return false; } if (app.me.role === 'student') { go('#/s/home'); return false; } return true; };
const GRADES = [5, 6, 7, 8, 9, 10, 11];
const TYPES = ['Oddiy dars', "Amaliy mashg'ulot", 'Nazorat ishi', 'Summativ baholash'];
const typeCls = t => /amaliy/i.test(t) ? 'c-amber' : /summativ|nazorat/i.test(t) ? 'c-red' : 'c-violet';
const clsName = c => c ? `${c.grade}-${c.letter}` : '—';
const gradeSel = (sel, name = 'grade') => `<select name="${name}">${GRADES.map(g => `<option value="${g}" ${Number(sel) === g ? 'selected' : ''}>${g}-sinf</option>`).join('')}</select>`;

/* ====================== DASHBOARD ====================== */
route('/t/home', async (_p, _q, alive) => {
  if (!needTeacher()) return;
  const page = shell('home'); page.innerHTML = loader();
  const d = await GET('/api/t/overview'); if (!alive()) return;
  const c = d.counts, maxDay = Math.max(1, ...d.days.map(x => x.n));
  const dayLbl = n => { const dt = new Date((n * 864e5) - 5 * 3600e3 + 12 * 3600e3); return `${dt.getDate()}`; };
  page.innerHTML = `
    <div class="page-head"><div><div class="kicker">${esc(today())}</div><h1>Xush kelibsiz, ${esc(app.me.name.split(' ')[0])} 👋</h1><p>${esc(app.school)} · informatika fani boshqaruv paneli</p></div>
      <div class="row"><a class="btn" href="#/t/classes">👥 O'quvchi qo'shish</a><a class="btn primary" href="#/t/topic/new">➕ Yangi dars</a></div></div>
    <div class="grid cols-4">
      <div class="glass stat c-violet"><span class="ic">👥</span><b>${c.students}</b><span>o'quvchi · ${c.classes} ta sinf</span></div>
      <div class="glass stat c-cyan"><span class="ic">⚡</span><b>${c.activeStudents}</b><span>shu hafta faol</span></div>
      <div class="glass stat c-pink"><span class="ic">📝</span><b>${c.attemptsWeek}</b><span>shu haftadagi testlar (jami ${c.attempts})</span></div>
      <div class="glass stat ${scoreCls(c.avg)}"><span class="ic">⭐</span><b>${fmtScore(c.avg)}</b><span>umumiy o'rtacha baho</span></div>
    </div>
    <div class="grid cols-3" style="margin-top:16px">
      <div class="glass pad span-2"><div class="row between"><b>📈 So'nggi 14 kunlik faollik</b><span class="tiny muted">topshirilgan testlar</span></div>
        <div class="cols-chart" style="margin-top:14px">${d.days.map(x => `<div><b>${x.n || ''}</b><i style="height:${x.n / maxDay * 100}%"></i><small>${dayLbl(x.day)}</small></div>`).join('')}</div></div>
      <div class="glass pad"><b>🏫 Sinflar</b><div class="list" style="margin-top:6px">${d.classes.length ? d.classes.map(k => `<a class="li" href="#/t/class/${k.id}"><span class="pill c-violet mono">${k.grade}-${esc(k.letter)}</span><div class="grow"><small>${k.students} o'quvchi</small><div class="bar thin"><i style="width:${(k.avg || 0) * 10}%"></i></div></div><b class="score ${scoreCls(k.avg)}">${fmtScore(k.avg)}</b></a>`).join('') : `<p class="muted small" style="padding:12px 0">Sinflar yo'q. <a href="#/t/classes">Sinf yaratish →</a></p>`}</div></div>
    </div>
    <div class="grid cols-3" style="margin-top:16px">
      <div class="glass pad"><b>🕒 So'nggi natijalar</b><div class="list" style="margin-top:6px">${d.recent.length ? d.recent.map(r => `<button class="li" style="width:100%;background:none;border-left:0;border-right:0;border-bottom:0;text-align:left;cursor:pointer" data-act="review" data-id="${r.id}"><span class="ava">${esc(initials(r.name))}</span><div class="grow"><b>${esc(r.name)}</b><small>${r.grade ? r.grade + '-' + esc(r.letter) + ' · ' : ''}${esc(r.title)} · ${timeAgo(r.finished_at)}</small></div><b class="score ${scoreCls(r.score)}">${fmtScore(r.score)}</b></button>`).join('') : '<p class="muted small" style="padding:12px 0">Hali natijalar yo\'q</p>'}</div></div>
      <div class="glass pad"><b>🧩 Eng qiyin mavzular</b><p class="tiny muted">O'rtacha bahosi eng past — qayta tushuntirishga arziydi</p><div class="list" style="margin-top:6px">${d.hardest.length ? d.hardest.map(h => `<a class="li" href="#/t/analysis/${h.id}"><div class="grow"><b>${esc(h.title)}</b><small>${h.grade}-sinf · ${h.num}-dars · ${h.n} natija</small></div><b class="score ${scoreCls(h.avg)}">${fmtScore(h.avg)}</b></a>`).join('') : '<p class="muted small" style="padding:12px 0">Ma\'lumot yetarli emas</p>'}</div></div>
      <div class="glass pad"><b>🔎 E'tibor talab qiladi</b><div class="list" style="margin-top:6px">${d.issues.length ? d.issues.map(x => `<a class="li" href="#/t/topic/${x.id}"><div class="grow"><b>${esc(x.title)}</b><small class="c-amber">${[!x.tests && "test yo'q", x.empty && "material yo'q", !x.published && 'yashirin'].filter(Boolean).join(' · ')}</small></div><span class="pill">${x.grade}-sinf</span></a>`).join('') : '<p class="muted small" style="padding:12px 0">Hammasi joyida ✨</p>'}</div></div>
    </div>`;
});

/* ====================== COURSE BOARD ====================== */
route('/t/course', async (_p, q, alive) => {
  if (!needTeacher()) return;
  const page = shell('course'); page.innerHTML = loader();
  const all = await GET('/api/t/topics'); if (!alive()) return;
  const grade = GRADES.includes(Number(q.grade)) ? Number(q.grade) : (Number(ss.get('t-grade')) || 10);
  ss.set('t-grade', grade);
  const list = all.filter(t => t.grade === grade);
  const card = t => `<div class="tcard" draggable="true" data-id="${t.id}" data-act="open-topic">
      <div class="row between"><span class="num">${pad(t.num)}-DARS</span><span class="pill ${typeCls(t.type)}" style="font-size:10.5px">${esc(t.type)}</span></div>
      <h4>${esc(t.title)}</h4>
      <div class="icons"><span class="${t.has_lecture ? '' : 'off'}" title="Ma'ruza">📘</span><span class="${t.has_slides ? '' : 'off'}" title="Taqdimot">📊</span><span class="${t.has_video ? '' : 'off'}" title="Video">🎬</span><span class="tiny muted" style="margin-left:auto">📝${t.tests} · 🎮${t.quiz}</span></div>
      ${t.done ? `<div class="row between tiny muted" style="margin-top:8px"><span>${t.done} o'quvchi topshirdi</span><b class="score ${scoreCls(t.avg)}" style="font-size:13px">${fmtScore(t.avg)}</b></div>` : ''}
      <div class="foot"><label class="row tiny" style="gap:6px" title="O'quvchilarga ko'rinadi"><span class="switch"><input type="checkbox" data-change="publish" data-id="${t.id}" ${t.published ? 'checked' : ''}><i></i></span>${t.published ? 'Ochiq' : 'Yashirin'}</label>
        <span class="row" style="gap:4px"><a class="btn ghost sq sm" href="#/t/analysis/${t.id}" title="Tahlil">📊</a><button class="btn ghost sq sm" data-act="dup-topic" data-id="${t.id}" title="Nusxa">⧉</button><button class="btn ghost sq sm" data-act="del-topic" data-id="${t.id}" title="O'chirish">🗑</button></span></div>
    </div>`;
  page.innerHTML = `
    <div class="page-head"><div><div class="kicker">Kurs konstruktori</div><h1>${grade}-sinf darslari</h1><p>Kartalarni choraklar orasida sudrab ko'chiring. Kartani bosib tahrirlang.</p></div>
      <div class="row"><button class="btn" data-act="import-json">⬆ Import</button><button class="btn" data-act="export-topics" data-grade="${grade}">⬇ Eksport</button><a class="btn primary" href="#/t/topic/new?grade=${grade}">➕ Yangi dars</a></div></div>
    <div class="grade-tabs" style="margin-bottom:16px">${GRADES.map(g => `<button class="${g === grade ? 'on' : ''}" data-act="grade-tab" data-g="${g}">${g}<small>${all.filter(t => t.grade === g).length} dars</small></button>`).join('')}</div>
    <div class="board">${[1, 2, 3, 4].map(qt => {
      const items = list.filter(t => t.quarter === qt);
      return `<section class="glass col" data-quarter="${qt}"><div class="col-head"><h3>${qt}-chorak</h3><span class="pill">${items.length}</span></div>
        ${items.map(card).join('')}<a class="add-tile" href="#/t/topic/new?grade=${grade}&quarter=${qt}">+ Dars qo'shish</a></section>`;
    }).join('')}</div>`;
  // Drag & drop between quarters
  const board = $('.board', page);
  let dragId = null;
  board.addEventListener('dragstart', e => { const c = e.target.closest('.tcard'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
  board.addEventListener('dragend', e => { e.target.closest('.tcard')?.classList.remove('dragging'); $$('.col', board).forEach(c => c.classList.remove('drag')); });
  board.addEventListener('dragover', e => { const col = e.target.closest('.col'); if (!col || !dragId) return; e.preventDefault(); $$('.col', board).forEach(c => c.classList.toggle('drag', c === col)); });
  board.addEventListener('drop', async e => {
    const col = e.target.closest('.col'); if (!col || !dragId) return; e.preventDefault();
    const id = dragId; dragId = null;
    const t = list.find(x => String(x.id) === id), qt = Number(col.dataset.quarter);
    $$('.col', board).forEach(c => c.classList.remove('drag'));
    if (!t || t.quarter === qt) return;
    try { await PATCH(`/api/t/topics/${id}`, { quarter: qt }); toast(`«${t.title}» ${qt}-chorakka ko'chirildi`, 'ok'); } catch (err) { toast(err.message, 'err'); }
    reloadPage();
  });
});
act({
  'export-topics': el => busy(el, async () => { const g = el.dataset.grade; const d = await GET('/api/t/export/topics' + (g ? `?grade=${g}` : '')); download(`mavzular${g ? '_' + g + '-sinf' : ''}.json`, JSON.stringify(d, null, 2), 'application/json'); }),
  'grade-tab': el => go(`#/t/course?grade=${el.dataset.g}`),
  'open-topic': (el, e) => { if (e.target.closest('button, a, label, input')) return; go(`#/t/topic/${el.dataset.id}`); },
  'dup-topic': el => busy(el, async () => { await POST(`/api/t/topics/${el.dataset.id}/duplicate`); toast('Nusxa yaratildi (yashirin holatda)', 'ok'); reloadPage(); }),
  'del-topic': async el => {
    const ok = await confirmBox("Darsni o'chirasizmi?", "Dars, uning savollari va o'quvchilarning shu darsdagi natijalari butunlay o'chiriladi.", { ok: "O'chirish", danger: true });
    if (!ok) return;
    busy(el, async () => { await DEL(`/api/t/topics/${el.dataset.id}`); toast("Dars o'chirildi", 'ok'); reloadPage(); });
  },
  'import-json': () => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        if (f.size > 20 * 1024 * 1024) throw new Error('Fayl juda katta');
        const data = JSON.parse(await f.text());
        const r = await POST('/api/t/import/legacy', data);
        toast(`${r.imported} ta dars import qilindi`, 'ok'); reloadPage();
      } catch (e) { toast(e instanceof SyntaxError ? "Fayl JSON formatida emas" : e.message, 'err'); }
    };
    inp.click();
  }
});
on('change', {
  publish: async el => {
    try { await PATCH(`/api/t/topics/${el.dataset.id}`, { published: el.checked }); el.closest('label').lastChild.textContent = el.checked ? 'Ochiq' : 'Yashirin'; toast(el.checked ? "Dars o'quvchilarga ochildi" : 'Dars yashirildi', 'ok'); }
    catch (e) { el.checked = !el.checked; toast(e.message, 'err'); }
  }
});

/* ====================== TOPIC EDITOR ====================== */
let ED = null;
route('/t/topic/:id', async ({ id }, q, alive) => {
  if (!needTeacher()) return;
  const page = shell('course'); page.innerHTML = loader();
  const isNew = id === 'new';
  let t;
  if (isNew) {
    const grade = GRADES.includes(Number(q.grade)) ? Number(q.grade) : (Number(ss.get('t-grade')) || 10);
    const all = await GET(`/api/t/topics?grade=${grade}`);
    t = { grade, num: Math.max(0, ...all.map(x => x.num)) + 1, quarter: [1, 2, 3, 4].includes(Number(q.quarter)) ? Number(q.quarter) : 1, title: '', type: TYPES[0], summary: '', lecture_url: '', slides_url: '', video_url: '', lecture_html: '', test_time: 0, shuffle: 1, show_answers: 1, published: 1, due_at: null, tests: [], quiz: [] };
  } else t = await GET(`/api/t/topics/${encodeURIComponent(id)}`);
  if (!alive()) return;
  ED = { id: isNew ? null : t.id, tests: t.tests, quiz: t.quiz, lecture: t.lecture_html, tab: 'tests', dirty: false };
  const dueVal = t.due_at ? new Date(t.due_at - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16) : '';
  const urlField = (key, label, ph) => `<label class="field"><span>${label}</span><div class="input-row"><input type="text" name="${key}" value="${esc(t[key])}" placeholder="${ph}" data-input="url-hint">${LOCAL ? '' : `<button type="button" class="btn sq" data-act="upload" data-target="${key}" title="Fayl yuklash (PDF, MP4, rasm)">⬆</button>`}</div><span class="hint" data-hint="${key}"></span></label>`;
  page.innerHTML = `
    <div class="page-head"><div><a class="small" href="#/t/course?grade=${t.grade}">← Kurs</a><div class="kicker" style="margin-top:8px">${isNew ? 'Yangi dars' : `${t.grade}-sinf · ${t.num}-dars`}</div><h1>${isNew ? 'Dars yaratish' : esc(t.title)}</h1></div>
      ${isNew ? '' : `<div class="row"><a class="btn" href="#/t/analysis/${t.id}">📊 Tahlil</a></div>`}</div>
    <form class="editor" id="edForm" data-submit="save-topic" autocomplete="off">
      <aside class="glass pad side">
        <div class="sec-title">⚙️ Asosiy</div>
        <label class="field"><span>Mavzu nomi *</span><input name="title" required maxlength="200" value="${esc(t.title)}" placeholder="Masalan: Python'da ro'yxatlar"></label>
        <div class="grid cols-3" style="gap:10px"><label class="field"><span>Sinf</span>${gradeSel(t.grade)}</label><label class="field"><span>Dars №</span><input type="number" name="num" min="1" max="200" value="${t.num}"></label><label class="field"><span>Chorak</span><select name="quarter">${[1, 2, 3, 4].map(x => `<option value="${x}" ${t.quarter === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
        <label class="field"><span>Dars turi</span><select name="type">${TYPES.map(x => `<option ${t.type === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label class="field"><span>Qisqa tavsif</span><textarea name="summary" rows="2" maxlength="500" placeholder="O'quvchilar yo'l xaritasida ko'radi">${esc(t.summary)}</textarea></label>
        <div class="sec-title" style="margin-top:8px">📎 Materiallar</div>
        ${urlField('lecture_url', "📘 Ma'ruza (Drive havola yoki PDF)", 'https://drive.google.com/file/d/…')}
        ${urlField('slides_url', '📊 Taqdimot (Drive / Slides yoki PDF)', 'https://drive.google.com/file/d/…')}
        ${urlField('video_url', '🎬 Video (YouTube, Drive yoki MP4)', 'https://youtu.be/…')}
        <div id="lecInfo"></div>
        <details style="margin-bottom:14px"><summary>Google Drive havolasini qanday olaman?</summary><ol class="small muted" style="margin:8px 0 0 18px;line-height:1.7"><li>Faylni Drive'ga yuklang (.docx, .pptx, .pdf, .mp4).</li><li>Ulashish → «Havolaga ega barcha» → Havolani nusxalash.</li><li>Shu yerga joylang — pleyer avtomatik tayyorlanadi.</li></ol></details>
        <div class="sec-title" style="margin-top:8px">⏱ Test sozlamalari</div>
        <div class="grid cols-2" style="gap:10px"><label class="field"><span>Vaqt (daqiqa, 0 = cheksiz)</span><input type="number" name="test_time" min="0" max="180" value="${t.test_time}"></label><label class="field"><span>Topshirish muddati</span><input type="datetime-local" name="due" value="${dueVal}"></label></div>
        <label class="row" style="margin-bottom:10px"><span class="switch"><input type="checkbox" name="shuffle" ${t.shuffle ? 'checked' : ''}><i></i></span><span class="small">Savol va variantlarni aralashtirish</span></label>
        <label class="row" style="margin-bottom:10px"><span class="switch"><input type="checkbox" name="show_answers" ${t.show_answers ? 'checked' : ''}><i></i></span><span class="small">Natijadan so'ng to'g'ri javoblarni ko'rsatish</span></label>
        <label class="row"><span class="switch"><input type="checkbox" name="published" ${t.published ? 'checked' : ''}><i></i></span><span class="small">O'quvchilarga ko'rinadi</span></label>
      </aside>
      <section class="stack">
        <div class="glass pad">
          <div class="sec-title">📥 Savollarni tez qo'shish</div>
          <div class="grid cols-2">
            <div><div class="dropzone" data-act="pick-docx" id="drop"><b>📄 Word (.docx) yoki .txt fayl</b><span class="small muted">Tayyor testlar aniqlanadi (1. Savol / A) … / Javob: B, «+/−» yoki HEMIS ++++ formati). Topilmasa — ma'ruza matnidan savollar tuziladi.</span></div></div>
            <div><textarea id="pasteBox" rows="5" placeholder="Yoki savollarni shu yerga nusxalab joylang…"></textarea>
              <div class="row between" style="margin-top:8px"><details><summary>Format namunasi</summary><div class="fmt">1. Bit nima?
A) Eng kichik axborot birligi
B) Xotira qurilmasi
C) Dastur
Javob: A

2. 1 bayt necha bit?
A) 4   *B) 8   C) 16</div></details><button type="button" class="btn sm primary" data-act="paste-q">📋 Qo'shish</button></div></div>
          </div>
        </div>
        <div class="glass pad">
          <div class="row between" style="margin-bottom:14px">
            <div class="seg" id="edTabs"><button type="button" data-act="ed-tab" data-k="tests">📝 Test (<span id="cT">0</span>)</button><button type="button" data-act="ed-tab" data-k="quiz">🎮 Viktorina (<span id="cQ">0</span>)</button></div>
            <div class="row"><button type="button" class="btn sm danger" data-act="ed-clear">Tozalash</button><button type="button" class="btn sm primary" data-act="ed-add">+ Savol</button></div>
          </div>
          <p class="tiny muted" id="tabHint" style="margin:-4px 0 12px"></p>
          <div id="qList"></div>
          <button type="button" class="add-tile" data-act="ed-add">+ Yana savol qo'shish</button>
        </div>
      </section>
      <div class="glass savebar" style="grid-column:1/-1"><span class="small muted" id="dirtyNote">${isNew ? 'Yangi dars — hali saqlanmagan' : `Oxirgi o'zgarish: ${fmtDate(t.updated_at)}`}</span>
        <div class="row">${isNew ? '' : `<button type="button" class="btn danger" data-act="ed-delete">🗑 O'chirish</button>`}<button class="btn primary lg">✓ Saqlash</button></div></div>
    </form>`;
  $$('[data-input="url-hint"]').forEach(urlHint);
  renderLecInfo(); edTab('tests');
  const form = $('#edForm');
  form.addEventListener('input', () => markDirty());
  form.addEventListener('change', () => markDirty());
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer?.files?.[0]; if (f) importDoc(f); });
  app.guard = async () => !ED?.dirty || confirmBox("Saqlanmagan o'zgarishlar bor", "Sahifadan chiqsangiz, o'zgarishlar yo'qoladi.", { ok: 'Chiqish', danger: true, icon: '⚠️' });
  const unload = e => { if (ED?.dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', unload);
  onLeave(() => { window.removeEventListener('beforeunload', unload); ED = null; });
});
function markDirty() { if (!ED || ED.dirty) return; ED.dirty = true; const n = $('#dirtyNote'); if (n) { n.textContent = "● Saqlanmagan o'zgarishlar"; n.className = 'small c-amber'; } }
function urlHint(el) {
  const h = $(`[data-hint="${el.name}"]`); if (!h) return;
  const v = el.value.trim(); if (!v) { h.innerHTML = ''; return; }
  const m = parseMedia(v);
  h.innerHTML = !m ? `<span class="c-red">⚠ Havola noto'g'ri</span>` : { drive: '<span class="c-green">✓ Google Drive fayli — pleyerda ochiladi</span>', youtube: '<span class="c-green">✓ YouTube video</span>', file: '<span class="c-green">✓ Serverga yuklangan fayl</span>', link: '<span class="c-amber">ⓘ Tashqi havola — yangi oynada ochiladi</span>' }[m.type];
}
on('input', { 'url-hint': urlHint });
function renderLecInfo() {
  const box = $('#lecInfo'); if (!box) return;
  if (!ED.lecture) { box.innerHTML = ''; return; }
  const len = ED.lecture.replace(/<[^>]+>/g, '').length;
  box.innerHTML = `<div class="alert info small"><div>📝 Ma'ruza matni saqlangan (${len.toLocaleString()} belgi) — o'quvchilar uni «Matn» ko'rinishida o'qiydi.</div><div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="lec-preview">👁 Ko'rish</button><button type="button" class="btn sm danger" data-act="lec-remove">Olib tashlash</button></div></div>`;
}
const curList = () => ED.tab === 'tests' ? ED.tests : ED.quiz;
function edTab(k) {
  ED.tab = k;
  $$('#edTabs button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#tabHint').textContent = k === 'tests' ? "Baholanadigan savollar. Har birida 2–4 variant va bitta to'g'ri javob (doirachani belgilang)." : "Mashq o'yini savollari (baholanmaydi). Test savollaridan farqli bo'lsin — aks holda o'quvchilar test javoblarini oldindan bilib oladi.";
  renderQs();
}
function renderQs() {
  $('#cT').textContent = ED.tests.length; $('#cQ').textContent = ED.quiz.length;
  const list = curList();
  $('#qList').innerHTML = list.length ? list.map((q, i) => {
    const opts = [0, 1, 2, 3].map(j => q.options[j] ?? '');
    return `<div class="qe" data-i="${i}"><div class="qe-head"><b>#${i + 1}</b><span class="row" style="gap:4px">
        <button type="button" class="btn ghost sq sm" data-act="q-move" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} title="Yuqoriga">↑</button>
        <button type="button" class="btn ghost sq sm" data-act="q-move" data-i="${i}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'} title="Pastga">↓</button>
        <button type="button" class="btn ghost sq sm" data-act="q-del" data-i="${i}" title="O'chirish">🗑</button></span></div>
      <textarea rows="2" placeholder="Savol matni…" data-input="q-text" data-i="${i}">${esc(q.text)}</textarea>
      ${opts.map((o, j) => `<div class="qe-opt ${q.answer === j ? 'ok' : ''}"><input type="radio" name="ans${ED.tab}${i}" ${q.answer === j ? 'checked' : ''} data-change="q-ans" data-i="${i}" data-j="${j}" title="To'g'ri javob"><span class="k">${letter(j)}</span><input type="text" value="${esc(o)}" placeholder="${j + 1}-variant${j > 1 ? ' (ixtiyoriy)' : ''}" data-input="q-opt" data-i="${i}" data-j="${j}"></div>`).join('')}
    </div>`;
  }).join('') : `<div class="empty" style="padding:26px"><div class="em">${ED.tab === 'tests' ? '📝' : '🎮'}</div><p>Savollar yo'q. Fayl yuklang, matn joylang yoki «+ Savol» tugmasini bosing.</p></div>`;
}
on('input', {
  'q-text': el => { curList()[el.dataset.i].text = el.value; },
  'q-opt': el => { const q = curList()[el.dataset.i]; while (q.options.length < 4) q.options.push(''); q.options[el.dataset.j] = el.value; }
});
on('change', { 'q-ans': el => { curList()[el.dataset.i].answer = Number(el.dataset.j); el.closest('.qe').querySelectorAll('.qe-opt').forEach((r, x) => r.classList.toggle('ok', x === Number(el.dataset.j))); } });
act({
  'ed-tab': el => edTab(el.dataset.k),
  'ed-add': () => { curList().push({ text: '', options: ['', '', '', ''], answer: 0 }); markDirty(); renderQs(); const ts = $$('#qList textarea'); ts[ts.length - 1]?.focus(); },
  'q-del': el => { curList().splice(Number(el.dataset.i), 1); markDirty(); renderQs(); },
  'q-move': el => { const l = curList(), i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; markDirty(); renderQs(); },
  'ed-clear': async () => { if (!curList().length) return; if (!await confirmBox('Barcha savollarni o\'chirasizmi?', `${ED.tab === 'tests' ? 'Test' : 'Viktorina'} bo'limidagi ${curList().length} ta savol o'chiriladi (saqlaguningizcha qaytarish mumkin — sahifani yangilang).`, { ok: "O'chirish", danger: true })) return; if (ED.tab === 'tests') ED.tests = []; else ED.quiz = []; markDirty(); renderQs(); },
  'lec-preview': () => modal(`${modalHead("Ma'ruza matni")}<article class="reading" style="padding:0">${ED.lecture}</article>`, { wide: true }),
  'lec-remove': () => { ED.lecture = ''; markDirty(); renderLecInfo(); },
  'pick-docx': () => { const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.docx,.txt' }); inp.onchange = () => inp.files[0] && importDoc(inp.files[0]); inp.click(); },
  'paste-q': el => busy(el, async () => {
    const text = $('#pasteBox').value; if (!text.trim()) return toast('Avval savollarni joylang', 'warn');
    const r = await POST('/api/t/import/text', { text });
    if (!r.questions.length) return toast("Savollar aniqlanmadi. Har bir savolda A), B)… variantlar va «Javob: B» (yoki *B) borligini tekshiring.", 'err');
    curList().push(...r.questions); $('#pasteBox').value = ''; markDirty(); renderQs();
    toast(`${r.questions.length} ta savol qo'shildi`, 'ok');
  }),
  upload: el => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.pdf,.mp4,.webm,.mp3,.png,.jpg,.jpeg,.webp' });
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const fd = new FormData(); fd.append('file', f);
      busy(el, async () => {
        const r = await api('POST', '/api/t/files', fd);
        const field = $(`[name="${el.dataset.target}"]`); field.value = r.url; urlHint(field); markDirty();
        toast(`«${r.name}» yuklandi`, 'ok');
      });
    };
    inp.click();
  },
  'ed-delete': async el => {
    if (!await confirmBox("Darsni o'chirasizmi?", "Dars, savollar va shu darsdagi barcha natijalar o'chiriladi.", { ok: "O'chirish", danger: true })) return;
    busy(el, async () => { const g = $('[name="grade"]').value; await DEL(`/api/t/topics/${ED.id}`); ED.dirty = false; toast("Dars o'chirildi", 'ok'); go(`#/t/course?grade=${g}`); });
  }
});
async function importDoc(file) {
  if (file.size > 10 * 1024 * 1024) return toast('Fayl 10 MB dan katta', 'err');
  const fd = new FormData(); fd.append('file', file); fd.append('title', $('[name="title"]').value);
  const drop = $('#drop'); const old = drop.innerHTML; drop.innerHTML = '<span class="spin"></span> <b>Fayl tahlil qilinmoqda…</b>';
  try {
    const r = await api('POST', '/api/t/import/docx', fd);
    const add = async (tests, quiz) => {
      if (ED.tests.length || ED.quiz.length) {
        const rep = await confirmBox('Mavjud savollar bor', `Fayldan ${tests.length} ta test${quiz.length ? ` va ${quiz.length} ta viktorina` : ''} savoli olindi. Eskilarini almashtiraymi?`, { ok: 'Almashtirish', cancel: "Oxiriga qo'shish", icon: '📥' });
        if (rep) { ED.tests = tests; ED.quiz = quiz.length ? quiz : ED.quiz; } else { ED.tests.push(...tests); ED.quiz.push(...quiz); }
      } else { ED.tests = tests; ED.quiz = quiz; }
    };
    if (r.mode === 'parsed') { await add(r.tests, []); toast(`✓ Tayyor testlar aniqlandi: ${r.tests.length} ta savol`, 'ok'); }
    else {
      await add(r.tests, r.quiz);
      if (r.lectureHtml && (!ED.lecture || await confirmBox("Ma'ruza matnini yangilaymi?", 'Fayl matni darsning «Matn» ko\'rinishiga joylanadi.', { ok: 'Ha', icon: '📝' }))) ED.lecture = r.lectureHtml;
      const ti = $('[name="title"]'); if (!ti.value.trim() && r.title) ti.value = r.title;
      renderLecInfo();
      toast(`Matndan ${r.tests.length} ta test va ${r.quiz.length} ta viktorina savoli tuzildi — tekshirib chiqing`, 'ok');
    }
    edTab('tests'); markDirty();
  } catch (e) { toast(e.message, 'err'); }
  finally { if (drop.isConnected) drop.innerHTML = old; }
}
on('submit', {
  'save-topic': form => {
    const f = new FormData(form);
    const due = f.get('due');
    const body = {
      title: f.get('title'), grade: Number(f.get('grade')), num: Number(f.get('num')), quarter: Number(f.get('quarter')), type: f.get('type'), summary: f.get('summary'),
      lecture_url: f.get('lecture_url'), slides_url: f.get('slides_url'), video_url: f.get('video_url'), lecture_html: ED.lecture,
      test_time: Number(f.get('test_time')) || 0, due_at: due ? new Date(due).getTime() : null,
      shuffle: f.has('shuffle'), show_answers: f.has('show_answers'), published: f.has('published'),
      tests: ED.tests.filter(q => q.text.trim() || q.options.some(o => o.trim())), quiz: ED.quiz.filter(q => q.text.trim() || q.options.some(o => o.trim()))
    };
    busy(form.querySelector('.savebar .btn.primary'), async () => {
      if (ED.id) await PUT(`/api/t/topics/${ED.id}`, body);
      else { const r = await POST('/api/t/topics', body); ED.id = r.id; }
      ED.dirty = false; toast(`«${body.title}» saqlandi`, 'ok');
      ss.set('t-grade', body.grade);
      go(`#/t/topic/${ED.id}`);
    });
  }
});

/* ====================== ANALYSIS ====================== */
route('/t/analysis/:id', async ({ id }, q, alive) => {
  if (!needTeacher()) return;
  const page = shell('course'); page.innerHTML = loader();
  const [d, classes] = await Promise.all([GET(`/api/t/topics/${encodeURIComponent(id)}/analysis${q.class ? `?class_id=${encodeURIComponent(q.class)}` : ''}`), GET('/api/t/classes')]);
  if (!alive()) return;
  const maxD = Math.max(1, ...d.dist);
  page.innerHTML = `
    <div class="page-head"><div><a class="small" href="#/t/topic/${d.topic.id}">← Darsga</a><div class="kicker" style="margin-top:8px">${d.topic.grade}-sinf · ${d.topic.num}-dars · test tahlili</div><h1>${esc(d.topic.title)}</h1></div>
      <select style="width:auto" data-change="an-class" data-id="${d.topic.id}"><option value="">Barcha sinflar</option>${classes.filter(c => c.grade === d.topic.grade).map(c => `<option value="${c.id}" ${String(c.id) === q.class ? 'selected' : ''}>${clsName(c)}</option>`).join('')}</select></div>
    ${!d.students ? empty('📊', "Hali natijalar yo'q", "O'quvchilar testni topshirgach, bu yerda har bir savol bo'yicha tahlil paydo bo'ladi.") : `
    <div class="grid cols-3">
      <div class="glass stat c-violet"><span class="ic">👥</span><b>${d.students}</b><span>o'quvchi topshirgan</span></div>
      <div class="glass stat ${scoreCls(d.avg)}"><span class="ic">⭐</span><b>${fmtScore(d.avg)}</b><span>o'rtacha baho</span></div>
      <div class="glass pad"><b class="small">Baholar taqsimoti</b><div class="cols-chart" style="height:90px;margin-top:8px">${d.dist.map((n, i) => `<div><b>${n || ''}</b><i style="height:${n / maxD * 100}%;${i < 5 ? 'background:var(--red)' : i < 8 ? 'background:var(--amber)' : ''}"></i><small>${i}</small></div>`).join('')}</div></div>
    </div>
    <h2 style="margin:24px 0 12px;font-size:20px">Savollar — eng qiyinidan boshlab</h2>
    <div class="stack">${d.questions.map(x => { const pct = Math.round(x.ok / x.n * 100); return `<div class="glass pad">
      <div class="row between top nowrap"><b style="font-size:15.5px">${esc(x.text)}</b><span class="pill ${pct >= 70 ? 'c-green' : pct >= 40 ? 'c-amber' : 'c-red'}" style="font-size:13px">${pct}% to'g'ri</span></div>
      <div style="margin-top:10px">${x.options.map((o, j) => `<div class="hbar ${j === x.answer ? 'ok' : ''}"><b class="mono ${j === x.answer ? 'c-green' : 'muted'}">${letter(j)}</b><div><div class="small" style="margin-bottom:3px">${esc(o)}${j === x.answer ? ' <span class="c-green">✓</span>' : ''}</div><div class="bar"><i style="width:${x.picks[j] / x.n * 100}%"></i></div></div><span class="small mono">${x.picks[j]}</span></div>`).join('')}
      ${x.skipped ? `<p class="tiny muted" style="margin-top:6px">${x.skipped} o'quvchi javob bermagan</p>` : ''}</div></div>`; }).join('')}</div>`}`;
});
on('change', { 'an-class': el => go(`#/t/analysis/${el.dataset.id}${el.value ? '?class=' + el.value : ''}`) });

/* ====================== CLASSES ====================== */
route('/t/classes', async (_p, _q, alive) => {
  if (!needTeacher()) return;
  const page = shell('classes'); page.innerHTML = loader();
  const list = await GET('/api/t/classes'); if (!alive()) return;
  page.innerHTML = `
    <div class="page-head"><div><div class="kicker">Boshqaruv</div><h1>Sinflar</h1><p>Sinfni tanlab, o'quvchilarni qo'shing va jurnalini ko'ring</p></div></div>
    <div class="grid cols-4">
      ${list.map(c => `<a class="glass class-card" href="#/t/class/${c.id}"><div class="big">${c.grade}-${esc(c.letter)}</div>
        <div class="meta"><div><b>${c.students}</b>o'quvchi</div><div><b>${c.topics}</b>dars</div><div><b class="${scoreCls(c.avg)}">${fmtScore(c.avg)}</b>o'rtacha</div></div></a>`).join('')}
      <form class="glass pad" data-submit="new-class"><b>➕ Yangi sinf</b>
        <div class="grid cols-2" style="gap:8px;margin-top:12px"><label class="field"><span>Sinf</span>${gradeSel(10)}</label><label class="field"><span>Harfi</span><input name="letter" required maxlength="3" placeholder="A" style="text-transform:uppercase"></label></div>
        <button class="btn primary block">Yaratish</button></form>
    </div>`;
});
on('submit', {
  'new-class': form => busy(form.querySelector('.btn'), async () => {
    const f = Object.fromEntries(new FormData(form));
    const r = await POST('/api/t/classes', { grade: Number(f.grade), letter: f.letter });
    toast(`${f.grade}-${f.letter.toUpperCase()} sinfi yaratildi`, 'ok'); go(`#/t/class/${r.id}`);
  })
});

route('/t/class/:id', async ({ id }, q, alive) => {
  if (!needTeacher()) return;
  const page = shell('classes'); page.innerHTML = loader();
  const tab = q.tab === 'journal' ? 'journal' : 'students';
  const [classes, students] = await Promise.all([GET('/api/t/classes'), GET(`/api/t/students?class_id=${encodeURIComponent(id)}`)]);
  if (!alive()) return;
  const c = classes.find(x => String(x.id) === String(id));
  if (!c) { page.innerHTML = empty('🏫', 'Sinf topilmadi', '', '<a class="btn" href="#/t/classes">← Sinflar</a>'); return; }
  const head = `<div class="page-head"><div><a class="small" href="#/t/classes">← Sinflar</a><div class="kicker" style="margin-top:8px">${c.students} o'quvchi · ${c.topics} dars</div><h1>${c.grade}-${esc(c.letter)} sinf</h1></div>
    <div class="row"><div class="seg"><a href="#/t/class/${c.id}" class="${tab === 'students' ? 'on' : ''}">👥 O'quvchilar</a><a href="#/t/class/${c.id}?tab=journal" class="${tab === 'journal' ? 'on' : ''}">🗂 Jurnal</a></div>
    ${c.students ? '' : `<button class="btn danger" data-act="del-class" data-id="${c.id}">🗑 Sinfni o'chirish</button>`}</div></div>`;
  if (tab === 'journal') {
    const g = await GET(`/api/t/gradebook?class_id=${c.id}`); if (!alive()) return;
    const m = g.matrix;
    const cell = new Map(g.rows.map(r => [`${r.user_id}:${r.topic_id}`, r]));
    page.innerHTML = head + (!m.students.length || !m.topics.length ? empty('🗂', "Jurnal bo'sh", "Sinfda o'quvchilar yoki testli darslar yo'q.") : `
      <div class="glass pad"><div class="row between" style="margin-bottom:12px"><span class="small muted">Katakchani bosing — javoblar, qayta topshirish ruxsati</span><button class="btn sm" data-act="matrix-csv">⬇ Excel (CSV)</button></div>
      <div class="tbl-wrap"><table class="tbl matrix" id="matrix"><thead><tr><th>O'quvchi</th>${m.topics.map(t => `<th title="${esc(t.title)}">${t.num}-dars</th>`).join('')}<th>O'rtacha</th></tr></thead><tbody>
      ${m.students.map(s => { const vals = m.topics.map(t => cell.get(`${s.id}:${t.id}`)); const sc = vals.filter(Boolean).map(x => x.score); const a = sc.length ? sc.reduce((x, y) => x + y, 0) / sc.length : null;
        return `<tr><td><b>${esc(s.name)}</b></td>${vals.map(x => `<td>${x ? `<button class="btn ghost sm score ${scoreCls(x.score)}" data-act="review" data-id="${x.id}">${fmtScore(x.score)}${x.retake ? '🔄' : ''}</button>` : '<span class="faint">·</span>'}</td>`).join('')}<td><b class="score ${scoreCls(a)}">${fmtScore(a)}</b></td></tr>`; }).join('')}
      <tr><td class="muted"><b>Sinf o'rtachasi</b></td>${m.topics.map(t => { const v = m.students.map(s => cell.get(`${s.id}:${t.id}`)).filter(Boolean).map(x => x.score); return `<td><b class="mono">${v.length ? fmtScore(v.reduce((a, b) => a + b, 0) / v.length) : '—'}</b></td>`; }).join('')}<td></td></tr>
      </tbody></table></div></div>`);
    app._matrix = { c, m, cell };
    return;
  }
  page.innerHTML = head + `
    <div class="grid cols-2">
      <form class="glass pad" data-submit="add-student" data-class="${c.id}"><b>➕ Bitta o'quvchi</b>
        <label class="field" style="margin-top:12px"><span>F.I.Sh</span><input name="name" required minlength="3" maxlength="80" placeholder="Masalan: Karimov Sardor"></label>
        <label class="field"><span>Login (bo'sh qoldirsangiz — avtomatik)</span><input name="login" maxlength="32" pattern="[A-Za-z0-9._\\-]{3,}" placeholder="sardor${c.grade}${esc(c.letter.toLowerCase())}"></label>
        <button class="btn primary">Qo'shish</button><span class="tiny muted" style="margin-left:10px">Parol avtomatik yaratiladi</span></form>
      <form class="glass pad" data-submit="bulk-students" data-class="${c.id}"><b>📋 Ro'yxatdan ommaviy qo'shish</b>
        <label class="field" style="margin-top:12px"><span>Har qatorda bitta F.I.Sh (Excel'dan nusxalash mumkin)</span><textarea name="names" rows="4" required placeholder="Karimov Sardor&#10;Rahimova Nilufar&#10;Toshmatov Jasur"></textarea></label>
        <button class="btn primary">Hammasini qo'shish</button></form>
    </div>
    <div class="glass pad" style="margin-top:16px">
      <div class="row between" style="margin-bottom:12px"><b>O'quvchilar (${students.length})</b><div class="row"><input type="search" placeholder="🔍 Qidirish…" style="width:220px" data-input="stu-search"><button class="btn sm" data-act="stu-csv" data-class="${c.id}">⬇ CSV</button></div></div>
      ${students.length ? `<div class="tbl-wrap"><table class="tbl" id="stuTable"><thead><tr><th>F.I.Sh</th><th>Login</th><th>O'rtacha</th><th>Testlar</th><th>Oxirgi faollik</th><th>Holat</th><th></th></tr></thead><tbody>
        ${students.map(s => `<tr data-name="${esc(s.name.toLowerCase())} ${esc(s.login.toLowerCase())}"><td><button class="btn ghost sm" style="padding-left:0" data-act="stu-profile" data-id="${s.id}"><span class="ava" style="width:28px;height:28px;font-size:11px">${esc(initials(s.name))}</span><b>${esc(s.name)}</b></button></td>
          <td><code>${esc(s.login)}</code></td><td><b class="score ${scoreCls(s.avg)}">${fmtScore(s.avg)}</b></td><td class="mono">${s.tests}</td><td class="small muted">${timeAgo(s.last_seen)}</td>
          <td>${s.active ? '<span class="pill c-green">Faol</span>' : '<span class="pill c-red">Bloklangan</span>'}</td>
          <td><div class="acts"><button class="btn ghost sq sm" title="Yangi parol" data-act="stu-reset" data-id="${s.id}">🔑</button><button class="btn ghost sq sm" title="Tahrirlash" data-act="stu-edit" data-id="${s.id}">✏️</button><button class="btn ghost sq sm" title="${s.active ? 'Bloklash' : 'Blokdan chiqarish'}" data-act="stu-block" data-id="${s.id}" data-active="${s.active}">${s.active ? '⛔' : '✅'}</button><button class="btn ghost sq sm" title="O'chirish" data-act="stu-del" data-id="${s.id}">🗑</button></div></td></tr>`).join('')}
      </tbody></table></div>` : empty('👥', "Sinfda hali o'quvchi yo'q", "Yuqoridagi formalar orqali qo'shing.")}
    </div>`;
  app._students = { c, students, classes };
});
function reloadPage() { const h = getHash().replace(/[?&]_=\d+/, ''); go(h + (h.includes('?') ? '&' : '?') + '_=' + Date.now()); }
on('input', { 'stu-search': el => { const q = el.value.trim().toLowerCase(); $$('#stuTable tbody tr').forEach(r => r.classList.toggle('hidden', !!q && !r.dataset.name.includes(q))); } });
on('submit', {
  'add-student': form => busy(form.querySelector('.btn'), async () => {
    const f = Object.fromEntries(new FormData(form));
    const r = await POST('/api/t/students', { name: f.name, classId: Number(form.dataset.class), login: f.login.trim() || undefined });
    reloadPage(); setTimeout(() => showCredentials([r], "O'quvchi qo'shildi"), 250);
  }),
  'bulk-students': form => busy(form.querySelector('.btn'), async () => {
    const names = new FormData(form).get('names').split('\n').map(s => s.trim()).filter(Boolean);
    const r = await POST('/api/t/students/bulk', { classId: Number(form.dataset.class), names });
    reloadPage(); setTimeout(() => showCredentials(r, `${r.length} ta o'quvchi qo'shildi`), 250);
  }),
  'edit-student': form => busy(form.querySelector('.btn.primary'), async () => {
    const f = Object.fromEntries(new FormData(form));
    await PATCH(`/api/t/students/${form.dataset.id}`, { name: f.name, login: f.login, classId: Number(f.classId) });
    closeModal(); toast('Saqlandi', 'ok'); reloadPage();
  })
});
act({
  'del-class': async el => { if (!await confirmBox("Sinfni o'chirasizmi?", '', { ok: "O'chirish", danger: true })) return; busy(el, async () => { await DEL(`/api/t/classes/${el.dataset.id}`); toast("Sinf o'chirildi", 'ok'); go('#/t/classes'); }); },
  'stu-reset': async el => {
    if (!await confirmBox('Yangi parol yaratilsinmi?', "Eski parol ishlamay qoladi va o'quvchi barcha qurilmalardan chiqariladi.", { ok: 'Yaratish', icon: '🔑' })) return;
    busy(el, async () => { const r = await POST(`/api/t/students/${el.dataset.id}/reset-password`); showCredentials([{ ...r, cls: clsName(app._students?.c) }], 'Yangi parol'); });
  },
  'stu-block': el => busy(el, async () => { const act = el.dataset.active !== '1'; await PATCH(`/api/t/students/${el.dataset.id}`, { active: act }); toast(act ? 'Blokdan chiqarildi' : "O'quvchi bloklandi va tizimdan chiqarildi", 'ok'); reloadPage(); }),
  'stu-del': async el => {
    const s = app._students?.students.find(x => String(x.id) === el.dataset.id);
    if (!await confirmBox(`${s?.name || "O'quvchi"}ni o'chirasizmi?`, "Uning barcha natijalari ham o'chiriladi. Bu amalni ortga qaytarib bo'lmaydi.", { ok: "O'chirish", danger: true })) return;
    busy(el, async () => { await DEL(`/api/t/students/${el.dataset.id}`); toast("O'quvchi o'chirildi", 'ok'); reloadPage(); });
  },
  'stu-edit': el => {
    const s = app._students.students.find(x => String(x.id) === el.dataset.id); if (!s) return;
    modal(`${modalHead("O'quvchini tahrirlash")}<form data-submit="edit-student" data-id="${s.id}">
      <label class="field"><span>F.I.Sh</span><input name="name" required minlength="3" maxlength="80" value="${esc(s.name)}"></label>
      <label class="field"><span>Login</span><input name="login" required minlength="3" maxlength="32" pattern="[A-Za-z0-9._\\-]+" value="${esc(s.login)}"></label>
      <label class="field"><span>Sinf (boshqa sinfga o'tkazish)</span><select name="classId">${app._students.classes.map(c => `<option value="${c.id}" ${c.id === s.class_id ? 'selected' : ''}>${clsName(c)}</option>`).join('')}</select></label>
      <div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Bekor qilish</button><button class="btn primary">Saqlash</button></div></form>`);
  },
  'stu-profile': el => busy(null, async () => {
    const d = await GET(`/api/t/students/${el.dataset.id}`); const s = d.summary;
    modal(`${modalHead(d.name, `@${d.login} · ${clsName(d.cls)}`)}
      <div class="hero-stats" style="margin-bottom:16px"><div><b class="c-violet">${s.level}</b><small>daraja · ${s.xp} XP</small></div><div><b class="${scoreCls(s.avg)}">${fmtScore(s.avg)}</b><small>o'rtacha</small></div><div><b>${s.testsDone}</b><small>test</small></div><div><b>${s.materials}</b><small>material</small></div><div><b>${s.streak}🔥</b><small>seriya</small></div></div>
      <div class="row" style="gap:6px;margin-bottom:14px">${s.badges.filter(b => b.earned).map(b => `<span class="pill" title="${esc(b.desc)}">${b.icon} ${esc(b.name)}</span>`).join('') || '<span class="small muted">Hali yutuqlar yo\'q</span>'}</div>
      ${d.results.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Dars</th><th>Natija</th><th>Sana</th><th></th></tr></thead><tbody>${d.results.map(r => `<tr><td>${r.num}. ${esc(r.title)}</td><td><b class="score ${scoreCls(r.score)}">${fmtScore(r.score)}</b> <span class="tiny muted">${r.correct}/${r.total}</span></td><td class="small">${fmtDate(r.finished_at)}</td><td><button class="btn sm" data-act="review" data-id="${r.id}">🔎</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Hali test topshirmagan.</p>'}`, { wide: true });
  }),
  'stu-csv': () => {
    const { c, students } = app._students;
    download(`${c.grade}-${c.letter}_oquvchilar.csv`, toCSV([['F.I.Sh', 'Login', "O'rtacha baho", 'Testlar', 'Holat'], ...students.map(s => [s.name, s.login, s.avg == null ? '' : fmtScore(s.avg).replace('.', ','), s.tests, s.active ? 'Faol' : 'Bloklangan'])]), 'text/csv;charset=utf-8');
  },
  'matrix-csv': () => {
    const { c, m, cell } = app._matrix;
    download(`${c.grade}-${c.letter}_jurnal.csv`, toCSV([["O'quvchi", ...m.topics.map(t => `${t.num}. ${t.title}`), "O'rtacha"], ...m.students.map(s => { const v = m.topics.map(t => cell.get(`${s.id}:${t.id}`)?.score); const sc = v.filter(x => x != null); return [s.name, ...v.map(x => x == null ? '' : String(x).replace('.', ',')), sc.length ? fmtScore(sc.reduce((a, b) => a + b, 0) / sc.length).replace('.', ',') : '']; })]), 'text/csv;charset=utf-8');
  },
  review: el => busy(null, async () => {
    const d = await GET(`/api/t/attempts/${el.dataset.id}`); const r = d.result;
    const row = { user_id: d.userId, topic_id: d.topicId, retake: d.retake };
    modal(`${modalHead(d.name, `${d.num}-dars · ${d.title}`)}
      <div class="hero-stats" style="margin-bottom:14px"><div><b class="${scoreCls(r.score)}">${fmtScore(r.score)}</b><small>ball</small></div><div><b>${r.correct}/${r.total}</b><small>to'g'ri</small></div><div><b>${fmtDur(r.duration)}</b><small>vaqt</small></div><div><b class="tiny">${fmtDate(r.finishedAt)}</b><small>${r.auto ? 'avtomatik yakunlangan' : 'topshirilgan'}</small></div></div>
      ${row ? `<div class="row" style="margin-bottom:14px"><button class="btn ${row.retake ? 'primary' : ''}" data-act="retake" data-user="${row.user_id}" data-topic="${row.topic_id}" data-allow="${row.retake ? 0 : 1}">${row.retake ? "✓ Qayta topshirishga ruxsat berilgan (bekor qilish)" : '🔄 Qayta topshirishga ruxsat berish'}</button><button class="btn danger" data-act="del-attempt" data-id="${el.dataset.id}">🗑 Natijani o'chirish</button></div>` : ''}
      <div class="stack" style="gap:10px">${d.review.map((q, i) => `<div class="pad-sm" style="border:1px solid var(--line);border-radius:14px"><div class="row nowrap top" style="margin-bottom:8px"><span class="pill ${q.correct ? 'c-green' : 'c-red'}">${i + 1}</span><b>${esc(q.text)}</b></div>${q.options.map((o, j) => `<div class="opt static ${j === q.answer ? 'ok' : q.chosen === j ? 'bad' : ''}" style="padding:8px 12px;margin-bottom:6px"><span class="k">${letter(j)}</span><span class="grow">${esc(o)}</span>${q.chosen === j ? '<span class="pill">tanlagan</span>' : ''}</div>`).join('')}${q.chosen == null ? '<span class="small c-amber">Javob bermagan</span>' : ''}</div>`).join('')}</div>`, { wide: true });
  }),
  retake: el => busy(el, async () => { const allow = el.dataset.allow === '1'; await POST('/api/t/retake', { userId: Number(el.dataset.user), topicId: Number(el.dataset.topic), allow }); closeModal(); toast(allow ? "Ruxsat berildi — o'quvchi testni qayta topshira oladi" : 'Ruxsat bekor qilindi', 'ok'); reloadPage(); }),
  'del-attempt': async el => { if (!await confirmBox("Natijani o'chirasizmi?", "O'quvchi testni qaytadan topshira oladi (agar boshqa urinishlari bo'lmasa).", { ok: "O'chirish", danger: true })) return; busy(el, async () => { await DEL(`/api/t/attempts/${el.dataset.id}`); closeModal(); toast("Natija o'chirildi", 'ok'); reloadPage(); }); }
});

/* ====================== JOURNAL ====================== */
route('/t/journal', async (_p, q, alive) => {
  if (!needTeacher()) return;
  const page = shell('journal'); page.innerHTML = loader();
  const qs = new URLSearchParams(); if (q.class) qs.set('class_id', q.class); if (q.topic) qs.set('topic_id', q.topic);
  const [g, classes, topics] = await Promise.all([GET('/api/t/gradebook?' + qs), GET('/api/t/classes'), GET('/api/t/topics')]);
  if (!alive()) return;
  app._journal = g;
  const rows = g.rows, avg = rows.length ? rows.reduce((s, r) => s + r.score, 0) / rows.length : null;
  const cls = classes.find(c => String(c.id) === q.class);
  page.innerHTML = `
    <div class="page-head"><div><div class="kicker">10 ballik tizim · (to'g'ri ÷ jami) × 10</div><h1>Baholar jurnali</h1></div>
      <div class="row"><select style="width:auto" data-change="j-filter" data-k="class"><option value="">Barcha sinflar</option>${classes.map(c => `<option value="${c.id}" ${String(c.id) === q.class ? 'selected' : ''}>${clsName(c)}</option>`).join('')}</select>
      <select style="width:auto;max-width:280px" data-change="j-filter" data-k="topic"><option value="">Barcha darslar</option>${topics.filter(t => !cls || t.grade === cls.grade).map(t => `<option value="${t.id}" ${String(t.id) === q.topic ? 'selected' : ''}>${t.grade}-sinf · ${t.num}. ${esc(t.title)}</option>`).join('')}</select>
      <button class="btn" data-act="j-csv">⬇ CSV</button></div></div>
    <div class="grid cols-4">
      <div class="glass stat c-violet"><span class="ic">📝</span><b>${rows.length}</b><span>natija</span></div>
      <div class="glass stat ${scoreCls(avg)}"><span class="ic">⭐</span><b>${fmtScore(avg)}</b><span>o'rtacha</span></div>
      <div class="glass stat c-green"><span class="ic">🎯</span><b>${rows.filter(r => r.score >= 8).length}</b><span>8+ ball</span></div>
      <div class="glass stat c-red"><span class="ic">📉</span><b>${rows.filter(r => r.score < 5).length}</b><span>5 dan past</span></div>
    </div>
    <div class="glass pad" style="margin-top:16px">${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>O'quvchi</th><th>Sinf</th><th>Dars</th><th>To'g'ri</th><th>Baho</th><th>Vaqt</th><th>Sana</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${esc(r.name)}</b>${r.tries > 1 ? ` <span class="pill">${r.tries}-urinish</span>` : ''}${r.retake ? ' <span class="pill c-cyan">🔄 ruxsat</span>' : ''}</td><td>${r.grade ? `<span class="pill">${r.grade}-${esc(r.letter)}</span>` : '—'}</td><td class="small">${r.num}. ${esc(r.title)}</td><td class="mono">${r.correct}/${r.total}</td>
        <td><b class="score ${scoreCls(r.score)}">${fmtScore(r.score)}</b>${r.auto ? ' <span title="Vaqt tugashi bilan">⏱</span>' : ''}</td><td class="small">${fmtDur(Math.round((r.finished_at - r.started_at) / 1000))}</td><td class="small">${fmtDate(r.finished_at)}</td>
        <td><div class="acts"><button class="btn sm" data-act="review" data-id="${r.id}">🔎 Ko'rish</button></div></td></tr>`).join('')}</tbody></table></div>` : empty('📭', "Natijalar yo'q", "Tanlangan filtr bo'yicha natija topilmadi.")}</div>`;
});
on('change', { 'j-filter': el => { const p = new URLSearchParams(getHash().split('?')[1] || ''); p.delete('_'); el.value ? p.set(el.dataset.k, el.value) : p.delete(el.dataset.k); if (el.dataset.k === 'class') p.delete('topic'); go('#/t/journal?' + p); } });
act({ 'j-csv': () => { const rows = app._journal?.rows || []; if (!rows.length) return toast("Eksport uchun natija yo'q", 'warn'); download('baholar_jurnali.csv', toCSV([["O'quvchi", 'Sinf', 'Dars', "To'g'ri", 'Jami', 'Baho', 'Sana'], ...rows.map(r => [r.name, r.grade ? `${r.grade}-${r.letter}` : '', `${r.num}. ${r.title}`, r.correct, r.total, String(r.score).replace('.', ','), fmtDate(r.finished_at)])]), 'text/csv;charset=utf-8'); } });

/* ====================== NEWS ====================== */
route('/t/news', async (_p, _q, alive) => {
  if (!needTeacher()) return;
  const page = shell('news'); page.innerHTML = loader();
  const [list, classes] = await Promise.all([GET('/api/t/news'), GET('/api/t/classes')]); if (!alive()) return;
  const tgt = t => t === 'all' ? 'Hamma' : t.startsWith('g:') ? `${t.slice(2)}-sinflar` : clsName(classes.find(c => `c:${c.id}` === t)) + ' sinf';
  page.innerHTML = `
    <div class="page-head"><div><div class="kicker">Aloqa</div><h1>E'lonlar</h1><p>O'quvchilar e'lonni bosh sahifada va 🔔 belgisida ko'radi</p></div></div>
    <div class="grid cols-3">
      <form class="glass pad" data-submit="post-news"><b>✍️ Yangi e'lon</b>
        <label class="field" style="margin-top:12px"><span>Kimga</span><select name="target"><option value="all">Barcha o'quvchilar</option><optgroup label="Parallel">${GRADES.map(g => `<option value="g:${g}">${g}-sinflar</option>`).join('')}</optgroup><optgroup label="Sinf">${classes.map(c => `<option value="c:${c.id}">${clsName(c)}</option>`).join('')}</optgroup></select></label>
        <label class="field"><span>Matn</span><textarea name="text" rows="5" required minlength="2" maxlength="2000" placeholder="Masalan: Ertaga 3-dars bo'yicha nazorat testi bo'ladi!"></textarea></label>
        <label class="row" style="margin-bottom:14px"><span class="switch"><input type="checkbox" name="pinned"><i></i></span><span class="small">📌 Muhim (yuqorida turadi)</span></label>
        <button class="btn primary block">📢 E'lon qilish</button></form>
      <div class="span-2 stack">${list.length ? list.map(n => `<div class="glass pad" style="border-left:4px solid ${n.pinned ? 'var(--amber)' : 'var(--violet)'}"><div class="row between"><span class="row" style="gap:6px"><span class="pill c-violet">${esc(tgt(n.target))}</span>${n.pinned ? '<span class="pill c-amber">📌 Muhim</span>' : ''}<span class="tiny muted">${esc(n.author || '')} · ${fmtDate(n.created_at)}</span></span>
        <span class="row" style="gap:4px"><button class="btn ghost sq sm" data-act="pin-news" data-id="${n.id}" data-p="${n.pinned ? 0 : 1}" title="${n.pinned ? 'Mahkamlashni bekor qilish' : 'Mahkamlash'}">📌</button><button class="btn ghost sq sm" data-act="del-news" data-id="${n.id}" title="O'chirish">🗑</button></span></div><p style="white-space:pre-wrap;margin-top:8px">${esc(n.text)}</p></div>`).join('') : empty('📭', "Hali e'lonlar yo'q")}</div>
    </div>`;
});
on('submit', { 'post-news': form => busy(form.querySelector('.btn'), async () => { const f = Object.fromEntries(new FormData(form)); await POST('/api/t/news', { target: f.target, text: f.text, pinned: !!f.pinned }); toast("E'lon joylandi", 'ok'); reloadPage(); }) });
act({
  'pin-news': el => busy(el, async () => { await PATCH(`/api/t/news/${el.dataset.id}`, { pinned: el.dataset.p === '1' }); reloadPage(); }),
  'del-news': async el => { if (!await confirmBox("E'lonni o'chirasizmi?", '', { ok: "O'chirish", danger: true })) return; busy(el, async () => { await DEL(`/api/t/news/${el.dataset.id}`); reloadPage(); }); }
});

/* ====================== SETTINGS ====================== */
route('/t/settings', async (_p, _q, alive) => {
  if (!needTeacher()) return;
  const page = shell(''); page.innerHTML = loader();
  const isAdmin = app.me.role === 'admin';
  const teachers = isAdmin ? await GET('/api/t/teachers') : [];
  if (!alive()) return;
  page.innerHTML = `
    <div class="page-head"><div><div class="kicker">Sozlamalar</div><h1>Portal sozlamalari</h1></div></div>
    <div class="grid cols-2">
      <div class="glass pad"><b>👤 Mening hisobim</b><p class="muted small" style="margin:6px 0 14px">${esc(app.me.name)} · @${esc(app.me.login)} · ${isAdmin ? 'Administrator' : "O'qituvchi"}</p><button class="btn" data-act="change-pw">🔑 Parolni o'zgartirish</button></div>
      ${isAdmin ? `<form class="glass pad" data-submit="school"><b>🏫 Maktab nomi</b><label class="field" style="margin-top:12px"><input name="school" required minlength="2" maxlength="80" value="${esc(app.school)}"></label><button class="btn primary">Saqlash</button></form>` : ''}
      <div class="glass pad"><b>💾 Darslarni ko'chirish</b><p class="muted small" style="margin:6px 0 14px">Barcha darslarni (savollari bilan) .json faylga yuklab oling yoki boshqa portaldan import qiling. Eski bir faylli portalning .json fayllari ham qabul qilinadi.</p>
        <div class="row"><button class="btn" data-act="export-topics">⬇ Barcha darslarni eksport</button><button class="btn" data-act="import-json">⬆ Import</button></div></div>
      ${LOCAL ? `<div class="glass pad"><b>🧪 Demo rejim</b><p class="muted small" style="margin:6px 0 14px">Bu sahifa — sinov versiyasi: ma'lumotlar faqat shu brauzerda saqlanadi va boshqa qurilmalarga o'tmaydi. Haqiqiy foydalanish uchun serverli versiyani joylang.</p><button class="btn danger" data-act="demo-reset">↺ Demo ma'lumotlarni qayta tiklash</button></div>` : ''}
      <div class="glass pad"><b>🛡 Xavfsizlik</b><ul class="small muted" style="margin:8px 0 0 18px;line-height:1.8"><li>Parollar bcrypt bilan shifrlangan — hech kim (hatto admin ham) ularni ko'ra olmaydi.</li><li>To'g'ri javoblar o'quvchi brauzeriga yuborilmaydi — baho serverda hisoblanadi.</li><li>Login urinishlari cheklangan, sessiyalar 7 kunda tugaydi.</li></ul></div>
    </div>
    ${isAdmin ? `<div class="glass pad" style="margin-top:16px"><div class="row between" style="margin-bottom:12px"><b>👩‍🏫 O'qituvchilar</b></div>
      <form class="row" data-submit="add-teacher" style="margin-bottom:14px"><input name="name" required minlength="2" maxlength="80" placeholder="Ism familiya" style="max-width:260px"><input name="login" required minlength="3" maxlength="32" pattern="[A-Za-z0-9._\\-]+" placeholder="login" style="max-width:180px"><button class="btn primary">+ Qo'shish</button></form>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ism</th><th>Login</th><th>Rol</th><th>Holat</th><th></th></tr></thead><tbody>${teachers.map(u => `<tr><td><b>${esc(u.name)}</b></td><td><code>${esc(u.login)}</code></td><td>${u.role === 'admin' ? '<span class="pill c-violet">Admin</span>' : "O'qituvchi"}</td><td>${u.active ? '<span class="pill c-green">Faol</span>' : '<span class="pill c-red">Bloklangan</span>'}</td>
        <td>${u.role === 'teacher' ? `<div class="acts"><button class="btn ghost sq sm" data-act="t-reset" data-id="${u.id}" title="Yangi parol">🔑</button><button class="btn ghost sq sm" data-act="t-block" data-id="${u.id}" data-active="${u.active}" title="${u.active ? 'Bloklash' : 'Ochish'}">${u.active ? '⛔' : '✅'}</button><button class="btn ghost sq sm" data-act="t-del" data-id="${u.id}" title="O'chirish">🗑</button></div>` : ''}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
});
on('submit', {
  school: form => busy(form.querySelector('.btn'), async () => { const r = await PUT('/api/t/settings', { school: new FormData(form).get('school') }); app.school = r.school; $('#root').dataset.shell = ''; toast('Saqlandi', 'ok'); reloadPage(); }),
  'add-teacher': form => busy(form.querySelector('.btn'), async () => { const f = Object.fromEntries(new FormData(form)); const r = await POST('/api/t/teachers', f); reloadPage(); setTimeout(() => showCredentials([{ ...r, cls: "O'qituvchi" }], "O'qituvchi qo'shildi"), 250); })
});
act({
  'demo-reset': async el => { if (!await confirmBox("Demo ma'lumotlar qayta tiklansinmi?", "Siz kiritgan barcha o'zgarishlar o'chadi va namunaviy ma'lumotlar qaytadi.", { ok: 'Tiklash', danger: true })) return; busy(el, async () => { await POST('/api/t/demo-reset'); app.me = null; $('#root').dataset.shell = ''; go('#/login'); }); },
  't-reset': async el => { if (!await confirmBox('Yangi parol yaratilsinmi?', '', { ok: 'Yaratish', icon: '🔑' })) return; busy(el, async () => { const r = await POST(`/api/t/teachers/${el.dataset.id}/reset-password`); showCredentials([{ ...r, cls: "O'qituvchi" }], 'Yangi parol'); }); },
  't-block': el => busy(el, async () => { await PATCH(`/api/t/teachers/${el.dataset.id}`, { active: el.dataset.active !== '1' }); reloadPage(); }),
  't-del': async el => { if (!await confirmBox("O'qituvchini o'chirasizmi?", '', { ok: "O'chirish", danger: true })) return; busy(el, async () => { await DEL(`/api/t/teachers/${el.dataset.id}`); reloadPage(); }); }
});
