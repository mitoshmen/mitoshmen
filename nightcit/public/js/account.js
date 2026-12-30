// Аккаунт: окно входа, вещи из браузера и сообщения «играют на другом устройстве».
import { tg } from './money.js';
import { KEPT, badLogin, badPass } from './kept.js';

const $ = (id) => document.getElementById(id), MARK = 'nightcit-account', STASH = 'nightcit-guest', PURSE = 'nightcit-wallet';
const box = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null || v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* закрытый режим */ } },
};
const things = () => Object.fromEntries(KEPT.map((k) => [k, box.get(`nightcit-${k}`)]).filter(([, v]) => v !== null));
const lay = (kept) => { for (const k of KEPT) box.set(`nightcit-${k}`, kept?.[k] ?? null); };

// mine — { login, name } хозяина или null; guest — играет гостем, хотя аккаунт есть
export const account = { on: false, mine: null, guest: false };
let sent = {}, sentAt = 0, leaveGame = () => {};

async function ask(act, data) {
  const r = await fetch(`/account/${act}`, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : { signal: AbortSignal.timeout?.(7000) });
  const v = await r.json();
  if (!r.ok) throw new Error(v.error ?? 'Нет связи');
  return v;
}

export async function prepare() {
  try {
    const v = await ask('me'), mark = box.get(MARK);
    account.on = v.on;
    if (v.account) {
      if (!mark) box.set(STASH, JSON.stringify(things())); // вещи гостя вернутся после выхода
      lay(v.account.kept);
      box.set(MARK, v.account.login);
      account.mine = { login: v.account.login, name: v.account.name };
      sent = things();
    } else if (v.on && mark) {
      let old = null;
      try { old = JSON.parse(box.get(STASH)); } catch { /* пусто */ }
      lay(old);
      box.set(STASH, null);
      box.set(MARK, null);
    }
  } catch (e) {
    console.warn('аккаунт:', e.message); // играть можно и без него
  }
  draw();
}

// раз в 15 секунд и при сворачивании отправляем то, что изменилось
export function keepUp(send) {
  if (!account.mine || account.guest || Date.now() - sentAt < 300) return;
  const now = things(), kept = Object.fromEntries(Object.entries(now).filter(([k, v]) => sent[k] !== v));
  if (!Object.keys(kept).length || send({ t: 'keep', kept }) === false) return;
  [sent, sentAt] = [now, Date.now()];
}

// связь закрыта насовсем: объясняем и даём выбрать
const STOPS = {
  elsewhere: ['Вы играете на другом устройстве', 'Всё сохранилось. Можно продолжить здесь, тогда там игра закроется.', 'Играть здесь'],
  removed: ['Аккаунт удалён', 'Его удалили на другом устройстве.', 'Начать заново'],
  expired: ['Нужно войти снова', 'Пароль сменили или вход устарел. Деньги и вещи на месте, они в аккаунте.', 'Войти'],
  broken: ['Аккаунт не отвечает', 'Деньги и вещи целы, но сейчас их не открыть. Попробуйте ещё раз через минуту.', 'Ещё раз'],
};
export function stopped(why, asGuest) {
  const [title, text, go] = STOPS[why];
  $('stop-title').textContent = title;
  $('stop-text').textContent = text;
  $('stop-go').textContent = go;
  $('stop-go').onclick = () => location.reload();
  $('stop-guest').hidden = !asGuest;
  $('stop-guest').onclick = () => {
    $('stop').hidden = true;
    account.guest = true;
    asGuest();
  };
  $('stop').hidden = false;
}

// ---------- окно ----------
let page = 'login', busy = false;
const PAGES = {
  login: { title: 'Вход', go: 'Войти', pass: 'current-password' },
  register: { title: 'Новый аккаунт', go: 'Создать', pass: 'new-password' },
  recover: { title: 'Новый пароль', go: 'Сменить пароль', pass: 'new-password' },
  code: { title: 'Запасной код', go: 'Код сохранён' },
  mine: { title: 'Аккаунт' },
  recode: { title: 'Новый запасной код', go: 'Показать код', pass: 'current-password' },
  remove: { title: 'Удалить аккаунт', go: 'Удалить навсегда', pass: 'current-password' },
};
const TEXT = {
  login: 'Деньги, машины и квартира откроются на любом телефоне.',
  register: 'Почту и телефон не просим. Храним логин, имя и то, что вы заработали в игре.',
  recover: 'Введите запасной код, который показали при создании, и новый пароль. На других устройствах нужно будет войти снова.',
  code: 'Если забудете пароль, войти поможет только этот код. Сделайте снимок экрана и никому его не показывайте.',
  recode: 'Старый код перестанет работать.',
  remove: 'Деньги, машины, квартира и рекорды этого аккаунта исчезнут. Вернуть их нельзя.',
};
const guestCoins = () => { try { return JSON.parse(atob(box.get(PURSE).split('.')[0].replaceAll('-', '+').replaceAll('_', '/'))).coins ?? 0; } catch { return 0; } };

