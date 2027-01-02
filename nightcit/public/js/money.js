// Экономика: что сколько стоит и чем зарабатывают. Один список и для экрана, и для сервера: он продаёт, платит и проверяет.
// Мерка — час работы: такси на простой машине даёт около 40 тысяч тенге в час, первая покупка в кредит — после трёх-четырёх поездок.
export const LIMIT = 500_000_000; // больше в кошелёк не влезает
export const START = 15_000;
export const tg = (n) => `${Math.round(n).toLocaleString('ru-RU')}\u00a0₸`;
const lack = (need, have) => ({ error: `Не хватает ${tg(need - have)}. Заработайте: такси, доставка, гонки, туры в горы` });

// ---------- машины ----------
// Цены — настоящие цены казахстанского рынка, делённые на 50; у жилья (flat/rules.js) та же мерка
// класс решает, сколько платит такси
export const CLASSES = [{ title: 'Эконом', pay: 1 }, { title: 'Комфорт', pay: 1.25 }, { title: 'Бизнес', pay: 1.6 }];
export const GARAGE = { // цена, класс. Новые машины дописывать только в конец: в кошельке хранится место в списке
  nexia: [0, 0], matiz: [0, 0], zhiga: [0, 0],
  chetverka: [55_000, 0], dvadtsatka: [75_000, 0], qulan: [90_000, 0], kobalt: [140_000, 0], akcent: [60_000, 0], oktasha: [80_000, 0],
  korolla: [170_000, 1], tseshka: [95_000, 1], onix: [180_000, 1], sorokovka: [150_000, 1], bestik: [290_000, 1], malibu: [230_000, 1], rafik: [360_000, 1],
  eshka: [250_000, 2], semerka: [300_000, 2], ikspyat: [160_000, 1], kruzak: [560_000, 2], altai: [700_000, 2], tulpar: [1_100_000, 2], qaisar: [2_600_000, 2],
  jetpis: [280_000, 1], sonata: [330_000, 1], lexa: [520_000, 2],
};
// этих машин больше нет: место в кошельке остаётся, а хозяину возвращается вся цена
export const GONE = { sonat: 260_000, zhetpis: 270_000, eska: 420_000 };
export const FREE = Object.keys(GARAGE).filter((k) => !GARAGE[k][0]);
export const BACK = 0.7; // за свою машину автосалон вернёт семьдесят процентов
export const priceOfCar = (kind) => GARAGE[kind]?.[0] ?? 0;
export const classOf = (kind) => GARAGE[kind]?.[1] ?? 0;
const KINDS = Object.keys(GARAGE);
KINDS.splice(KINDS.indexOf('bestik'), 0, 'sonat');
KINDS.splice(KINDS.indexOf('qaisar') + 1, 0, 'zhetpis', 'eska');
// купленные машины одним числом — для кошелька
export const packCars = (cars) => cars.reduce((sum, k) => sum + 2 ** KINDS.indexOf(k), 0);
export const cleanCars = (bits) => (Number.isSafeInteger(bits) && bits > 0 ? KINDS.filter((k, i) => GARAGE[k]?.[0] && Math.floor(bits / 2 ** i) % 2) : []);
export const goneWorth = (bits) => (Number.isSafeInteger(bits) && bits > 0 ? KINDS.reduce((sum, k, i) => sum + (Math.floor(bits / 2 ** i) % 2 ? GONE[k] ?? 0 : 0), 0) : 0);
export const ownsCar = (cars, kind) => Object.hasOwn(GARAGE, kind) && (!GARAGE[kind][0] || cars.includes(kind));

