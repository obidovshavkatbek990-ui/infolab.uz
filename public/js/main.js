import { render, $, empty } from './core.js';
import { loadMe } from './auth.js';
import './shell.js';
import './student.js';
import './teacher.js';

(async function boot() {
  try {
    await loadMe();
  } catch (e) {
    $('#root').innerHTML = `<div class="page">${empty('📡', "Serverga ulanib bo'lmadi", e.message, '<a class="btn" href="/">↻ Qayta urinish</a>')}</div>`;
    return;
  }
  render();
})();
