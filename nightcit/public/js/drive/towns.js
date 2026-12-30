// Города игры. Город выбирают один раз на загрузку страницы: ?town= в адресе, иначе прошлый выбор. На сервере и в проверках — Алматы.
// tall — какая доля высоты гор видна на горизонте: Астана стоит в степи, у Шымкента горы далеко и низко
export const TOWNS = {
  almaty: { title: 'Алматы', at: 'в Алматы', round: 'по Алматы', about: 'горы, метро, Көк-Төбе', code: '02', lat: 43.24, lon: 76.92, tall: 1,
    streets: ['Әл-Фараби даңғылы', 'Төле би көшесі', 'Рысқұлов даңғылы', 'Розыбакиев көшесі', 'Абай даңғылы', 'Достық даңғылы', 'Саин көшесі', 'Райымбек даңғылы'] },
  astana: { title: 'Астана', at: 'в Астане', round: 'по Астане', about: 'Бәйтерек, Хан Шатыр, EXPO', code: '01', lat: 51.13, lon: 71.43, tall: 0,
    streets: ['Тұран даңғылы', 'Мәңгілік Ел даңғылы', 'Қабанбай Батыр даңғылы', 'Ұлы Дала даңғылы', 'Тәуелсіздік даңғылы', 'Республика даңғылы', 'Сығанақ көшесі', 'Кенесары көшесі', 'Абылай Хан даңғылы'] },
  shymkent: { title: 'Шымкент', at: 'в Шымкенте', round: 'по Шымкенту', about: 'Ордабасы, старый город', code: '17', lat: 42.33, lon: 69.6, tall: 0.3,
    streets: ['Тәуке хан даңғылы', 'Бәйдібек би даңғылы', 'Республика даңғылы', 'Жібек жолы көшесі', 'Тұрар Рыскұлов көшесі', 'проспект Н.Назарбаева', 'Қонаев даңғылы', 'Темірлан тасжолы'] },
  taraz: { title: 'Тараз', at: 'в Таразе', round: 'по Таразу', about: 'мавзолей Қарахан, древний город', code: '08', lat: 42.9, lon: 71.37, tall: 0.45,
    streets: ['Төле би даңғылы', 'Абай даңғылы', 'Жамбыл даңғылы', 'Тәуке хан көшесі', 'Айша бибі', 'Байзақ батыр көшесі', 'Сүлейменов көшесі', 'Қойгелді'] },
  turkistan: { title: 'Туркестан', at: 'в Туркестане', round: 'по Туркестану', about: 'мавзолей Яссауи, Керуен-Сарай', code: '13', lat: 43.295, lon: 68.26, tall: 0.12,
    streets: ['Бекзат Саттарханов даңғылы', 'проспект Жибек Жолы', 'Тәуке хан даңғылы', 'Ерубаев көшесі', 'Қазыбек би көшесі', 'Төле би көшесі', 'Сұлтанбек Қожанов көшесі', 'әл Фараби көшесі'] },
};
export const isTown = (id) => Object.hasOwn(TOWNS, id);

const KEY = 'nightcit-town', AGAIN = 'nightcit-move';
function chosen() {
  if (typeof location === 'undefined') return 'almaty';
  const asked = new URLSearchParams(location.search).get('town');
  let kept = null;
  try { kept = localStorage.getItem(KEY); } catch { /* память браузера закрыта */ }
  return [asked, kept].find(isTown) ?? 'almaty';
}
export const TOWN = chosen(), town = TOWNS[TOWN];

// переезд: страница открывается заново уже в другом городе. go — сразу зайти, не спрашивая имя ещё раз
export function moveTo(id, go = true) {
  if (!isTown(id) || id === TOWN) return false;
  try {
    localStorage.setItem(KEY, id);
    if (go) sessionStorage.setItem(AGAIN, '1');
  } catch { /* без памяти хватит адреса */ }
  const url = new URL(location.href);
  url.searchParams.set('town', id);
  url.searchParams.delete('to');
  location.assign(url);
  return true;
}
// только что переехали? Второй раз не ответит
export function arrived() {
  try {
    const yes = sessionStorage.getItem(AGAIN) === '1';
    sessionStorage.removeItem(AGAIN);
    return yes;
  } catch { return false; }
}