// ---------- кредит: один на всех, его гасит часть любого заработка ----------
export const LOAN = { first: 0.2, fee: 0.1, cut: 0.25 };
const ten = (v) => Math.ceil(v / 10) * 10;
export const firstPay = (price) => ten(price * LOAN.first);
export const loanFor = (price) => ten((price - firstPay(price)) * (1 + LOAN.fee));
// заработал: { got — на руки, bank — ушло в банк }. p = { coins, debt }
export function earn(p, sum) {
  const bank = Math.min(p.debt ?? 0, Math.floor(sum * LOAN.cut));
  p.debt = (p.debt ?? 0) - bank;
  p.coins = Math.min(LIMIT, p.coins + sum - bank);
  return { got: sum - bank, bank };
}
// вернули деньги за проданное: сначала закрывают кредит
export function refund(p, sum) {
  const bank = Math.min(p.debt ?? 0, sum);
  p.debt = (p.debt ?? 0) - bank;
  p.coins = Math.min(LIMIT, p.coins + sum - bank);
}
// заплатить сразу или взять в кредит. null — получилось, иначе { error }
export function charge(p, price, credit = false) {
  if (credit && p.debt > 0) return { error: `Сначала закройте прежний кредит: осталось ${tg(p.debt)}` };
  const now = credit ? firstPay(price) : price;
  if (p.coins < now) return lack(now, p.coins);
  p.coins -= now;
  if (credit) p.debt = loanFor(price);
  return null;
}
export function repay(p, sum = p.debt) {
  if (!(p.debt > 0)) return { error: 'Кредита нет' };
  const pay = Math.min(p.debt, p.coins, Number.isInteger(sum) && sum > 0 ? sum : p.debt);
  if (!pay) return { error: 'На карте пусто' };
  p.coins -= pay;
  p.debt -= pay;
  return { price: pay };
}
export function buyCar(p, kind, credit) {
  if (!Object.hasOwn(GARAGE, kind)) return { error: 'Такой машины нет' };
  if (ownsCar(p.cars, kind)) return { error: 'Эта машина уже ваша' };
  const bad = charge(p, priceOfCar(kind), credit === true);
  if (bad) return bad;
  p.cars = [...p.cars, kind];
  return { price: priceOfCar(kind) };
}
export function sellCar(p, kind) {
  if (!p.cars.includes(kind)) return { error: 'Эта машина не ваша' };
  p.cars = p.cars.filter((k) => k !== kind);
  const price = ten(priceOfCar(kind) * BACK);
  refund(p, price);
  return { price };
}

// ---------- свой бизнес: доход копится, но не больше суток без хозяина ----------
export const BUSINESS = [
  { id: 'kofe', title: 'Кофейный киоск', price: 80_000, hour: 1_500, text: 'Кофе навынос у остановки' },
  { id: 'moika', title: 'Автомойка', price: 250_000, hour: 4_500, text: 'Зимой очередь каждый день' },
  { id: 'doner', title: 'Дөнерная', price: 450_000, hour: 8_000, text: 'Работает до утра' },
  { id: 'sto', title: 'СТО', price: 900_000, hour: 15_000, text: 'После ДТП едут сюда' },
  { id: 'otel', title: 'Гостиница в горах', price: 3_000_000, hour: 45_000, text: 'Туристы круглый год' },
  { id: 'dubai', title: 'Ресторан в Дубае', price: 5_000_000, hour: 80_000, text: 'Қазақша ас у фонтанов', town: 'dubai' }, // покупают только там
];
const HOUR = 3600e3, DAY = 24;
// бизнес растёт: доход и цена каждой ступени — доля от начальных
export const GROW = [{ title: 'Открыт', hour: 1 }, { title: 'Ремонт и вывеска', hour: 1.7, price: 0.7 }, { title: 'Сеть точек', hour: 2.6, price: 1.2 }];
export const BOSS = { price: 400_000, hours: 72 }; // управляющий: касса копится трое суток вместо одних
const BOSSED = 1 << 28;
export const levelOf = (biz, i) => ((biz[2] ?? 0) >> (2 * i)) & 3;
export const bossed = (biz) => !!((biz[2] ?? 0) & BOSSED);
export const growPrice = (biz, i) => Math.round(BUSINESS[i].price * (GROW[levelOf(biz, i) + 1]?.price ?? 0));
export const hourOf = (biz, i) => Math.round(BUSINESS[i].hour * GROW[levelOf(biz, i)].hour);
// собрать запись заново: купили, продали или развили. Без бизнесов и управляющего она пустая
export function bizWith(biz, mask, at, grown = biz[2] ?? 0) {
  const lv = BUSINESS.reduce((sum, _, i) => sum | (mask >> i & 1 ? Math.min(2, (grown >> (2 * i)) & 3) << (2 * i) : 0), grown & BOSSED);
  return mask ? (lv ? [mask, at, lv] : [mask, at]) : lv ? [0, 0, lv] : [0, 0];
}
// biz = [маска купленного, когда забирали в последний раз, ступени по два бита и управляющий]
export function cleanBiz(b) {
  const mask = Number.isInteger(b?.[0]) ? b[0] & ((1 << BUSINESS.length) - 1) : 0, at = Math.floor(b?.[1]), lv = Number.isInteger(b?.[2]) && b[2] > 0 ? b[2] : 0;
  return mask && !Number.isFinite(at) ? [0, 0] : bizWith([0, 0], mask, at, lv);
}
export const perHour = (biz) => BUSINESS.reduce((sum, _, i) => sum + (biz[0] >> i & 1 ? hourOf(biz, i) : 0), 0);
export const fillTime = (biz) => (bossed(biz) ? BOSS.hours : DAY);
export const income = (biz, now) => Math.floor(perHour(biz) * Math.max(0, Math.min(fillTime(biz), (now - biz[1]) / HOUR)));
export function collect(p, now) {
  const sum = income(p.biz, now);
  if (!sum) return { error: 'Касса пока пустая' };
  p.biz = bizWith(p.biz, p.biz[0], now);
  return { sum, ...earn(p, sum) };
}
const pour = (p, now) => income(p.biz, now) && collect(p, now); // накопленное не пропадает
export function buyBiz(p, i, now) {
  const b = Number.isInteger(i) ? BUSINESS[i] : null;
  if (!b) return { error: 'Такого бизнеса нет' };
  if (p.biz[0] >> i & 1) return { error: 'Это уже ваше' };
  if (b.town && p.town !== b.town) return { error: 'Этот бизнес открывают на месте: слетайте туда' };
  if (p.coins < b.price) return lack(b.price, p.coins);
  pour(p, now);
  p.coins -= b.price;
  p.biz = bizWith(p.biz, p.biz[0] | (1 << i), now);
  return { price: b.price };
}
export function growBiz(p, i, now) {
  if (!Number.isInteger(i) || !(p.biz[0] >> i & 1)) return { error: 'Сначала купите этот бизнес' };
  const level = levelOf(p.biz, i), price = growPrice(p.biz, i);
  if (!GROW[level + 1]) return { error: 'Расти дальше некуда' };
  if (p.coins < price) return lack(price, p.coins);
  pour(p, now);
  p.coins -= price;
  p.biz = bizWith(p.biz, p.biz[0], now, (p.biz[2] ?? 0) + (1 << (2 * i)));
  return { price };
}
export function hireBoss(p, now) {
  if (bossed(p.biz)) return { error: 'Управляющий уже работает' };
  if (!p.biz[0]) return { error: 'Сначала купите бизнес' };
  if (p.coins < BOSS.price) return lack(BOSS.price, p.coins);
  pour(p, now);
  p.coins -= BOSS.price;
  p.biz = bizWith(p.biz, p.biz[0], now, (p.biz[2] ?? 0) | BOSSED);
  return { price: BOSS.price };
}

