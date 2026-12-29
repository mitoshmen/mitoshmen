// Метро: станции настоящей линии, расписание поездов и план зала и вагона. Общее для экрана и сервера, без графики.
// Поезда идут по часам сервера: у всех игроков один и тот же поезд стоит на одной и той же станции.
import { rideAt, rideTime } from '../drive/transit.js';

// цвета: стены, панели, пол, металл, свет; hall — убранство: кольца света или колонны с люстрами
export const STATIONS = [
  { name: 'Бауыржан Момышұлы', hall: 'columns', wall: 0xdfe0d2, panel: 0x5d7d62, floor: 0xc9cabd, accent: 0xb8913f, glow: 0xfff0cf },
  { name: 'Сарыарқа', hall: 'columns', wall: 0xf0dcb4, panel: 0xd9a75a, floor: 0xd9c49c, accent: 0xa8742c, glow: 0xffe2a8 },
  { name: 'Мәскеу', hall: 'rings', wall: 0xf1ece6, panel: 0xa83a3c, floor: 0xd8d0ca, accent: 0xc9a45a, glow: 0xfff2e2 },
  { name: 'Сайран', hall: 'rings', wall: 0xd9eef0, panel: 0x3c9aa6, floor: 0xb9d3d6, accent: 0xb9c6cc, glow: 0xd6f6ff },
  { name: 'Алатау', hall: 'rings', wall: 0xe4eaf0, panel: 0x5f7fa6, floor: 0xb7c0ca, accent: 0xaeb9c6, glow: 0xe6f1ff },
  { name: 'Әуезов театры', hall: 'columns', wall: 0xf3e4cf, panel: 0x8c2a38, floor: 0xcdb497, accent: 0xd0a048, glow: 0xffdfa6 },
  { name: 'Байқоңыр', hall: 'rings', wall: 0x5a6a94, panel: 0x2a3a6c, floor: 0x7d88a4, accent: 0x9fb4d8, glow: 0xa8d0ff },
  { name: 'Абай', hall: 'columns', wall: 0xf4ecdc, panel: 0xc9ab7c, floor: 0xd8cab0, accent: 0xc0933f, glow: 0xffe9c4 },
  { name: 'Алмалы', hall: 'rings', wall: 0xf0f0dc, panel: 0x94aa7e, floor: 0xccd0b2, accent: 0xc8503c, glow: 0xfff6d8 },
  { name: 'Жібек Жолы', hall: 'columns', wall: 0xf2dfbf, panel: 0xb98a5a, floor: 0xd3b88f, accent: 0x9c6a30, glow: 0xffdca4 },
  { name: 'Райымбек батыр', hall: 'columns', wall: 0xe9d9c4, panel: 0x7c5240, floor: 0xbfa48a, accent: 0xc79a4a, glow: 0xffe0b0 },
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
// можно ли стоять: open — [двери пути 0, двери пути 1], columns — зал с колоннами
export function blocked(x, z, { open = [false, false], columns = false, ride = null } = {}) {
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
  if ([-19, -7, 7, 19].some((b) => side < 0.62 + R && Math.abs(z - b) < 1.7 + R)) return true;
  if (!columns) return false;
  for (let k = 0; k < 8; k++) if (Math.abs(side - 3.3) < 0.48 + R && Math.abs(z - 27.1 + k * 7.75) < 0.48 + R) return true;
  return false;
}
// места: в зале лавки, в вагоне диваны
export const HALL_SEATS = [-19, -7, 7, 19].flatMap((z) => [-1, 0, 1].flatMap((k) => [-1, 1].map((s) => ({ x: HERE.x + s * 0.35, z: z + k * 1.1, ry: (s * Math.PI) / 2, y: 0.03 }))));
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

// ключ места: m3 — зал третьей станции, t0-25 — рейс 25 к Райымбеку
export const isPlace = (at) => typeof at === 'string' && (/^t[01]-\d{1,9}$/.test(at) || (/^m\d{1,2}$/.test(at) && +at.slice(1) <= LAST));
