// Метро: станции настоящей линии, расписание поездов и план зала и вагона. Общее для экрана и сервера, без графики.
// Поезда идут по часам сервера: у всех игроков один и тот же поезд стоит на одной и той же станции.
import { rideAt, rideTime } from '../drive/transit.js';

// hall — убранство зала (hall_… в tools/build_metro.py), art — панно в торце, sign — цвет и высота букв на стене за путём;
// цвета: стены, панели, пол, металл, свет — ими игра красит части с именем …_t
export const STATIONS = [
  { name: 'Бауыржан Момышұлы', hall: 'columns', sign: [0xffffff, 2.45], wall: 0xdfe0d2, panel: 0x5d7d62, floor: 0xc9cabd, accent: 0xb8913f, glow: 0xfff0cf },
  { name: 'Сарыарқа', hall: 'rings', sign: [0x5a3a18, 2.45], wall: 0xf0dcb4, panel: 0xd9a75a, floor: 0xd9c49c, accent: 0xa8742c, glow: 0xffe2a8 },
  { name: 'Мәскеу', hall: 'frame', sign: [0x2c3036, 2.45], wall: 0xf2f2f0, panel: 0x74787e, floor: 0xd8d8d6, accent: 0xb8bcc2, glow: 0xffffff },
  { name: 'Сайран', hall: 'frame', sign: [0x4a2c18, 2.45], wall: 0xefe6d6, panel: 0x6b4a38, floor: 0xd9cdb8, accent: 0xd0752e, glow: 0xfff3dc },
  { name: 'Алатау', hall: 'alatau', sign: [0xd8b25c, 3.02], wall: 0xf1ebdc, panel: 0x16402f, floor: 0xb7c0ca, accent: 0x1d4a37, glow: 0xffffff },
  { name: 'Әуезов театры', title: 'М. Әуезов театры', hall: 'theatre', sign: [0x4c3424, 2.5], wall: 0xf0e4cc, panel: 0x8c2a38, floor: 0xcdb497, accent: 0xb48e66, glow: 0xffe9c0 },
  { name: 'Байқоңыр', hall: 'baik', sign: [0xffffff, 1.95], wall: 0xdfe3e8, panel: 0x1a62b4, floor: 0x7d88a4, accent: 0x1f66b8, glow: 0xe8f2ff },
  { name: 'Абай', hall: 'abay', sign: [0x4a3020, 2.5], wall: 0xf4f0e6, panel: 0xc9ab7c, floor: 0xd8cab0, accent: 0x7a5238, glow: 0xfff0d0 },
  { name: 'Алмалы', hall: 'almaly', sign: [0x4a3020, 2.4], wall: 0xf4efe0, panel: 0x94aa7e, floor: 0xccd0b2, accent: 0x6a4836, glow: 0xfff6d8 },
  { name: 'Жібек Жолы', hall: 'silk', sign: [0x3c2a20, 2.35], wall: 0xf2ead6, panel: 0xb98a5a, floor: 0xd3b88f, accent: 0x5e463a, glow: 0xfff0cc },
  { name: 'Райымбек батыр', hall: 'ray', sign: [0x4a3020, 2.4], wall: 0xf0ece4, panel: 0x7c5240, floor: 0xbfa48a, accent: 0x9a7858, glow: 0xffffff },
];
export const LAST = STATIONS.length - 1;
export const LEG = 36, DWELL = 15, EVERY = 72, FAR = 260; // от станции до станции, стоянка, через сколько поезд, длина перегона
const RIDE = LEG - DWELL, PUSH = 2.6;
const TOP = (RIDE - Math.sqrt(RIDE * RIDE - (4 * FAR) / PUSH)) / 2 * PUSH; // скорость, чтобы успеть ровно за RIDE
export const rode = (t) => rideAt(t, FAR, TOP, PUSH);
export const checkRide = () => rideTime(FAR, TOP, PUSH) - RIDE;
const LATE = 27; // встречные поезда приходят не разом
const mod = (a, n) => ((a % n) + n) % n;

