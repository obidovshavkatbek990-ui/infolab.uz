import { app, logoMark, wordmark, esc, $, on, act, route, GET, POST, busy, go, showCredentials, defaultRoute, LOCAL } from './core.js';

export async function loadMe() {
  const r = await GET('/api/me');
  app.me = r.user; app.csrf = r.csrf || ''; app.school = r.school;
  document.title = `InfoLab — ${app.school}`;
}

const terminal = () => `
  <div class="glass terminal">
    <header><i style="background:#f87171"></i><i style="background:#fbbf24"></i><i style="background:#34d399"></i><span class="tiny muted mono" style="margin-left:8px">infolab ~ dars</span></header>
    <pre><em>$</em> mavzuni_och <b>"Algoritm"</b>
<em>✓</em> ma'ruza · taqdimot · video
<em>$</em> viktorina --tezkor
<em>✓</em> +340 XP · 🔥 3 kunlik seriya
<em>$</em> test topshir
<em>✓</em> natija: <b>10 / 10</b> <span class="cursor"></span></pre>
  </div>`;

function layout(card) {
  $('#root').dataset.shell = '';
  $('#root').innerHTML = `<div class="auth">
    <section>
      <div class="row" style="gap:14px">${logoMark()}<div>${wordmark()}<div class="muted small" style="margin-top:4px">${esc(app.school)}</div></div></div>
      <h1>Informatikani <span class="grad-text">bosqichma-bosqich</span> o'rganing</h1>
      <p class="lead">Ma'ruza, taqdimot va videodan so'ng viktorinada mashq qiling, testni topshiring va XP to'plang. O'qituvchi esa har bir natijani real vaqtda ko'radi.</p>
      ${terminal()}
    </section>
    <section class="glass auth-card">${card}</section>
  </div>`;
}

route('/login', async () => {
  if (app.me) return go(defaultRoute());
  const st = await GET('/api/setup-status');
  app.school = st.school;
  if (st.needsSetup) {
    layout(`
      <div class="kicker">Birinchi sozlash</div>
      <h2>Portalni ishga tushiramiz</h2>
      <p class="muted small" style="margin-bottom:18px">Bu hisob — administrator (bosh o'qituvchi). U keyin boshqa o'qituvchilar va o'quvchilarni qo'sha oladi.</p>
      <div id="authErr" class="alert hidden"></div>
      <form data-submit="setup" autocomplete="off">
        ${st.tokenRequired ? `<label class="field"><span>Sozlash kodi (server sozlamasidagi SETUP_TOKEN)</span><input name="token" required autocomplete="off"></label>` : ''}
        <label class="field"><span>Maktab / portal nomi</span><input name="school" required minlength="2" maxlength="80" placeholder="Masalan: 12-maktab" autofocus></label>
        <label class="field"><span>Ismingiz</span><input name="name" required minlength="2" maxlength="80" placeholder="Masalan: Karimova Dilnoza"></label>
        <label class="field"><span>Login</span><input name="login" required minlength="3" maxlength="32" pattern="[A-Za-z0-9._\\-]+" placeholder="lotin harflarida, masalan: ustoz"></label>
        <label class="field"><span>Parol (kamida 6 belgi)</span><div class="pw-wrap"><input type="password" name="password" required minlength="6" autocomplete="new-password"><button type="button" data-act="toggle-pw">👁</button></div></label>
        <label class="check" style="margin-bottom:18px"><input type="checkbox" name="demo" checked> Namunaviy darslar, sinflar va sinov o'quvchisini qo'shish</label>
        <button class="btn primary lg block">Ishga tushirish →</button>
      </form>`);
  } else {
    layout(`
      <h2>Xush kelibsiz 👋</h2>
      <p class="muted small" style="margin-bottom:20px">O'qituvchingiz bergan login va parolni kiriting. O'qituvchilar ham shu yerdan kiradi.</p>
      <div id="authErr" class="alert hidden"></div>
      <form data-submit="login">
        <label class="field"><span>Login</span><input name="login" required autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Masalan: sardor10a" autofocus></label>
        <label class="field"><span>Parol</span><div class="pw-wrap"><input type="password" name="password" required autocomplete="current-password"><button type="button" data-act="toggle-pw" aria-label="Parolni ko'rsatish">👁</button></div></label>
        <button class="btn primary lg block">Kirish →</button>
      </form>
      <p class="tiny muted center" style="margin-top:18px">Parolni unutdingizmi? O'qituvchingiz uni yangilab beradi.</p>
      ${LOCAL ? `<div class="alert info small" style="margin-top:18px"><b>🧪 Demo rejim.</b> Ma'lumotlar faqat shu brauzerda saqlanadi. Sinab ko'rish uchun hisob tanlang:
        <div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="demo-fill" data-l="ustoz" data-p="ustoz123">👩‍🏫 O'qituvchi · ustoz / ustoz123</button><button type="button" class="btn sm" data-act="demo-fill" data-l="demo10a" data-p="demo123">🎓 O'quvchi · demo10a / demo123</button></div></div>` : ''}`);
  }
});

act({ 'demo-fill': el => { const f = $('[data-submit="login"]'); f.login.value = el.dataset.l; f.password.value = el.dataset.p; f.requestSubmit(); } });
const showErr = msg => { const e = $('#authErr'); e.textContent = msg; e.classList.remove('hidden'); };

on('submit', {
  login: form => {
    const f = Object.fromEntries(new FormData(form));
    busy(form.querySelector('button.primary'), async () => {
      try { await POST('/api/login', { login: f.login.trim(), password: f.password }); }
      catch (e) { showErr(e.message); form.password.value = ''; form.password.focus(); return; }
      await loadMe(); go(defaultRoute());
    });
  },
  setup: form => {
    const f = Object.fromEntries(new FormData(form));
    busy(form.querySelector('button.primary'), async () => {
      let r;
      try { r = await POST('/api/setup', { token: f.token, school: f.school, name: f.name, login: f.login, password: f.password, demo: !!f.demo }); }
      catch (e) { return showErr(e.message); }
      await loadMe(); go(defaultRoute());
      if (r.demo) setTimeout(() => showCredentials([{ name: "Sinov O'quvchi", cls: '10-A sinf', ...r.demo }], "Sinov o'quvchisi yaratildi"), 300);
    });
  }
});
