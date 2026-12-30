// Заведения игры на карте Алматы: где стоят, где парковка, куда попадаешь внутри.
// x, z — середина здания, h — куда смотрит фасад; w, d — участок; edge — от середины до края дороги.
// room — помещение в городской сцене, at — место сразу за дверью, yaw — куда смотрит камера.
const venue = (v) => ({ venue: true, edge: v.d / 2 + 24, ...v });
export const VENUES = [
  venue({ id: 'club', title: 'Клуб «БХБ»', about: 'Құрманғазы көшесі: танцпол, бар, VIP', x: 4941.9, z: -761.5, h: -3.037, w: 42, d: 34, room: [-46, 27, -12, 57], at: [-18.5, 42], yaw: Math.PI / 2 }),
  venue({ id: 'hall', title: 'Тойхана «Шаңырақ»', about: 'той с тамадой', x: 2314.1, z: 2519.3, h: 0.788, w: 50, d: 38, room: [-13, -40, 13, -20], at: [0, -26], yaw: 0 }),
  venue({ id: 'library', title: 'Кітапхана', about: 'стихи Абая', x: 2391.7, z: -262.7, h: -3.05, w: 48, d: 34, room: [-29, -13, -9, 5], at: [-14.5, -4], yaw: Math.PI / 2 }),
  venue({ id: 'cinema', title: 'Кинотеатр VIP', about: 'фильмы по расписанию', x: -653.5, z: 361.5, h: 0.098, w: 46, d: 38, room: [-29, 8, -9, 26], at: [-13.6, 17], yaw: Math.PI / 2 }),
  venue({ id: 'games', title: 'Ойын залы', about: 'бильярд, карты, шахматы', x: 1670.9, z: -1530.9, h: -1.483, w: 38, d: 30, room: [11, 35, 35, 57], at: [16.2, 46], yaw: -Math.PI / 2 }),
  venue({ id: 'eventbar', title: 'Event Bar', about: 'Әл-Фараби: терраса, танцпол, бары', x: 3664.4, z: 1455.4, h: -2.399, w: 42, d: 34, room: [-50.3, -59.6, -21.7, -16.5], at: [-36, -18.2], yaw: 0 }),
  venue({ id: 'park', title: 'Парк и каток', about: 'коньки, колесо обозрения', x: 5871.9, z: -2115.8, h: 0.084, w: 82, d: 62, room: [7.5, -59, 104, 59], at: [15.5, 14], yaw: -Math.PI / 2 }),
];

// Заправки с мойкой и СТО: места нашёл tools/find_stations.mjs, модель — station() в tools/build_venues.py
const station = (v) => venue({ station: true, model: 'station', title: `АЗС, ${v.street}`, about: 'бензин, мойка, СТО', w: 40, d: 14, ...v });
export const STATIONS = [
  station({ id: 'azs1', street: 'Әуезов көшесі', x: 760.3, z: 537.3, h: 1.669 }),
  station({ id: 'azs2', street: 'Шығыс айналма жолы', x: 7394.8, z: -3405, h: 1.434 }),
  station({ id: 'azs3', street: 'Керей-Жәнібек хандар көшесі', x: 7257.7, z: 4577.9, h: -1.093 }),
  station({ id: 'azs4', street: 'Ангар көшесі', x: 621.4, z: -6938.8, h: -0.655 }),
  station({ id: 'azs5', street: 'Райымбек даңғылы', x: -6314, z: -260.1, h: -2.838 }),
  station({ id: 'azs6', street: 'Қарыбай батыр көшесі', x: -3066.9, z: 6794.2, h: -2.349 }),
  station({ id: 'azs7', street: 'Рысқұлов даңғылы', x: -2416.4, z: -3042, h: 0.456 }),
  station({ id: 'azs8', street: 'Талды көшесі', x: 2250.6, z: 6479.2, h: 1.034 }),
  station({ id: 'azs9', street: 'Луганский көшесі', x: 5570.1, z: 569.3, h: 1.984 }),
  station({ id: 'azs10', street: 'Саин көшесі', x: -3183.9, z: 2648.2, h: 2.16 }),
];
export const ISLANDS = [[-7, 17, 5.2, 1.1], [7, 17, 5.2, 1.1]]; // колонки: в них упирается машина

// точка участка в координатах карты: a — вправо от фасада, b — вперёд, к дороге
export const spotOf = (v, a, b) => ({ x: v.x + Math.cos(v.h) * a + Math.sin(v.h) * b, z: v.z - Math.sin(v.h) * a + Math.cos(v.h) * b });
export function localOf(v, x, z) {
  const dx = x - v.x, dz = z - v.z;
  return [dx * Math.cos(v.h) - dz * Math.sin(v.h), dx * Math.sin(v.h) + dz * Math.cos(v.h)];
}
export const lot = (v) => ({ from: v.edge - 20, to: v.edge - 8, half: v.w / 2 }); // парковка вдоль фасада
// чужие машины на парковке: [боком, вперёд, поворот, модель, цвет] — одинаковы у всех игроков
export function parkedAt(v) {
  if (v.station) return [];
  const { from, half } = lot(v), n = Math.floor((half - 7) / 2.9), out = [];
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
    const roll = Math.abs(Math.sin(v.x + k * 7.7 + s * 3.1) * 997) % 1;
    if (roll <= 0.62) out.push([s * (8.45 + k * 2.9), from + 2.7, roll < 0.3 ? 0 : Math.PI, Math.floor(roll * 311) % 6, Math.floor(roll * 97) % 6]);
  }
  return out;
}
const drives = (v) => [-1, 1].map((s) => s * (v.w / 2 - 6)); // два въезда
export const ENTRY = 7.5;

// асфальт парковки и въездов
export function paved(v, x, z, more = 0) {
  const [a, b] = localOf(v, x, z), { from, to, half } = lot(v);
  if (Math.abs(a) < half + more && b > from - more && b < to + more) return true;
  return b >= to && b < v.edge + 1.5 && drives(v).some((c) => Math.abs(a - c) < ENTRY / 2 + more);
}
// у какого заведения стоит машина
export const venueNear = (list, x, z) => list.find((v) => {
  const [a, b] = localOf(v, x, z), { from, to, half } = lot(v);
  return Math.abs(a) < half + 5 && b > from - 8 && b < to + 7;
});
export const inRoom = ([x1, z1, x2, z2], p, more = 0) => p.x > x1 - more && p.x < x2 + more && p.z > z1 - more && p.z < z2 + more;
