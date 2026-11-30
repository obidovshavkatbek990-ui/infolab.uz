import {
  app, esc, pad, letter, firstName, initials, scoreCls, fmtScore, fmtDate, fmtDur, timeAgo, today, greeting, debounce,
  $, $$, act, on, route, onLeave, setHash, GET, POST, PUT, busy, toast, confirmBox, confetti, empty, loader, embed, go
} from './core.js';
import { shell, setUnread } from './shell.js';

const needStudent = () => { if (!app.me) { go('#/login'); return false; } if (app.me.role !== 'student') { go('#/t/home'); return false; } return true; };
const noClass = () => empty('🏫', "Siz hali sinfga biriktirilmagansiz", "O'qituvchingizdan sizni sinfga qo'shishini so'rang.");
const STEP_META = {
  lecture: { ic: '📘', t: "Ma'ruza", s: "Asosiy nazariya" },
  slides: { ic: '📊', t: 'Taqdimot', s: 'Slaydlar' },
  video: { ic: '🎬', t: 'Video dars', s: "Ko'rib chiqing" },
  quiz: { ic: '🎮', t: 'Viktorina', s: 'Mashq o\'yini' },
  test: { ic: '📝', t: 'Test', s: '10 ballik baholash' }
};

/* ====================== HOME ====================== */
route('/s/home', async (_p, _q, alive) => {
  if (!needStudent()) return;
  const page = shell('home'); page.innerHTML = loader();
  const d = await GET('/api/s/overview'); if (!alive()) return;
  setUnread(d.unread);
  const s = d.summary;
  if (!d.cls) { page.innerHTML = noClass(); return; }
  const coursePct = d.course.topics ? Math.round((d.course.seen + d.course.testsDone) / (d.course.topics + d.course.tests) * 100) : 0;
  page.innerHTML = `
    <section class="glass hero">
      <div class="ring" style="--p:${s.pct}"><div><small>DARAJA</small><b>${s.level}</b></div></div>
      <div>
        <div class="kicker">${esc(today())} · ${d.cls.grade}-${esc(d.cls.letter)} sinf</div>
        <h1 style="margin:6px 0">${esc(greeting())}, ${esc(firstName(app.me.name))}!</h1>
        <p class="muted small">Keyingi darajagacha <b>${s.to - s.xp} XP</b> qoldi</p>
        <div class="bar thin" style="margin-top:10px;max-width:420px"><i style="width:${s.pct}%"></i></div>
      </div>
      <div class="hero-stats">
        <div><b class="c-violet">${s.xp}</b><small>XP</small></div>
        <div><b class="c-amber">${s.streak}🔥</b><small>kunlik seriya</small></div>
        <div><b class="${scoreCls(s.avg)}">${fmtScore(s.avg)}</b><small>o'rtacha baho</small></div>
        <div><b class="c-cyan">${d.rank ? d.rank + '/' + d.classSize : '—'}</b><small>sinfda o'rin</small></div>
      </div>
    </section>

    <div class="grid cols-3" style="margin-top:16px">
      <div class="span-2 stack">
        ${d.next ? `<a class="cta" href="#/s/lesson/${d.next.id}"><span class="em">🚀</span><div class="grow"><small>Keyingi qadam · ${d.next.num}-dars</small><h3 style="font-size:19px;margin-top:2px">${esc(d.next.title)}</h3></div><b>Davom etish →</b></a>`
      : `<div class="glass pad center"><div style="font-size:34px">🎉</div><h3>Barcha darslar tugallangan!</h3><p class="muted small">Yangi mavzular qo'shilganda shu yerda paydo bo'ladi.</p></div>`}
        <div class="glass pad">
          <div class="row between"><b>📈 Kurs bo'yicha o'zlashtirish</b><b class="mono c-cyan">${coursePct}%</b></div>
          <div class="bar" style="margin:12px 0 14px"><i style="width:${coursePct}%"></i></div>
          <div class="grid cols-2" style="gap:10px">
            <div class="small"><span class="muted">O'rganilgan mavzular</span><br><b class="mono">${d.course.seen} / ${d.course.topics}</b></div>
            <div class="small"><span class="muted">Topshirilgan testlar</span><br><b class="mono">${d.course.testsDone} / ${d.course.tests}</b></div>
          </div>
        </div>
      </div>
      <div class="glass pad">
        <b>⏰ Yaqinlashayotgan muddatlar</b>
        <div class="list" style="margin-top:8px">${d.deadlines.length ? d.deadlines.map(t => `<a class="li" href="#/s/lesson/${t.id}"><div class="grow"><b>${esc(t.title)}</b><small>${t.num}-dars testi</small></div><span class="pill c-amber">${fmtDate(t.due_at)}</span></a>`).join('') : `<p class="muted small" style="padding:12px 0">Muddatli testlar yo'q 👌</p>`}</div>
      </div>
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="glass pad">
        <div class="row between"><b>📢 E'lonlar</b><a class="small" href="#/s/news">Barchasi →</a></div>
        <div class="list" style="margin-top:6px">${d.news.length ? d.news.map(n => `<div class="li"><div class="grow"><small>${n.pinned ? '📌 ' : ''}${timeAgo(n.created_at)}</small><div style="white-space:pre-wrap;font-size:14px">${esc(n.text)}</div></div></div>`).join('') : `<p class="muted small" style="padding:12px 0">Hozircha e'lonlar yo'q</p>`}</div>
      </div>
      <div class="glass pad">
        <div class="row between"><b>🕒 So'nggi natijalar</b><a class="small" href="#/s/results">Barchasi →</a></div>
        <div class="list" style="margin-top:6px">${d.recent.length ? d.recent.map(r => `<div class="li"><div class="grow"><b>${esc(r.title)}</b><small>${r.correct}/${r.total} to'g'ri · ${timeAgo(r.finished_at)}</small></div><span class="score ${scoreCls(r.score)}">${fmtScore(r.score)}</span></div>`).join('') : `<p class="muted small" style="padding:12px 0">Birinchi testingizni topshiring 💪</p>`}</div>
      </div>
    </div>

    <div class="glass pad" style="margin-top:16px">
      <div class="row between" style="margin-bottom:12px"><b>🎖 Yutuqlar</b><a class="small" href="#/s/profile">Profil →</a></div>
      <div class="badges">${s.badges.map(b => `<div class="badge-card ${b.earned ? '' : 'off'}" title="${esc(b.desc)}"><span class="em">${b.icon}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div>
    </div>`;
});

/* ====================== COURSE PATH ====================== */
route('/s/path', async (_p, _q, alive) => {
  if (!needStudent()) return;
  const page = shell('path'); page.innerHTML = loader();
  const d = await GET('/api/s/topics'); if (!alive()) return;
  if (!d.cls) { page.innerHTML = noClass(); return; }
  const head = `<div class="page-head"><div><div class="kicker">${d.cls.grade}-sinf · Informatika va AT</div><h1>O'quv yo'li</h1><p>Darslarni ketma-ket o'ting: har bir bosqich sizga XP beradi.</p></div>
    <input type="search" placeholder="🔍 Mavzu qidirish…" style="max-width:280px" data-input="path-search"></div>`;
  if (!d.topics.length) { page.innerHTML = head + empty('📭', "Hozircha darslar yo'q", "O'qituvchi mavzularni qo'shganda shu yerda ko'rinadi."); return; }
  const node = (t, i) => {
    const mats = ['lecture', 'slides', 'video'].filter(k => t['has_' + k]);
    const seen = t.seen.filter(x => mats.includes(x)).length;
    const st = t.score != null ? 'done' : t.seen.length ? 'progress' : 'new';
    const right = t.score != null ? `<span class="score ${scoreCls(t.score)}" style="font-size:20px">${fmtScore(t.score)}</span><div class="tiny muted">ball</div>`
      : t.tests ? `<span class="pill ${st === 'new' ? 'c-violet' : 'c-cyan'}">${st === 'new' ? '✨ Yangi' : '⏳ Jarayonda'}</span>` : `<span class="pill">${st === 'new' ? '✨ Yangi' : "👁 Ko'rilgan"}</span>`;
    return `<a class="glass node st-${st}" href="#/s/lesson/${t.id}" data-mark="${st === 'done' ? '✓' : t.num}" data-title="${esc(t.title.toLowerCase())}" style="animation-delay:${Math.min(i, 10) * 40}ms">
      <div><h3>${esc(t.title)}</h3>${t.summary ? `<p>${esc(t.summary)}</p>` : ''}
        <div class="meta"><span class="pill">${esc(t.type)}</span>${t.tests ? `<span class="pill">📝 ${t.tests} savol${t.test_time ? ` · ⏱ ${t.test_time} daq` : ''}</span>` : ''}${t.quiz ? '<span class="pill">🎮 viktorina</span>' : ''}${t.due_at && t.score == null ? `<span class="pill ${t.due_at < Date.now() ? 'c-red' : 'c-amber'}">⏰ ${fmtDate(t.due_at)}</span>` : ''}</div></div>
      <div class="side">${right}${mats.length ? `<div class="steps-dots" title="Materiallar: ${seen}/${mats.length}">${mats.map(m => `<i class="${t.seen.includes(m) ? 'on' : ''}"></i>`).join('')}</div>` : ''}</div>
    </a>`;
  };
  let i = 0;
  page.innerHTML = head + [1, 2, 3, 4].map(q => {
    const list = d.topics.filter(t => t.quarter === q); if (!list.length) return '';
    const done = list.filter(t => t.score != null).length;
    return `<section class="quarter"><div class="quarter-head"><h2>${q}-chorak</h2><span class="pill">${done}/${list.length}</span></div><div class="path">${list.map(t => node(t, i++)).join('')}</div></section>`;
  }).join('');
});
on('input', { 'path-search': el => { const q = el.value.trim().toLowerCase(); $$('.node').forEach(n => n.classList.toggle('hidden', !!q && !n.dataset.title.includes(q))); $$('.quarter').forEach(s => s.classList.toggle('hidden', !s.querySelector('.node:not(.hidden)'))); } });

/* ====================== LESSON ====================== */
let L = null; // current lesson state
route('/s/lesson/:id', async ({ id }, query, alive) => {
  if (!needStudent()) return;
  const page = shell('path'); page.innerHTML = loader();
  const t = await GET(`/api/s/topics/${encodeURIComponent(id)}`); if (!alive()) return;
  const has = { lecture: !!(t.lectureUrl || t.lectureHtml), slides: !!t.slidesUrl, video: !!t.videoUrl, quiz: t.quizCount > 0, test: t.test.total > 0 };
  const order = Object.keys(STEP_META);
  const step = order.includes(query.step) ? query.step : order.find(k => has[k] && (k === 'quiz' || k === 'test' || !t.seen.includes(k))) || order.find(k => has[k]) || 'lecture';
  L = { t, has, step, game: null };
  page.innerHTML = `
    <div class="page-head"><div><a class="small" href="#/s/path">← O'quv yo'li</a><div class="kicker" style="margin-top:8px">${t.grade}-sinf · ${t.num}-dars · ${t.quarter}-chorak</div><h1>${esc(t.title)}</h1>${t.summary ? `<p>${esc(t.summary)}</p>` : ''}</div><span class="pill c-violet">${esc(t.type)}</span></div>
    <div class="lesson">
      <section class="glass viewer" id="viewer"></section>
      <aside class="glass steps" id="steps"></aside>
    </div>`;
  renderSteps(); renderStep();
  onLeave(() => { stopGame(); L = null; });
});

function stepDone(k) {
  const t = L.t;
  if (k === 'test') return t.test.state === 'done' || (t.test.result && t.test.state !== 'active');
  if (k === 'quiz') return t.quizBest > 0;
  return t.seen.includes(k);
}
function renderSteps() {
  $('#steps').innerHTML = `<h4>Dars bosqichlari</h4>` + Object.entries(STEP_META).map(([k, m], i) => {
    const done = L.has[k] && stepDone(k);
    return `<button class="step ${L.step === k ? 'on' : ''} ${done ? 'ok' : ''} ${L.has[k] ? '' : 'off'}" data-act="lesson-step" data-k="${k}">
      <span class="n">${done ? '✓' : m.ic}</span><span><b>${i + 1}. ${m.t}</b><small>${L.has[k] ? (done ? 'Bajarildi' : m.s) : "Mavjud emas"}</small></span></button>`;
  }).join('');
}
function renderStep() {
  stopGame();
  const k = L.step, t = L.t, v = $('#viewer');
  setHash(`#/s/lesson/${t.id}?step=${k}`, true);
  if (!L.has[k]) { v.innerHTML = empty(STEP_META[k].ic, `${STEP_META[k].t} hali qo'shilmagan`, "O'qituvchi bu bosqich uchun material joylaganda shu yerda paydo bo'ladi.") + nextBar(); return; }
  if (k === 'quiz') return renderQuizIntro();
  if (k === 'test') return renderTestPanel();
  const url = { lecture: t.lectureUrl, slides: t.slidesUrl, video: t.videoUrl }[k];
  let body;
  if (k === 'lecture' && t.lectureHtml && url) body = `<div class="pad-sm" style="border-bottom:1px solid var(--line)"><div class="seg"><button class="on" data-act="lec-mode" data-m="doc">📄 Hujjat</button><button data-act="lec-mode" data-m="txt">📝 Matn</button></div></div><div class="viewer-body" id="lecDoc">${embed(url)}</div><div class="viewer-body hidden" id="lecTxt"><article class="reading">${t.lectureHtml}</article></div>`;
  else if (k === 'lecture' && t.lectureHtml) body = `<div class="viewer-body"><article class="reading">${t.lectureHtml}</article></div>`;
  else body = `<div class="viewer-body">${embed(url)}</div>`;
  const seen = t.seen.includes(k);
  v.innerHTML = body + `<div class="viewer-foot">
    ${seen ? `<span class="pill c-green">✓ O'rganilgan</span>` : `<button class="btn success" data-act="mark-seen" data-k="${k}">✓ O'rgandim <span class="pill" style="background:rgba(255,255,255,.2);border:0;color:#fff">+5 XP</span></button>`}
    ${nextBtn()}</div>`;
}
// lectureHtml is sanitised on the server (allow-list of formatting tags), so it can be rendered as HTML.
const nextKey = () => { const order = Object.keys(STEP_META); return order.slice(order.indexOf(L.step) + 1).find(k => L.has[k]); };
const nextBtn = () => { const n = nextKey(); return n ? `<button class="btn" data-act="lesson-step" data-k="${n}">Keyingi: ${STEP_META[n].t} →</button>` : `<a class="btn" href="#/s/path">O'quv yo'liga qaytish</a>`; };
const nextBar = () => `<div class="viewer-foot"><span></span>${nextBtn()}</div>`;

act({
  'lesson-step': el => { if (!L) return; L.step = el.dataset.k; renderSteps(); renderStep(); $('#viewer').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
  'lec-mode': el => { $$('[data-act="lec-mode"]').forEach(b => b.classList.toggle('on', b === el)); $('#lecDoc').classList.toggle('hidden', el.dataset.m !== 'doc'); $('#lecTxt').classList.toggle('hidden', el.dataset.m === 'doc'); },
  'mark-seen': el => busy(el, async () => {
    const r = await POST(`/api/s/topics/${L.t.id}/progress`, { item: el.dataset.k });
    L.t.seen.push(el.dataset.k);
    if (r.gained) toast(`+${r.gained} XP — zo'r!`, 'ok');
    renderSteps(); renderStep();
  })
});

/* ---------- Test panel inside the lesson ---------- */
function renderTestPanel() {
  const t = L.t, st = t.test, v = $('#viewer');
  const info = `<div class="hero-stats" style="justify-content:center;margin:18px 0"><div><b>${st.total}</b><small>savol</small></div><div><b>${st.timeLimit ? st.timeLimit + "'" : '∞'}</b><small>vaqt (daqiqa)</small></div><div><b>10</b><small>ballik tizim</small></div>${st.dueAt ? `<div><b class="tiny">${fmtDate(st.dueAt)}</b><small>muddat</small></div>` : ''}</div>`;
  let html;
  if (st.state === 'done') {
    const r = st.result;
    html = `<div class="ring xl" style="--p:${r.score * 10};--c:${r.score >= 8 ? 'var(--green)' : r.score >= 5 ? 'var(--amber)' : 'var(--red)'};margin:0 auto"><div><b>${fmtScore(r.score)}</b><small>/ 10 ball</small></div></div>
      <h2 style="margin-top:16px">Test topshirilgan</h2><p class="muted">${r.correct}/${r.total} to'g'ri · ${fmtDur(r.duration)} · ${fmtDate(r.finishedAt)}</p>
      <p class="tiny muted" style="margin-top:6px">Qayta topshirish uchun o'qituvchi ruxsati kerak.</p>
      <div class="row" style="justify-content:center;margin-top:18px"><a class="btn primary" href="#/s/result/${t.id}">🔎 Natijani batafsil ko'rish</a></div>`;
  } else if (st.state === 'closed') {
    html = `<div style="font-size:48px">🔒</div><h2>Muddat tugagan</h2><p class="muted">Bu testni topshirish muddati ${fmtDate(st.dueAt)} da tugagan. O'qituvchingizga murojaat qiling.</p>`;
  } else {
    const resume = st.state === 'active';
    html = `<div style="font-size:52px">📝</div><h2>${resume ? 'Test davom etmoqda' : 'Mavzu yuzasidan test'}</h2>
      <p class="muted">${resume ? "Siz testni boshlagansiz — javoblaringiz saqlangan. Davom eting!" : 'Har bir savolda bitta to\'g\'ri javob bor. Javoblar avtomatik saqlanadi.'}</p>
      ${st.retake ? `<div class="alert info" style="margin-top:14px">🔄 O'qituvchi qayta topshirishga ruxsat berdi. Oldingi baho: <b>${fmtScore(st.result?.score)}</b></div>` : ''}
      ${info}
      <ul class="small muted" style="text-align:left;max-width:440px;margin:0 auto 20px;padding-left:20px;line-height:1.8">
        <li>Savollar o'rtasida erkin o'tishingiz va belgilab qo'yishingiz mumkin.</li>
        ${st.timeLimit ? '<li>Vaqt tugagach, test saqlangan javoblar bilan avtomatik yakunlanadi.</li>' : ''}
        <li>Sahifa yopilib qolsa ham, qaytib kirib davom ettirasiz.</li></ul>
      <a class="btn primary lg" href="#/s/exam/${t.id}">${resume ? '▶ Davom ettirish' : '▶ Testni boshlash'}</a>`;
  }
  v.innerHTML = `<div class="viewer-body" style="justify-content:center"><div class="center pad" style="max-width:620px;margin:0 auto;width:100%">${html}</div></div>`;
}

/* ---------- Quiz game ---------- */
function stopGame() { if (L?.game) { clearInterval(L.game.timer); L.game = null; } }
function renderQuizIntro() {
  $('#viewer').innerHTML = `<div class="viewer-body" style="justify-content:center"><div class="game center">
    <div style="font-size:56px">🎮</div><h2 style="margin-bottom:6px">Bilimlar viktorinasi</h2>
    <p class="muted">${L.t.quizCount} ta savol · har biriga 20 soniya · tez javob = ko'proq ball 🔥</p>
    ${L.t.quizBest ? `<p style="margin-top:10px">🏅 Rekordingiz: <b class="mono">${L.t.quizBest}</b> ball</p>` : ''}
    <button class="btn primary lg" style="margin-top:20px" data-act="quiz-start">▶ O'yinni boshlash</button>
    <p class="tiny muted" style="margin-top:14px">Viktorina baholanmaydi — bu mashq. Lekin XP beradi!</p></div></div>`;
}
function drawQuizQuestion() {
  const g = L.game, q = g.questions[g.idx];
  g.left = g.seconds; g.locked = false;
  $('#viewer').innerHTML = `<div class="viewer-body"><div class="game">
    <div class="game-hud"><span>Savol <b>${g.idx + 1}</b>/${g.questions.length}</span><span>🔥 <b>${g.streak}</b></span><span>⭐ <b>${g.score}</b></span></div>
    <div class="timebar"><i id="qtime"></i></div>
    <h2>${esc(q.text)}</h2>
    <div class="answers">${q.options.map((o, i) => `<button class="answer" data-act="quiz-answer" data-i="${i}"><span class="k">${letter(i)}</span><span>${esc(o)}</span></button>`).join('')}</div>
    <div class="feedback" id="qfb"></div></div></div>`;
  clearInterval(g.timer);
  g.timer = setInterval(() => {
    if (!L?.game) return;
    g.left--; const bar = $('#qtime');
    if (bar) { bar.style.width = (g.left / g.seconds * 100) + '%'; bar.classList.toggle('low', g.left <= 5); }
    if (g.left <= 0) answerQuiz(-1);
  }, 1000);
}
async function answerQuiz(choice) {
  const g = L?.game; if (!g || g.locked) return;
  g.locked = true; clearInterval(g.timer);
  $$('.answer').forEach(b => b.disabled = true);
  let r;
  try { r = await POST(`/api/s/quiz/${g.sid}/answer`, { index: g.idx, choice }); }
  catch (e) { toast(e.message, 'err'); stopGame(); renderQuizIntro(); return; }
  if (L?.game !== g) return;
  $$('.answer').forEach((b, i) => { if (i === r.answer) b.classList.add('ok'); else if (i === choice) b.classList.add('bad'); });
  g.score = r.score; g.streak = r.streak;
  $('#qfb').innerHTML = r.ok ? `<span class="c-green">✓ To'g'ri! +${r.gained}${r.streak > 1 ? ` · 🔥 x${r.streak}` : ''}</span>` : choice < 0 ? `<span class="c-red">⏰ Vaqt tugadi</span>` : `<span class="c-red">✗ Noto'g'ri</span>`;
  setTimeout(() => {
    if (L?.game !== g) return;
    if (r.done) return endQuiz(r);
    g.idx++; drawQuizQuestion();
  }, 1300);
}
function endQuiz(r) {
  const ratio = r.correct / r.total, stars = ratio >= .9 ? 3 : ratio >= .6 ? 2 : r.correct ? 1 : 0;
  L.t.quizBest = r.best; stopGame(); renderSteps();
  $('#viewer').innerHTML = `<div class="viewer-body" style="justify-content:center"><div class="game center">
    <div style="font-size:42px;letter-spacing:8px">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
    <h2 style="margin:10px 0">${stars === 3 ? 'Ajoyib! Siz chempionsiz 🏆' : stars === 2 ? 'Yaxshi natija 👏' : "Yana urinib ko'ring 💪"}</h2>
    <div class="hero-stats" style="justify-content:center;margin:18px 0"><div><b>${r.correct}/${r.total}</b><small>to'g'ri</small></div><div><b>${r.score}</b><small>ball</small></div><div><b>${r.best}</b><small>rekord</small></div></div>
    ${r.record ? '<div class="alert ok">🎉 Yangi rekord!</div>' : ''}
    <div class="row" style="justify-content:center"><button class="btn" data-act="quiz-start">↺ Qayta o'ynash</button>${nextKey() ? `<button class="btn primary" data-act="lesson-step" data-k="${nextKey()}">Keyingi: ${STEP_META[nextKey()].t} →</button>` : ''}</div>
  </div></div>`;
  if (stars === 3) confetti();
}
act({
  'quiz-start': el => busy(el, async () => {
    const r = await POST(`/api/s/topics/${L.t.id}/quiz`);
    stopGame();
    L.game = { ...r, idx: 0, score: 0, streak: 0, timer: null, left: r.seconds, locked: false };
    drawQuizQuestion();
  }),
  'quiz-answer': el => answerQuiz(Number(el.dataset.i))
});

/* ====================== EXAM (full screen) ====================== */
route('/s/exam/:id', async ({ id }, _q, alive) => {
  if (!needStudent()) return;
  const page = shell('path'); page.innerHTML = loader();
  let d;
  try { d = await POST(`/api/s/topics/${encodeURIComponent(id)}/attempt`); }
  catch (e) { toast(e.message, 'err'); return go(`#/s/lesson/${id}?step=test`); }
  if (!alive()) return;
  const topic = await GET(`/api/s/topics/${encodeURIComponent(id)}`).catch(() => ({ title: 'Test' }));
  if (!alive()) return;
  const E = { id, attempt: d.attemptId, qs: d.questions, ans: { ...d.answers }, cur: 0, flags: new Set(), deadline: d.deadlineAt, offset: d.serverNow - Date.now(), finished: false };
  const firstEmpty = E.qs.findIndex(q => E.ans[q.i] === undefined); E.cur = firstEmpty < 0 ? 0 : firstEmpty;

  page.innerHTML = `<div class="exam"><div class="aurora-lite"></div>
    <div class="exam-top"><button class="btn sm" data-act="exam-exit">← Chiqish</button><h3>📝 ${esc(topic.title)}</h3>
      <span class="pill" id="exAnswered"></span><span class="saved" id="exSaved">✓ Saqlangan</span>
      ${E.deadline ? '<span class="clock" id="exClock">--:--</span>' : ''}
      <button class="btn success" data-act="exam-submit">✓ Yakunlash</button></div>
    <div class="exam-main"><div id="exQ"></div>
      <aside class="glass navgrid"><b>Savollar xaritasi</b><div class="cells" id="exCells"></div>
        <div class="legend"><span><i style="background:color-mix(in srgb,var(--violet) 30%,transparent);border-color:var(--violet)"></i>Javob berilgan</span><span><i style="background:var(--amber)"></i>Belgilangan (keyin qaytish)</span><span><i></i>Javobsiz</span></div>
        <p class="tiny muted">Klaviatura: A–D yoki 1–4 — javob, ← → — savollar.</p></aside></div></div>`;

  const save = debounce(async () => {
    const s = $('#exSaved'); if (s) s.textContent = '⏳ Saqlanmoqda…';
    try { await PUT(`/api/s/attempts/${E.attempt}`, { answers: E.ans }); if ($('#exSaved')) $('#exSaved').textContent = '✓ Saqlangan'; }
    catch (e) { if (e.status === 409) { E.finished = true; toast(e.message, 'warn'); go(`#/s/result/${E.id}`); } else if ($('#exSaved')) $('#exSaved').textContent = "⚠ Saqlanmadi — aloqani tekshiring"; }
  }, 700);

  const draw = () => {
    const q = E.qs[E.cur], n = E.qs.length, answered = Object.keys(E.ans).length;
    $('#exAnswered').textContent = `${answered}/${n} javob`;
    $('#exQ').innerHTML = `<div class="glass q-card" key="${E.cur}">
      <div class="row between"><span class="qno">SAVOL ${E.cur + 1} / ${n}</span><button class="btn sm ${E.flags.has(E.cur) ? 'primary' : ''}" data-act="exam-flag">${E.flags.has(E.cur) ? '🚩 Belgilangan' : '🏳 Belgilash'}</button></div>
      <h2>${esc(q.text)}</h2>
      ${q.options.map((o, k) => `<button class="opt ${E.ans[q.i] === k ? 'sel' : ''}" data-act="exam-pick" data-k="${k}"><span class="k">${letter(k)}</span><span>${esc(o)}</span></button>`).join('')}
      <div class="q-nav"><button class="btn" data-act="exam-go" data-d="-1" ${E.cur === 0 ? 'disabled' : ''}>← Oldingi</button>
        ${E.cur < n - 1 ? `<button class="btn primary" data-act="exam-go" data-d="1">Keyingi →</button>` : `<button class="btn success" data-act="exam-submit">✓ Testni yakunlash</button>`}</div></div>`;
    $('#exCells').innerHTML = E.qs.map((qq, i) => `<button class="cell ${E.ans[qq.i] !== undefined ? 'ans' : ''} ${i === E.cur ? 'cur' : ''} ${E.flags.has(i) ? 'flag' : ''}" data-act="exam-jump" data-i="${i}">${i + 1}</button>`).join('');
  };
  const status = (txt, cls = '') => { const el = $('#exSaved'); if (el) { el.textContent = txt; el.className = 'saved ' + cls; } };
  // Sends the test. On a network error during an automatic (time-up) submit it keeps retrying every 5 s,
  // instead of freezing at 00:00; if the server already closed the attempt it simply shows the result.
  const submit = async (auto) => {
    if (E.finished || E.sending) return;
    if (!auto) {
      const left = E.qs.length - Object.keys(E.ans).length;
      const ok = await confirmBox(left ? `${left} ta savol javobsiz qoldi` : 'Testni yakunlaysizmi?', left ? "Javobsiz savollar noto'g'ri hisoblanadi." : 'Yakunlangandan so\'ng javoblarni o\'zgartirib bo\'lmaydi.', { ok: 'Ha, yakunlash', icon: left ? '⚠️' : '✅' });
      if (!ok || E.finished || E.sending) return;
    }
    E.sending = true; E.lastTry = Date.now(); save.cancel();
    try {
      const r = await POST(`/api/s/attempts/${E.attempt}/submit`, { answers: E.ans, auto: !!auto });
      E.finished = true; clearInterval(E.timer);
      if (auto) toast('Vaqt tugadi — test avtomatik yakunlandi', 'warn');
      if (r.result.score >= 9) confetti();
      go(`#/s/result/${E.id}`);
    } catch (e) {
      if (e.status === 409) { E.finished = true; clearInterval(E.timer); toast(e.message, 'warn'); return go(`#/s/result/${E.id}`); }
      if (auto || E.timeUp) { status('⚠ Aloqa yo\'q — javoblar avtomatik qayta yuboriladi…', 'c-amber'); if (!E.warned) { E.warned = true; toast("Internet uzildi. Javoblaringiz saqlangan — aloqa tiklanishi bilan yuboriladi.", 'warn'); } }
      else toast(e.message, 'err');
    } finally { E.sending = false; }
  };
  E.submit = submit;
  if (E.deadline) {
    const tick = () => {
      const left = Math.max(0, Math.round((E.deadline - (Date.now() + E.offset)) / 1000));
      const c = $('#exClock'); if (c) { c.textContent = `⏱ ${pad(Math.floor(left / 60))}:${pad(left % 60)}`; c.classList.toggle('low', left <= 60); }
      if (left <= 0) {
        E.timeUp = true;
        if (!E.sending && !E.finished && (!E.lastTry || Date.now() - E.lastTry >= 5000)) submit(true);
      }
    };
    tick(); E.timer = setInterval(tick, 1000);
  }
  const keys = e => {
    if (document.querySelector('.scrim')) return;
    const k = e.key.toLowerCase(), idx = { a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3 }[k];
    if (idx !== undefined && E.qs[E.cur].options[idx] !== undefined) { pick(idx); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && E.cur < E.qs.length - 1) { E.cur++; draw(); }
    else if (e.key === 'ArrowLeft' && E.cur > 0) { E.cur--; draw(); }
  };
  const pick = k => { if (E.finished || E.sending || E.timeUp) return; E.ans[E.qs[E.cur].i] = k; draw(); save(); };
  const unload = e => { if (!E.finished) { flushKeepalive(); e.preventDefault(); e.returnValue = ''; } };
  const flushKeepalive = () => { try { fetch(`/api/s/attempts/${E.attempt}`, { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': app.csrf }, body: JSON.stringify({ answers: E.ans }) }); } catch { } };
  document.addEventListener('keydown', keys); window.addEventListener('beforeunload', unload);
  window.__exam = { draw, pick, E };
  onLeave(() => { clearInterval(E.timer); document.removeEventListener('keydown', keys); window.removeEventListener('beforeunload', unload); if (!E.finished) { save.cancel(); flushKeepalive(); } window.__exam = null; });
  draw();
});
act({
  'exam-pick': el => window.__exam?.pick(Number(el.dataset.k)),
  'exam-go': el => { const x = window.__exam; if (!x) return; x.E.cur = Math.min(x.E.qs.length - 1, Math.max(0, x.E.cur + Number(el.dataset.d))); x.draw(); },
  'exam-jump': el => { const x = window.__exam; if (!x) return; x.E.cur = Number(el.dataset.i); x.draw(); },
  'exam-flag': () => { const x = window.__exam; if (!x) return; x.E.flags.has(x.E.cur) ? x.E.flags.delete(x.E.cur) : x.E.flags.add(x.E.cur); x.draw(); },
  'exam-submit': () => window.__exam?.E.submit(false),
  'exam-exit': async () => {
    const x = window.__exam; if (!x) return;
    const ok = await confirmBox('Testdan chiqasizmi?', x.E.deadline ? "Javoblaringiz saqlanadi, lekin vaqt to'xtamaydi. Vaqt tugasa, test avtomatik yakunlanadi." : 'Javoblaringiz saqlanadi — keyinroq davom ettirishingiz mumkin.', { ok: 'Chiqish', icon: '🚪' });
    if (ok) go(`#/s/lesson/${x.E.id}?step=test`);
  }
});

/* ====================== RESULT ====================== */
route('/s/result/:id', async ({ id }, _q, alive) => {
  if (!needStudent()) return;
  const page = shell('path'); page.innerHTML = loader();
  const [d, t] = await Promise.all([GET(`/api/s/topics/${encodeURIComponent(id)}/result`), GET(`/api/s/topics/${encodeURIComponent(id)}`)]);
  if (!alive()) return;
  const r = d.result, c = r.score >= 8 ? 'var(--green)' : r.score >= 5 ? 'var(--amber)' : 'var(--red)';
  const msg = r.score >= 9 ? "A'lo! Zo'r natija 🎉" : r.score >= 7 ? 'Yaxshi natija 👍' : r.score >= 5 ? 'Qoniqarli — mavzuni takrorlang 📖' : "Mavzuni qayta o'rganing 💪";
  page.innerHTML = `
    <div class="page-head"><div><a class="small" href="#/s/lesson/${t.id}">← Darsga qaytish</a><div class="kicker" style="margin-top:8px">${t.num}-dars · test natijasi</div><h1>${esc(t.title)}</h1></div></div>
    <div class="grid cols-3">
      <div class="glass pad center"><div class="ring xl" style="--p:${r.score * 10};--c:${c};margin:6px auto 14px"><div><b>${fmtScore(r.score)}</b><small>/ 10 ball</small></div></div><h2 style="font-size:20px">${msg}</h2></div>
      <div class="glass pad span-2"><div class="grid cols-2">
        <div class="stat c-green"><span class="ic">✅</span><b>${r.correct}</b><span>to'g'ri javob</span></div>
        <div class="stat c-red"><span class="ic">❌</span><b>${r.total - r.correct}</b><span>xato yoki javobsiz</span></div>
        <div class="stat c-cyan"><span class="ic">⏱</span><b>${fmtDur(r.duration)}</b><span>sarflangan vaqt</span></div>
        <div class="stat c-violet"><span class="ic">📅</span><b style="font-size:18px">${fmtDate(r.finishedAt)}</b><span>${r.auto ? 'avtomatik yakunlangan' : 'topshirilgan vaqt'}</span></div></div></div>
    </div>
    <h2 style="margin:26px 0 12px;font-size:20px">🔎 Javoblar tahlili</h2>
    ${d.showAnswers ? '' : `<div class="alert info">O'qituvchi bu test uchun to'g'ri javoblarni ko'rsatmaslikni tanlagan. Faqat qaysi savollarda xato qilganingiz ko'rinadi.</div>`}
    <div class="stack">${d.review.map((q, i) => `<div class="glass pad">
      <div class="row nowrap top" style="margin-bottom:12px"><span class="pill ${q.correct ? 'c-green' : 'c-red'}">${q.correct ? '✓' : '✗'} ${i + 1}</span><b style="font-size:16px">${esc(q.text)}</b></div>
      ${q.options.map((o, j) => { const isAns = q.answer === j, isMine = q.chosen === j; return `<div class="opt static ${isAns ? 'ok' : isMine && !q.correct ? 'bad' : isMine && q.correct ? 'ok' : ''}"><span class="k">${letter(j)}</span><span class="grow">${esc(o)}</span>${isMine ? '<span class="pill">Sizning javob</span>' : ''}${isAns ? ' ✓' : ''}</div>`; }).join('')}
      ${q.chosen == null ? '<p class="small c-amber">Javob berilmagan</p>' : ''}</div>`).join('')}</div>`;
});

/* ====================== RESULTS / BOARD / NEWS / PROFILE ====================== */
route('/s/results', async (_p, _q, alive) => {
  if (!needStudent()) return;
  const page = shell('results'); page.innerHTML = loader();
  const rows = await GET('/api/s/results'); if (!alive()) return;
  const head = `<div class="page-head"><div><div class="kicker">Statistika</div><h1>Natijalarim</h1><p>Barcha topshirilgan testlar va o'sish dinamikasi</p></div></div>`;
  if (!rows.length) { page.innerHTML = head + empty('📝', "Hali natijalar yo'q", 'Darsni o\'rganib, testni topshiring.', `<a class="btn primary" href="#/s/path">O'quv yo'liga o'tish →</a>`); return; }
  const avg = rows.reduce((s, r) => s + r.score, 0) / rows.length, best = Math.max(...rows.map(r => r.score));
  const last = rows.slice(-16);
  page.innerHTML = head + `
    <div class="grid cols-4">
      <div class="glass stat c-violet"><span class="ic">📝</span><b>${rows.length}</b><span>urinishlar</span></div>
      <div class="glass stat ${scoreCls(avg)}"><span class="ic">⭐</span><b>${fmtScore(avg)}</b><span>o'rtacha baho</span></div>
      <div class="glass stat c-amber"><span class="ic">🏅</span><b>${fmtScore(best)}</b><span>eng yuqori</span></div>
      <div class="glass stat c-green"><span class="ic">🎯</span><b>${rows.filter(r => r.score >= 8).length}</b><span>8+ ball natijalar</span></div>
    </div>
    <div class="glass pad" style="margin-top:16px"><b>📊 Dinamika</b><div class="cols-chart" style="margin-top:14px">${last.map(r => `<div title="${esc(r.title)}"><b>${fmtScore(r.score)}</b><i style="height:${Math.max(3, r.score * 10)}%"></i><small>${r.num}-d</small></div>`).join('')}</div></div>
    <div class="glass pad" style="margin-top:16px"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Mavzu</th><th>To'g'ri</th><th>Baho</th><th>Vaqt</th><th>Sana</th><th></th></tr></thead><tbody>
      ${[...rows].reverse().map(r => `<tr><td><b>${esc(r.title)}</b><div class="tiny muted">${r.num}-dars · ${r.quarter}-chorak</div></td><td class="mono">${r.correct}/${r.total}</td><td><span class="score ${scoreCls(r.score)}">${fmtScore(r.score)}</span>${r.auto ? ' <span title="Vaqt tugashi bilan yakunlangan">⏱</span>' : ''}</td><td class="small">${fmtDur(Math.round((r.finished_at - r.started_at) / 1000))}</td><td class="small">${fmtDate(r.finished_at)}</td><td><a class="btn sm" href="#/s/result/${r.topic_id}">Ko'rish</a></td></tr>`).join('')}
    </tbody></table></div></div>`;
});

route('/s/board', async (_p, _q, alive) => {
  if (!needStudent()) return;
  const page = shell('board'); page.innerHTML = loader();
  const d = await GET('/api/s/leaderboard'); if (!alive()) return;
  if (!d.cls) { page.innerHTML = noClass(); return; }
  const rows = d.rows, top = rows.slice(0, 3);
  const pod = (r, place) => r ? `<div class="glass pod p${place}"><div class="medal">${['🥇', '🥈', '🥉'][place - 1]}</div><span class="ava lg" style="margin:8px auto 0">${esc(initials(r.name))}</span><b>${esc(r.name)}</b><div class="xp c-violet">${r.xp} XP</div><small class="muted">${r.level}-daraja</small></div>` : '<div></div>';
  page.innerHTML = `<div class="page-head"><div><div class="kicker">${d.cls.grade}-${esc(d.cls.letter)} sinf</div><h1>Sinf reytingi</h1><p>XP materiallarni o'rganish, viktorina va testlar orqali to'planadi</p></div></div>
    ${rows.length >= 2 ? `<div class="podium">${pod(top[1], 2)}${pod(top[0], 1)}${pod(top[2], 3)}</div>` : ''}
    ${rows.map((r, i) => `<div class="rank ${r.id === d.me ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="ava">${esc(initials(r.name))}</span>
      <div class="grow"><b>${esc(r.name)}</b>${r.id === d.me ? ' <span class="pill c-violet">Siz</span>' : ''}<div class="bar thin" style="margin-top:6px;max-width:320px"><i style="width:${r.pct}%"></i></div></div>
      <div class="center"><b class="mono">${r.xp}</b><div class="tiny muted">XP · ${r.level}-dar.</div></div>
      <div class="center" style="min-width:64px"><b class="score ${scoreCls(r.avg)}">${fmtScore(r.avg)}</b><div class="tiny muted">${r.tests} test</div></div></div>`).join('')}`;
});

route('/s/news', async (_p, _q, alive) => {
  if (!needStudent()) return;
  const page = shell(''); page.innerHTML = loader();
  const list = await GET('/api/s/news'); if (!alive()) return;
  setUnread(0);
  page.innerHTML = `<div class="page-head"><div><div class="kicker">Xabarlar</div><h1>E'lonlar</h1></div></div>` + (list.length ? `<div class="stack">${list.map(n => `<div class="glass pad" style="border-left:4px solid ${n.unread ? 'var(--pink)' : 'var(--violet)'}"><div class="row between"><span class="small muted">${n.pinned ? '📌 Muhim · ' : ''}${fmtDate(n.created_at)}</span>${n.unread ? '<span class="pill c-pink">Yangi</span>' : ''}</div><p style="white-space:pre-wrap;margin-top:8px">${esc(n.text)}</p></div>`).join('')}</div>` : empty('📭', "E'lonlar yo'q"));
});

route('/s/profile', async (_p, _q, alive) => {
  if (!needStudent()) return;
  const page = shell(''); page.innerHTML = loader();
  const d = await GET('/api/s/profile'); if (!alive()) return;
  const s = d.summary;
  page.innerHTML = `<div class="grid cols-3">
    <div class="glass pad center"><span class="ava lg" style="margin:0 auto">${esc(initials(app.me.name))}</span><h2 style="margin-top:12px">${esc(app.me.name)}</h2><p class="muted">@${esc(app.me.login)} · ${d.cls ? `${d.cls.grade}-${esc(d.cls.letter)} sinf` : ''}</p>
      <div class="ring xl" style="--p:${s.pct};margin:20px auto"><div><small>DARAJA</small><b>${s.level}</b><small>${s.xp} XP</small></div></div>
      <button class="btn block" data-act="change-pw">🔑 Parolni o'zgartirish</button></div>
    <div class="span-2 stack">
      <div class="grid cols-2">
        <div class="glass stat c-amber"><span class="ic">🔥</span><b>${s.streak} kun</b><span>faollik seriyasi</span></div>
        <div class="glass stat ${scoreCls(s.avg)}"><span class="ic">⭐</span><b>${fmtScore(s.avg)}</b><span>o'rtacha baho</span></div>
        <div class="glass stat c-violet"><span class="ic">📝</span><b>${s.testsDone}</b><span>topshirilgan testlar</span></div>
        <div class="glass stat c-cyan"><span class="ic">📚</span><b>${s.materials}</b><span>o'rganilgan materiallar</span></div>
      </div>
      <div class="glass pad"><b>🎖 Yutuqlar (${s.badges.filter(b => b.earned).length}/${s.badges.length})</b><div class="badges" style="margin-top:12px">${s.badges.map(b => `<div class="badge-card ${b.earned ? '' : 'off'}"><span class="em">${b.icon}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div></div>
    </div></div>`;
});
