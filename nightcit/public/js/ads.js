// Реклама в городе. Свои щиты зовут в места самой игры; платные лежат в public/ads.json:
//   { "title": "Дәмді донер", "text": "Абая, 10. Скидка 20 %", "back": "#7a1f12", "ink": "#ffd98a",
//     "image": "img/ads/doner.webp" (необязательно, 2:1), "link": "https://…" (необязательно),
//     "towns": ["almaty"] (необязательно: без него все города), "from": "2027-01-10", "till": "2027-02-10" }
// contact — телефон, @ник или ссылка для рекламодателей: пока пусто, «место для рекламы» в игре не показывается.
export const HOUSE = [
  { title: 'EVENT BAR', text: 'Живая сцена каждый вечер', back: '#141a3a', ink: '#ff4fa3' }, { title: 'МҰЗ АЙДЫНЫ', text: 'Каток в парке, до полуночи', back: '#0d4f7a', ink: '#d8f4ff' },
  { title: 'ТОЙХАНА', text: 'Той — у нас', back: '#6a1420', ink: '#ffd98a' }, { title: 'КИНО', text: 'Сеансы каждый вечер', back: '#17171c', ink: '#ffc23a' }, { title: 'КІТАПХАНА', text: 'Абайды оқы', back: '#12402f', ink: '#f1e6c4' },
  { title: 'КИІМ', text: 'VIP-шапан в рассрочку', back: '#4a1a5e', ink: '#ffd36a' },
];
const OFTEN = 3; // платный щит встречается втрое чаще своего

const text = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
const color = (s, none) => (/^#[0-9a-f]{6}$/i.test(s) ? s : none);
const day = (s) => (/^\d{4}-\d\d-\d\d$/.test(s ?? '') ? s : null);
export function cleanAds(raw, town, today) {
  const paid = (Array.isArray(raw?.paid) ? raw.paid : []).map((a) => ({
    title: text(a?.title, 24), text: text(a?.text, 48), back: color(a?.back, '#1b2338'), ink: color(a?.ink, '#ffffff'),
    image: /^img\/ads\/[\w-]+\.(webp|jpg|png)$/.test(a?.image ?? '') ? a.image : null, link: /^https:\/\/[^\s"'<>]+$/.test(a?.link ?? '') ? a.link : null,
    towns: Array.isArray(a?.towns) && a.towns.length ? a.towns : null, from: day(a?.from), till: day(a?.till), paid: true,
  })).filter((a) => a.title && (!a.towns || a.towns.includes(town)) && (!a.from || a.from <= today) && (!a.till || a.till >= today));
  return { contact: text(raw?.contact, 60), paid };
}
// что висит на щитах
export function billboards({ contact, paid }) {
  const free = contact ? [{ title: 'МЕСТО ДЛЯ РЕКЛАМЫ', text: contact, back: '#20242e', ink: '#ffc54d' }] : [];
  return [...HOUSE, ...free, ...paid.flatMap((a) => Array(OFTEN).fill(a))];
}
let asked = null;
export const loadAds = (town, now = new Date()) => (asked ??= fetch('ads.json').then((r) => r.json()).then((raw) => cleanAds(raw, town, now.toLocaleDateString('sv', { timeZone: 'Asia/Almaty' }))).catch(() => ({ contact: '', paid: [] })));