function draw() {
  const { mine, on } = account;
  for (const el of document.querySelectorAll('.account-line')) {
    el.hidden = !on;
    el.querySelector('span').textContent = mine ? `Вы вошли: ${mine.login}` : 'Вы гость: всё хранится только в этом браузере';
    el.querySelector('button').textContent = mine ? 'Аккаунт' : 'Войти';
  }
  if (mine?.name && !$('name').value) $('name').value = mine.name;
}

function show(next) {
  page = next;
  const { title, go, pass } = PAGES[page], entry = ['login', 'register', 'recover'].includes(page), coins = guestCoins();
  $('account-title').textContent = title;
  $('account-text').textContent = TEXT[page] ?? `Вы вошли как ${account.mine?.login}. Всё сохраняется само.`;
  $('account-tabs').hidden = !['login', 'register'].includes(page);
  for (const b of $('account-tabs').children) b.ariaSelected = String(b.dataset.page === page);
  $('account-login').hidden = !entry;
  $('account-pass').parentElement.hidden = !pass;
  $('account-pass').autocomplete = pass ?? 'off';
  $('account-pass').placeholder = page === 'recover' ? 'Новый пароль' : page === 'register' ? 'Пароль, от 8 знаков' : 'Пароль';
  $('account-pass').value = '';
  $('account-code').hidden = page !== 'recover';
  $('account-shown').hidden = page !== 'code';
  $('account-copy').hidden = page !== 'code' || !navigator.clipboard;
  $('account-guest').hidden = !['login', 'register'].includes(page) || !coins;
  $('account-guest').textContent = page === 'register' ? `Ваши ${tg(coins)} и покупки перейдут в аккаунт.` : `${tg(coins)} гостя останутся в этом браузере. Чтобы забрать их с собой, создайте новый аккаунт.`;
  $('account-go').hidden = !go;
  $('account-go').textContent = go ?? '';
  $('account-go').classList.toggle('danger', page === 'remove');
  $('account-forgot').hidden = page !== 'login';
  $('account-back').hidden = !['recover', 'recode', 'remove'].includes(page);
  $('account-mine').hidden = page !== 'mine';
  $('account-close').hidden = page === 'code';
  $('account-error').textContent = '';
}
const open = () => {
  show(account.mine ? 'mine' : box.get(PURSE) ? 'register' : 'login');
  $('account').hidden = false;
};
const reload = () => location.reload();
function showCode(code) {
  const old = page !== 'register';
  $('account-shown').textContent = code;
  show('code');
  if (old) $('account-text').textContent += ' Старый код больше не подходит.';
}

async function submit() {
  if (page === 'code') return reload();
  const login = $('account-login').value.trim().toLowerCase(), pass = $('account-pass').value;
  const bad = page === 'register' || page === 'recover' ? badLogin(login) || badPass(pass, login) : '';
  if (bad) return void ($('account-error').textContent = bad);
  const data = { login, pass, code: $('account-code').value, ...(page === 'register' && { name: $('name').value, wallet: box.get(PURSE), kept: things() }) };
  const done = await ask(page === 'recode' ? 'code' : page, data);
  if (done.error) return void ($('account-error').textContent = done.error);
  if (page === 'recode') return showCode(done.code);
  leaveGame();
  if (page === 'register') { // вещи уже в аккаунте: гость в этом браузере начнёт заново
    box.set(PURSE, null);
    lay(null);
  }
  if (done.code) showCode(done.code);
  else reload();
}

async function run(job) {
  if (busy) return;
  busy = $('account-go').disabled = true;
  $('account-error').textContent = '';
  try { await job(); } catch (e) { $('account-error').textContent = e instanceof TypeError ? 'Нет связи. Попробуйте ещё раз' : e.message; }
  busy = $('account-go').disabled = false;
}

$('account').onsubmit = (e) => {
  e.preventDefault();
  run(submit);
};
for (const b of document.querySelectorAll('[data-page]')) b.onclick = () => show(b.dataset.page);
for (const el of document.querySelectorAll('.account-line button')) el.onclick = open;
$('account-back').onclick = () => show(account.mine ? 'mine' : 'login');
$('account-close').onclick = () => ($('account').hidden = true);
$('account-eye').onclick = () => {
  const hidden = $('account-pass').type === 'password';
  $('account-pass').type = hidden ? 'text' : 'password';
  $('account-eye').textContent = hidden ? 'Скрыть' : 'Показать';
};
$('account-copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('account-shown').textContent);
    $('account-copy').textContent = 'Скопировано';
  } catch { /* останется снимок экрана */ }
};
$('account-out').onclick = () => run(async () => {
  leaveGame();
  await ask('logout', {});
  reload();
});
// клавиши в окне не должны ехать машиной
for (const kind of ['keydown', 'keyup', 'keypress']) $('account').addEventListener(kind, (e) => {
  e.stopPropagation();
  if (kind === 'keydown' && e.key === 'Escape' && page !== 'code') $('account').hidden = true;
});
// игра говорит, как отправить последнее и закрыть связь
export const onLeave = (fn) => (leaveGame = fn);
