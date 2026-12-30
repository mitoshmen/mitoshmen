// Что переезжает вместе с аккаунтом на другой телефон, кроме денег и покупок (их хранит сервер):
// внешность, сборки машин, стаж в такси, бак и износ, здоровье, задания дня, прочитанное, рекорды парка.
// Настройки графики не переезжают: у каждого телефона свои.
export const KEPT = ['look', 'tune', 'work', 'care', 'daily', 'read', 'koktobe', 'vital', 'pdd'];
const ONE = 6000, ALL = 14000;

export function cleanKept(raw) {
  const kept = {};
  let size = 0;
  for (const key of KEPT) {
    const v = raw && Object.hasOwn(raw, key) ? raw[key] : null;
    if (typeof v !== 'string' || v.length > ONE || size + v.length > ALL || v.includes('\0')) continue;
    try { JSON.parse(v); } catch { continue; }
    kept[key] = v;
    size += v.length;
  }
  return kept;
}

// правила одни для окна и для сервера
export const LOGIN = /^[a-z0-9_]{3,16}$/;
export const cleanLogin = (v) => String(v ?? '').trim().toLowerCase().slice(0, 40);
export function badLogin(login) {
  return LOGIN.test(login) ? '' : 'Логин: от 3 до 16 латинских букв, цифр или _';
}
export function badPass(pass, login = '') {
  if (typeof pass !== 'string' || pass.length < 8) return 'Пароль: не короче 8 знаков';
  if (pass.length > 128) return 'Пароль слишком длинный';
  const low = pass.toLowerCase();
  if (login && low.includes(login) && low.length < login.length + 6) return 'Пароль слишком похож на логин';
  if (/^(.)\1+$/.test(low) || /^(12345678|123456789|1234567890|87654321|0987654321|qwertyui|qwertyuiop|qwerty123|password\d?|password123|йцукенгш|11223344|asdfghjk|asdfghjkl|1q2w3e4r|1q2w3e4r5t|q1w2e3r4|iloveyou|almaty\d*|qazaqstan|kazakhstan)$/.test(low)) return 'Такой пароль угадают первым. Придумайте другой';
  return '';
}
