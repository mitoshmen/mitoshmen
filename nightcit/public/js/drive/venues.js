// Заведения игры на карте Алматы: где стоят, где парковка, куда попадаешь внутри.
// x, z — середина здания, h — куда смотрит фасад; w, d — участок; edge — от середины до края дороги.
// room — помещение в городской сцене, at — место сразу за дверью, yaw — куда смотрит камера.
const venue = (v) => ({ venue: true, edge: v.d / 2 + 24, ...v });
export const VENUES = [
  venue({ id: 'club', title: 'Клуб «NightCit»', about: 'танцпол, бар, VIP', x: 4058.4, z: 1170.9, h: 3.091, w: 42, d: 34, room: [-46, 27, -12, 57], at: [-18.5, 42], yaw: Math.PI / 2 }),
  venue({ id: 'hall', title: 'Тойхана «Шаңырақ»', about: 'той с тамадой', x: 2314.1, z: 2519.3, h: 0.788, w: 50, d: 38, room: [-13, -40, 13, -20], at: [0, -26], yaw: 0 }),
  venue({ id: 'library', title: 'Кітапхана', about: 'стихи Абая', x: 2391.7, z: -262.7, h: -3.05, w: 48, d: 34, room: [-29, -13, -9, 5], at: [-14.5, -4], yaw: Math.PI / 2 }),
  venue({ id: 'cinema', title: 'Кинотеатр VIP', about: 'фильмы по расписанию', x: -653.5, z: 361.5, h: 0.098, w: 46, d: 38, room: [-29, 8, -9, 26], at: [-13.6, 17], yaw: Math.PI / 2 }),
  venue({ id: 'games', title: 'Ойын залы', about: 'бильярд, карты, шахматы', x: 1670.9, z: -1530.9, h: -1.483, w: 38, d: 30, room: [11, 35, 35, 57], at: [16.2, 46], yaw: -Math.PI / 2 }),
  venue({ id: 'park', title: 'Парк и каток', about: 'коньки, колесо обозрения', x: 5871.9, z: -2115.8, h: 0.084, w: 82, d: 62, room: [7.5, -59, 104, 59], at: [15.5, 14], yaw: -Math.PI / 2 }),
];

// точка участка в координатах карты: a — вправо от фасада, b — вперёд, к дороге
export const spotOf = (v, a, b) => ({ x: v.x + Math.cos(v.h) * a + Math.sin(v.h) * b, z: v.z - Math.sin(v.h) * a + Math.cos(v.h) * b });
export function localOf(v, x, z) {
  const dx = x - v.x, dz = z - v.z;
  return [dx * Math.cos(v.h) - dz * Math.sin(v.h), dx * Math.sin(v.h) + dz * Math.cos(v.h)];
}
export const lot = (v) => ({ from: v.edge - 20, to: v.edge - 8, half: v.w / 2 }); // парковка вдоль фасада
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