// dir 0 — к Райымбеку, 1 — к Момышулы. leg — которая по счёту станция поезда
export const station = (dir, leg) => (dir ? LAST - leg : leg);
const legOf = (dir, i) => (dir ? LAST - i : i);
// поезд у станции i: d — сколько метров до (минус) или после платформы, трогается ли; k — номер рейса
export function trainAt(dir, i, time) {
  const leg = legOf(dir, i), at = time - dir * LATE - leg * LEG, k = Math.floor(at / EVERY), t = mod(at, EVERY);
  if (t < DWELL) return { dir, k, d: 0, v: 0, open: t > 1 && t < DWELL - 2.2, left: DWELL - t, here: true };
  if (t < DWELL + RIDE && leg < LAST) {
    const [d, v] = rode(t - DWELL);
    return { dir, k, d, v, open: false, here: false };
  }
  if (t > EVERY - RIDE && leg > 0) {
    const [d, v] = rode(t - EVERY + RIDE);
    return { dir, k: k + 1, d: d - FAR, v, open: false, here: false, left: EVERY - t };
  }
  return { dir, k: k + 1, d: null, v: 0, open: false, here: false, left: EVERY - t };
}
// где рейс k: станция from, d — сколько отъехали; done — рейс закончен
export function tripAt(dir, k, time) {
  const t = time - dir * LATE - k * EVERY, leg = Math.floor(t / LEG), into = t - leg * LEG;
  if (leg < 0 || leg > LAST || (leg === LAST && into >= DWELL - 1)) return { done: true, i: station(dir, Math.max(0, Math.min(LAST, leg))) };
  const here = into < DWELL, [d, v] = here ? [0, 0] : rode(into - DWELL);
  return { done: false, i: station(dir, leg), next: leg < LAST ? station(dir, leg + 1) : -1, here, open: here && into > 1 && into < DWELL - 2.2, d, v, left: here ? DWELL - into : LEG - into };
}
export const wait = (dir, i, time) => mod(legOf(dir, i) * LEG + dir * LATE - time, EVERY); // через сколько придёт поезд

