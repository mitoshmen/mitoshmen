// Сначала узнаём, кто пришёл, и раскладываем вещи аккаунта, потом запускаем игру: она читает их при старте.
import { prepare } from './account.js';

// экран запрещён к повороту: просьбу убираем, на дороге повернём саму картинку
document.getElementById('rotate-off').onclick = () => document.body.classList.add('upright');
prepare().then(() => import('./game.js')).catch((e) => {
  console.error(e);
  document.getElementById('enter').textContent = 'Не загрузилось. Обновите страницу.';
});
