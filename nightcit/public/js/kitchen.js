// Дөнерная: что просит гость, сколько он ждёт и сколько платят повару. Заказы придумывает и проверяет сервер, на экране — drive/doner.js.
export const FILL = { meat: 'Мясо', tomato: 'Помидор', cucumber: 'Огурец', cabbage: 'Капуста', onion: 'Лук', fries: 'Картошка', white: 'Белый соус', red: 'Острый соус' };
export const GUESTS = 10, MISSES = 3, GOOD = 5; // гостей за смену; сколько раз можно ошибиться; с пятью сданными смена идёт в счёт заказов
const QUICKEST = 1500; // быстрее дөнер руками не собрать, мс
const ten = (v) => Math.round(v / 10) * 10;
export const wage = (n) => 70 + 15 * n; // за дөнер из n начинок
// секунд терпения: чем ближе к концу смены, тем длиннее очередь
export const patience = (want, n) => Math.round(Math.max(11, 24 - n * 1.1) + want.length * 1.6);
export const bonus = (sum, left, whole) => ten(sum * 0.6 * Math.max(0, Math.min(1, left / whole)));

const clean = (list) => (Array.isArray(list) ? [...new Set(list.slice(0, 20))].filter((k) => Object.hasOwn(FILL, k)).sort().join() : '');
export function dish(n, rnd = Math.random) {
  const rest = Object.keys(FILL).filter((k) => k !== 'meat'), much = Math.min(rest.length, 2 + Math.floor(rnd() * 3) + Math.floor(n / 3)), want = rnd() < 0.9 ? ['meat'] : []; // изредка — без мяса
  while (want.length < much + 1 && rest.length) want.push(...rest.splice(Math.floor(rnd() * rest.length), 1));
  return want;
}

/** Смена одного повара на сервере */
export function createKitchen(rnd = Math.random) {
  let on = false, n = 0, missed = 0, served = 0, want = null, since = 0;
  const next = (now) => {
    if (n >= GUESTS || missed >= MISSES) return (on = false), (want = null), { over: true, served, missed };
    want = dish(n, rnd);
    since = now;
    return { want, wait: patience(want, n), n: ++n, served, missed };
  };
  return {
    get on() { return on; },
    get served() { return served; },
    open(now) {
      [on, n, missed, served] = [true, 0, 0, 0];
      return next(now);
    },
    // list — что положили; пустой — гость не дождался
    serve(list, now) {
      if (!on || !want) return null;
      const took = now - since, whole = patience(want, n - 1), left = whole - took / 1000, right = clean(list) === clean(want) && left > -2;
      if (right && took < QUICKEST) return null;
      const sum = right ? wage(want.length) : 0, tips = right ? bonus(sum, left, whole) : 0;
      right ? served++ : missed++;
      return { right, sum, tips, ...next(now) };
    },
    close() { on = false; want = null; },
  };
}
