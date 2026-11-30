import { app, logoMark, wordmark, esc, initials, $, $$, act, on, modal, modalHead, closeModal, POST, busy, toast, toggleTheme, go } from './core.js';

const NAV = {
  student: [['home', '🏠', 'Bosh sahifa', '#/s/home'], ['path', '🧭', "O'quv yo'li", '#/s/path'], ['results', '📈', 'Natijalar', '#/s/results'], ['board', '🏆', 'Reyting', '#/s/board']],
  teacher: [['home', '📊', 'Panel', '#/t/home'], ['course', '📚', 'Kurs', '#/t/course'], ['classes', '👥', 'Sinflar', '#/t/classes'], ['journal', '📝', 'Jurnal', '#/t/journal'], ['news', '📢', "E'lonlar", '#/t/news']]
};
const kind = () => app.me.role === 'student' ? 'student' : 'teacher';

/** Ensures the top navigation exists for the current role and returns the page container. */
export function shell(active) {
  const root = $('#root');
  const k = kind();
  if (root.dataset.shell !== k + app.me.id) {
    root.dataset.shell = k + app.me.id;
    const me = app.me;
    const sub = k === 'student' ? (me.class ? `${me.class.grade}-${me.class.letter} sinf` : "Sinf biriktirilmagan") : (me.role === 'admin' ? 'Administrator' : "O'qituvchi");
    root.innerHTML = `
      <header class="topnav glass">
        <a class="brand" href="${k === 'student' ? '#/s/home' : '#/t/home'}">${logoMark()}<span>${wordmark()}<small>${esc(app.school)}</small></span></a>
        <nav class="nav">${NAV[k].map(([id, ic, t, h]) => `<a href="${h}" data-nav="${id}"><span>${ic}</span>${t}</a>`).join('')}</nav>
        <div class="nav-right">
          ${k === 'student' ? `<a class="icon-btn" href="#/s/news" title="E'lonlar">🔔<span class="dot hidden" id="unread"></span></a>` : ''}
          <button class="icon-btn" data-act="theme" title="Yorug' / qorong'i rejim">🌓</button>
          <div class="rel">
            <button class="me-chip" data-act="me-menu"><span class="ava">${esc(initials(me.name))}</span><span class="me-txt"><b>${esc(me.name)}</b><small>${esc(sub)}</small></span></button>
          </div>
        </div>
      </header>
      <main id="page" class="page"></main>
      <nav class="tabbar glass">${NAV[k].map(([id, ic, t, h]) => `<a href="${h}" data-nav="${id}"><span>${ic}</span>${t}</a>`).join('')}</nav>`;
  }
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === active));
  const page = $('#page');
  page.style.animation = 'none'; void page.offsetWidth; page.style.animation = '';
  window.scrollTo(0, 0);
  return page;
}
export function setUnread(n) { const d = $('#unread'); if (!d) return; d.textContent = n > 9 ? '9+' : n; d.classList.toggle('hidden', !n); }

act({
  theme: () => toggleTheme(),
  'me-menu': el => {
    const wrap = el.parentElement;
    const open = wrap.querySelector('.menu');
    if (open) return open.remove();
    const k = kind();
    wrap.insertAdjacentHTML('beforeend', `<div class="menu">
      ${k === 'student' ? `<a href="#/s/profile">🎖 Profil va yutuqlar</a><a href="#/s/news">📢 E'lonlar</a>` : `<a href="#/t/settings">⚙️ Sozlamalar</a>`}
      <button data-act="change-pw">🔑 Parolni o'zgartirish</button>
      <button data-act="theme">🌓 Rejimni almashtirish</button><hr>
      <button data-act="logout" class="c-red">⎋ Chiqish</button></div>`);
    setTimeout(() => document.addEventListener('click', function close(e) { if (!wrap.contains(e.target) || e.target.closest('.menu a, .menu button')) { wrap.querySelector('.menu')?.remove(); document.removeEventListener('click', close); } }), 0);
  },
  logout: async () => {
    try { await POST('/api/logout'); } catch { }
    app.me = null; app.csrf = ''; $('#root').dataset.shell = ''; go('#/login');
  },
  'change-pw': () => {
    modal(`${modalHead("Parolni o'zgartirish")}
      <form data-submit="change-pw">
        <label class="field"><span>Joriy parol</span><input type="password" name="current" required autocomplete="current-password" autofocus></label>
        <label class="field"><span>Yangi parol (kamida 6 belgi)</span><input type="password" name="next" required minlength="6" autocomplete="new-password"></label>
        <label class="field"><span>Yangi parolni takrorlang</span><input type="password" name="again" required minlength="6" autocomplete="new-password"></label>
        <p class="tiny muted">Parol o'zgargach, boshqa qurilmalardagi barcha seanslar yopiladi.</p>
        <div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Bekor qilish</button><button class="btn primary">Saqlash</button></div>
      </form>`);
  }
});
on('submit', {
  'change-pw': form => {
    const f = Object.fromEntries(new FormData(form));
    if (f.next !== f.again) return toast('Yangi parollar mos kelmadi', 'err');
    busy(form.querySelector('.btn.primary'), async () => {
      const r = await POST('/api/me/password', { current: f.current, next: f.next });
      app.csrf = r.csrf; closeModal(); toast('Parol yangilandi', 'ok');
    });
  }
});
