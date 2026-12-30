// Гардероб: что можно купить и надеть. Один список и для экрана, и для сервера. Модели — public/models/wear_{male,female}.glb.
import { settle } from './bank.js';

// цены настоящие, делённые на 50, как у машин и телефонов. slot и v — что меняется в образе; место в списке — бит в кошельке, новое только в конец
export const ITEMS = [
  { id: 'sport', slot: 'outfit', v: 3, titles: ['Спортивный костюм', 'Спортивный костюм'], about: 'ою-өрнек вдоль рукавов и штанин', price: 1_800 },
  { id: 'leather', slot: 'outfit', v: 4, titles: ['Кожаная куртка', 'Кожаная куртка'], about: 'с белой футболкой и джинсами', price: 4_500 },
  { id: 'evening', slot: 'outfit', v: 5, titles: ['Смокинг', 'Вечернее платье'], about: 'на той, в клуб и в ресторан', price: 7_500 },
  { id: 'ishik', slot: 'outfit', v: 6, titles: ['Ішік', 'Меховая шуба'], about: 'тепло в любой мороз', price: 14_000 },
  { id: 'vip', slot: 'outfit', v: 7, titles: ['VIP-шапан', 'Жібек көйлек'], about: 'бархат, золотая кайма, кісе белбеу', aboutF: 'шёлк с оборками, камзол и золото', price: 22_000 },
  { id: 'borik', slot: 'hat', v: 2, titles: ['Бөрік', 'Бөрік'], about: 'бархат с мехом', price: 2_400 },
  { id: 'tymaq', slot: 'hat', v: 3, titles: ['Тымақ', 'Тымақ'], about: 'закрывает уши и затылок', price: 3_600 },
  { id: 'crown', slot: 'hat', v: 4, titles: ['Айыр қалпақ', 'Сәукеле'], about: 'белый войлок с узором', aboutF: 'свадебный, с фатой', price: 5_200 },
  { id: 'glasses', slot: 'glass', v: 1, titles: ['Тёмные очки', 'Тёмные очки'], about: 'золотая оправа', price: 1_500 },
  { id: 'watch', slot: 'watch', v: 1, titles: ['Золотые часы', 'Золотые часы'], about: 'видно, что дела идут хорошо', price: 28_000 },
];
export const cleanWear = (raw) => (Number.isInteger(raw) && raw > 0 ? raw & ((1 << ITEMS.length) - 1) : 0);
export const itemFor = (slot, v) => ITEMS.findIndex((it) => it.slot === slot && it.v === v);
export const has = (mask, i) => i < 0 || !!((mask >> i) & 1); // −1 — вещь бесплатная

// Сколько вариантов у каждой настройки; порядок совпадает с avatar.js
export const LOOK = { g: 2, outfit: 8, hair: 3, hairColor: 5, skin: 4, hat: 5, glass: 2, watch: 2 };
// образ от игрока: чужого и некупленного в нём не остаётся
export function cleanLook(look, mask = 0) {
  const out = {};
  for (const [key, n] of Object.entries(LOOK)) {
    const v = look?.[key] === true ? 1 : look?.[key]; // раньше тақия была «да» или «нет»
    out[key] = Number.isInteger(v) && v >= 0 && v < n && has(mask, itemFor(key, v)) ? v : 0;
  }
  out.color = Number.isInteger(look?.color) ? look.color & 0xffffff : 0x3aa6ff;
  return out;
}

// купить вещь и сразу надеть: how — card, red или plan. Возвращает { price, look } или { error }
export function buyWear(p, i, how) {
  const it = Number.isInteger(i) ? ITEMS[i] : null;
  if (!it) return { error: 'Такой вещи нет' };
  if (has(p.wear, i)) return { error: 'Эта вещь уже ваша' };
  const bad = settle(p, it.titles[p.look.g], it.price, how);
  if (bad) return bad;
  p.wear |= 1 << i;
  p.look = cleanLook({ ...p.look, [it.slot]: it.v }, p.wear);
  return { price: it.price, look: p.look };
}
