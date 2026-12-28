// Сначала узнаём, кто пришёл, и раскладываем вещи аккаунта, потом запускаем игру: она читает их при старте.
import { prepare } from './account.js';

prepare().then(() => import('./game.js')).catch((e) => {
  console.error(e);
  document.getElementById('enter').textContent = 'Не загрузилось. Обновите страницу.';
});