// ---------- бонус за вход: растёт неделю подряд ----------
export const BONUS = 3_000;
const dayOf = (now) => Math.floor((now + 5 * HOUR) / (DAY * HOUR)); // по времени Казахстана
export function greet(p, now) {
  const day = dayOf(now), [was, streak] = Array.isArray(p.day) ? p.day : [0, 0];
  if (was === day) return 0;
  p.day = [day, was === day - 1 ? Math.min(7, streak + 1) : 1];
  const sum = BONUS * p.day[1];
  p.coins = Math.min(LIMIT, p.coins + sum);
  return sum;
}
export const cleanDay = (d) => (Array.isArray(d) && d.length === 2 && d.every((v) => Number.isInteger(v) && v >= 0) ? [d[0], Math.min(7, d[1])] : [0, 0]);

// ---------- еда: сытый водитель зарабатывает больше ----------
export const FED = 1.1;
export const MENU = {
  tea: { name: 'Чай с баурсаками', price: 900, fed: 10 },
  coffee: { name: 'Капучино', price: 1_100, fed: 8 },
  manty: { name: 'Манты', price: 2_200, fed: 25 },
  lagman: { name: 'Лағман', price: 2_400, fed: 25 },
  plov: { name: 'Палау', price: 2_300, fed: 25 },
  besh: { name: 'Бешбармак', price: 4_500, fed: 45 },
  shashlik: { name: 'Шашлык', price: 3_200, fed: 35 },
  burger: { name: 'Бургер с картошкой', price: 2_600, fed: 25 },
  cake: { name: 'Чизкейк', price: 1_600, fed: 12 },
  lemonade: { name: 'Лимонад', price: 1_200, strength: 0 },
  cocktail: { name: 'Мохито без алкоголя', price: 1_800, strength: 0 },
  water: { name: 'Вода со льдом', price: 0, strength: -2 },
  wine: { name: 'Бокал игристого', price: 2_500, strength: 1 },
  night: { name: 'Коктейль «Ночь Алматы»', price: 3_500, strength: 2 },
  strong: { name: 'Крепкий со льдом', price: 4_000, strength: 3 },
};