// ---------- где стоит комната и что в ней твёрдое ----------
export const HERE = { x: -1000, z: 0 }, WEST = -700; // левее WEST — метро
export const TRACK = 7.12, EDGE = 5.5, HALF = 31, CAR = 20, DOORS = [-7.35, -2.45, 2.45, 7.35], CARS = [-20, 0, 20];
const OPEN = 0.72, WIDE = 1.5, SEAT = 0.68, R = 0.28;
// где человек: 'hall' на платформе, 0 и 1 — в поезде этого пути
export const sideOf = (dir) => (dir ? 1 : -1); // к Райымбеку (+z) — путь по правую руку, это −x
export const zone = (x) => (Math.abs(x - HERE.x) > EDGE + 0.06 ? (x < HERE.x ? 0 : 1) : 'hall');
const doorAt = (z) => CARS.some((c) => DOORS.some((d) => Math.abs(z - c - d) < OPEN));
// что стоит посреди зала: posts — колонны, gaps — арки в стене между залами [середины, полширины], pillars — тумбы, benches — лавки
const ROW = Array.from({ length: 8 }, (_, k) => -27.125 + 7.75 * k), MIDDLE = [-19, -7, 7, 19], PIERS = [-23.25, -7.75, 7.75, 23.25];
const arches = { gaps: [ROW, 1.2], piers: PIERS };
export const HALLS = {
  columns: { posts: ROW, benches: MIDDLE }, frame: { posts: ROW, benches: MIDDLE }, rings: { benches: MIDDLE }, alatau: { benches: MIDDLE }, ray: { pillars: [-19, 0, 19] },
  silk: arches, almaly: arches, abay: arches, theatre: arches, baik: { gaps: [Array.from({ length: 10 }, (_, k) => -27.9 + 6.2 * k), 1] },
};
export const PIER = [3, 3.8]; // стена между залами: от и до, от оси
export const inArch = (hall, z) => !HALLS[hall].gaps || HALLS[hall].gaps[0].some((g) => Math.abs(z - g) < HALLS[hall].gaps[1]);
// можно ли стоять: open — [двери пути 0, двери пути 1], hall — какой это зал
export function blocked(x, z, { open = [false, false], hall = 'rings', ride = null } = {}) {
  const a = x - HERE.x, side = Math.abs(a), dir = a < 0 ? 0 : 1;
  const inner = TRACK - WIDE; // борт вагона у платформы
  if (side > EDGE - 0.02 - R) {
    if (side < inner + 0.1 + R) return !(open[dir] && doorAt(z)) || CARS.some((c) => DOORS.some((d) => Math.abs(Math.abs(z - c - d) - OPEN) < R * 0.5)); // порог: только через открытую дверь
    if (ride === null && !open[dir]) return true;
    if (side > TRACK + WIDE - 0.1 - R) return true;
    const near = CARS.reduce((p, c) => (Math.abs(z - c) < Math.abs(z - p) ? c : p)), b = z - near;
    if (Math.abs(z) > CARS[2] + 9.7 - R) return true;
    if (Math.abs(b) > 9.7 - R) return Math.abs(side - TRACK) > 0.78 - R; // переход между вагонами
    const seat = !DOORS.some((d) => Math.abs(b - d) < OPEN + 0.14) && Math.abs(b) < 9.3; // диваны между дверями
    return seat && Math.abs(side - TRACK) > WIDE - SEAT - R + 0.12;
  }
  if (z > HALF - R - 0.1) return true;
  const up = -HALF - z; // сколько прошёл к эскалатору
  if (up > -0.72 - R && side < 3.5) return up > GONE + 1 || !LANES.some((l) => Math.abs(a - l) < 0.64 - R); // между поручнями
  if (z < -HALF + 0.2 + R) return true;
  const { posts, gaps, piers, pillars, benches } = HALLS[hall];
  if (benches?.some((b) => side < 0.62 + R && Math.abs(z - b) < 1.7 + R)) return true;
  if (pillars?.some((b) => side < 0.95 + R && Math.abs(z - b) < 0.95 + R)) return true;
  if (posts?.some((b) => Math.abs(side - 3.3) < 0.48 + R && Math.abs(z - b) < 0.48 + R)) return true;
  if (gaps && side > PIER[0] - R + 0.1 && side < PIER[1] + R && !gaps[0].some((g) => Math.abs(z - g) < gaps[1] - R + 0.06)) return true;
  return !!piers?.some((b) => side > 2.58 - R && side < PIER[1] && Math.abs(z - b) < 1.1 + R);
}
// места: в зале лавки, в вагоне диваны
export function hallSeats(hall) {
  const { benches = [], piers = [], pillars = [] } = HALLS[hall], at = (x, z, ry, y = 0.03) => ({ x: HERE.x + x, z, ry, y });
  return [
    ...benches.flatMap((z) => [-1, 0, 1].flatMap((k) => [-1, 1].map((s) => at(s * 0.35, z + k * 1.1, (s * Math.PI) / 2)))),
    ...piers.flatMap((z) => [-0.5, 0.5].flatMap((k) => [-1, 1].map((s) => at(s * 2.8, z + k, (-s * Math.PI) / 2)))),
    ...pillars.flatMap((z) => [0, 1, 2, 3].map((k) => at(Math.sin((k * Math.PI) / 2) * 0.62, z + Math.cos((k * Math.PI) / 2) * 0.62, (k * Math.PI) / 2))),
  ];
}
export const carSeats = (dir) => CARS.flatMap((c) => [-4.9, 0, 4.9].flatMap((b) => [-1.2, -0.4, 0.4, 1.2].flatMap((k) => [-1, 1].map((s) => ({ x: HERE.x + sideOf(dir) * TRACK + s * (WIDE - 0.42), z: c + b + k, ry: (-s * Math.PI) / 2, y: 0.06 })))));
// ---------- эскалатор: левая лента идёт вниз, две правые вверх ----------
export const LANES = [-2.15, 0, 2.15], GONE = 9.5, TREAD = 0.42, BELT = 0.85, RUN = 17; // где середины лент; где выход; длина ступени; скорость; длина шахты
export const rise = (d) => (d <= 1 ? 0 : d < 2.4 ? (0.547 * (d - 1) ** 2) / 2.8 : 0.547 * (d - 1.7)); // d — метров от зала
export const climb = (z) => rise(-HALF - z);
export const onStairs = (x, z) => z < -HALF - 0.9 && zone(x) === 'hall';
export const laneOf = (x) => LANES.reduce((p, l) => (Math.abs(x - HERE.x - l) < Math.abs(x - HERE.x - p) ? l : p));
export const laneWay = (lane) => (lane < 0 ? -1 : 1); // 1 — вверх, к выходу
export const TREADS = 38, LOOP = TREADS * TREAD;
// ступени одной ленты сейчас: где середина ступени k и на какой ступени стоит человек в d метрах от зала
export const treadAt = (lane, k, time) => 0.9 + mod(k * TREAD + laneWay(lane) * time * BELT, LOOP);
export function treadUnder(lane, d, time) {
  const from = 0.9 + mod(laneWay(lane) * time * BELT, TREAD);
  return rise(from + Math.round((d - from) / TREAD) * TREAD);
}

// где ждут поезд и по каким точкам идут с платформы к эскалатору: вдоль края, через первую арку, к ленте
export const WAIT = 4.6; // от оси зала
export function wayOut(hall, dir, z, lane) {
  const { gaps } = HALLS[hall], across = gaps ? gaps[0][0] : -HALF + 1.8, x = sideOf(dir) * WAIT;
  return [[x, z], [x, across], [lane, across], [lane, -HALF - 0.9], [lane, -HALF - 9]];
}

// ключ места: m3 — зал третьей станции, t0-25 — рейс 25 к Райымбеку
export const isPlace = (at) => typeof at === 'string' && (/^t[01]-\d{1,9}$/.test(at) || (/^m\d{1,2}$/.test(at) && +at.slice(1) <= LAST));
