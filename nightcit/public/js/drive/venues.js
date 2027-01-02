// Заведения игры на карте: где стоят, где парковка, куда попадаешь внутри. Помещения у всех городов общие, участки свои.
import { TOWN } from './towns.js';
// x, z — середина здания, h — куда смотрит фасад; w, d — участок; edge — от середины до края дороги.
// room — помещение в городской сцене, at — место сразу за дверью, yaw — куда смотрит камера.
const venue = (v) => ({ venue: true, edge: v.d / 2 + 24, ...v });
const ALMATY = [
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
const PUMPS = [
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
// участки в остальных городах: свободные места у настоящих улиц, на карте города заведений с такими именами там нет
const sited = (spots) => spots.map(({ id, ...at }) => ({ ...ALMATY.find((v) => v.id === id), ...at }));
const PLOTS = {
  almaty: { venues: ALMATY, stations: PUMPS },
  astana: {
    venues: sited([
      { id: 'club', model: 'nightclub', img: 'nightclub', title: 'Ночной клуб', about: 'Қабанбай батыр: танцпол, бар, VIP', x: -1168.5, z: 783.4, h: -1.682 },
      { id: 'hall', x: -1633.1, z: -2.6, h: -0.268 },
      { id: 'library', x: 2302.2, z: 462.3, h: 2.737 },
      { id: 'cinema', x: -1762.3, z: 3612.4, h: 1.348 },
      { id: 'games', x: 747.9, z: -3170.7, h: 2.687 },
      { id: 'park', x: -635.7, z: -1781.4, h: 1.198 },
    ]),
    stations: [
      station({ id: 'azs1', street: 'Түркістан көшесі', x: 151.2, z: 411.6, h: -1.807 }),
      station({ id: 'azs2', street: 'Сығанақ көшесі', x: -3306.5, z: 70.1, h: 2.96 }),
      station({ id: 'azs3', street: 'Тұрар Рысқұлов көшесі', x: -1563.7, z: 4975.8, h: 2.905 }),
      station({ id: 'azs4', street: 'Қаныш Сәтбаев көшесі', x: 2788.4, z: -2270.4, h: -1.126 }),
      station({ id: 'azs5', street: 'Ықылас Дүкенұлы көшесі', x: -764.3, z: -5396.9, h: -2.956 }),
      station({ id: 'azs6', street: 'Жұмекен Нәжімеденов көшесі', x: 4586, z: 1555.6, h: -0.243 }),
      station({ id: 'azs7', street: 'Керей, Жәнібек хандар көшесі', x: 1635.1, z: 2917, h: 2.436 }),
    ],
  },
  shymkent: {
    venues: sited([
      { id: 'club', model: 'nightclub', img: 'nightclub', title: 'Ночной клуб', about: 'Рысқұлбеков көшесі: танцпол, бар, VIP', x: -579.4, z: 159.8, h: 1.265 },
      { id: 'hall', x: 1288.4, z: -1507.7, h: 1.263 },
      { id: 'library', x: -1006.5, z: 371.8, h: -1.161 },
      { id: 'cinema', x: -1033.3, z: 1391.3, h: -0.751 },
      { id: 'games', x: 401.7, z: 1632, h: -1.858 },
      { id: 'park', x: 1267.3, z: -2152.3, h: -1.489 },
    ]),
    stations: [
      station({ id: 'azs1', street: 'Төреқұлов көшесі', x: 63, z: 278.7, h: 2.836 }),
      station({ id: 'azs2', street: 'улица Гагарина', x: -5325.8, z: -716.9, h: 2.482 }),
      station({ id: 'azs3', street: 'улица Шаяхметова', x: 3584.7, z: -2192.4, h: -1.824 }),
      station({ id: 'azs4', street: 'Сайрамская улица', x: 3222.9, z: 2948.8, h: -2.67 }),
      station({ id: 'azs5', street: 'улица Исмаилова', x: -2535.9, z: 2840.9, h: 2.957 }),
      station({ id: 'azs6', street: 'Шұбаркөл көшесі', x: -6.1, z: -4856.4, h: 2.825 }),
    ],
  },
  taraz: {
    venues: sited([
      { id: 'club', model: 'nightclub', img: 'nightclub', title: 'Ночной клуб', about: 'Қазыбек Би көшесі: танцпол, бар, VIP', x: 707.4, z: 256.7, h: 3.128 },
      { id: 'hall', x: -1140.6, z: 1129.3, h: 0.860 },
      { id: 'library', x: -165.4, z: -548, h: 2.511 },
      { id: 'cinema', x: 1033.6, z: 464.1, h: 2.645 },
      { id: 'games', x: 63.4, z: -420.6, h: 2.729 },
      { id: 'park', x: 1045.2, z: -2813.2, h: -1.208 },
    ]),
    stations: [
      station({ id: 'azs1', street: 'Қазыбек би көшесі', x: -169.2, z: 211.2, h: 0.076 }),
      station({ id: 'azs2', street: 'Саңырақ батыр көшесі', x: -4068.5, z: 897.9, h: 2.141 }),
      station({ id: 'azs3', street: 'улица Косанова', x: 3987.1, z: -1294.2, h: 1.626 }),
      station({ id: 'azs4', street: 'Байзақ батыр көшесі', x: 626, z: 3210.5, h: -2.497 }),
      station({ id: 'azs5', street: 'Қасымбеков көшесі', x: -651.5, z: -3735.7, h: -1.217 }),
      station({ id: 'azs6', street: 'улица Жангелдина', x: 3531.8, z: 2140.9, h: -2.664 }),
    ],
  },
  turkistan: {
    venues: sited([
      { id: 'club', model: 'nightclub', img: 'nightclub', title: 'Ночной клуб', about: 'Әл-Фараби көшесі: танцпол, бар, VIP', x: 1006.3, z: -854.2, h: -2.001 },
      { id: 'hall', x: -1526.6, z: 820.8, h: -0.714 },
      { id: 'library', x: 791.7, z: -2185.2, h: -1.785 },
      { id: 'cinema', x: 2295.3, z: 357.4, h: -2.202 },
      { id: 'games', x: -1032.1, z: -862.9, h: 0.559 },
      { id: 'park', x: 2539.8, z: 480.5, h: -0.272 },
    ]),
    stations: [
      station({ id: 'azs1', street: 'әл-Фараби көшесі', x: 871, z: -1377.1, h: -1.316 }),
      station({ id: 'azs2', street: 'улица Жарылкапова', x: -3892.8, z: -761.9, h: 0.294 }),
      station({ id: 'azs3', street: 'улица Коркыт ата', x: 4578.7, z: -1084.6, h: 2.462 }),
      station({ id: 'azs4', street: 'улица Тараз', x: 5382.1, z: 1582.4, h: -2.028 }),
      station({ id: 'azs5', street: 'Кентауский выезд', x: -1024.3, z: -3099, h: 2.24 }),
      station({ id: 'azs6', street: 'улица Сары жылга', x: 2083.7, z: 2541.2, h: -0.474 }),
    ],
  },
  dubai: {
    venues: sited([
      { id: 'club', model: 'nightclub', img: 'nightclub', title: 'Ночной клуб', about: 'Al Badaa Street: танцпол, бар, VIP', x: 584.5, z: -1415.1, h: -2.128 },
      { id: 'hall', x: -2888.6, z: 874.8, h: -2.02 },
      { id: 'library', x: 1929.2, z: -2240.4, h: -0.568 },
      { id: 'cinema', x: 536.5, z: 493.1, h: -0.651 },
      { id: 'games', x: -297.1, z: -1719.7, h: -2.126 },
      { id: 'park', x: -913.7, z: 260.6, h: 2.457 },
    ]),
    stations: [
      station({ id: 'azs1', street: 'Marasi Drive', x: 387.8, z: 791, h: -3.101 }),
      station({ id: 'azs2', street: 'Umm Al Sheif Street', x: -4091.2, z: 2632.9, h: 2.541 }),
      station({ id: 'azs3', street: 'Zabeel Street', x: 3478.2, z: -3512.7, h: -2.099 }),
      station({ id: 'azs4', street: 'Creek Boulevard', x: 4133.9, z: 1714.1, h: 0.026 }),
      station({ id: 'azs5', street: 'Al Beteel Street', x: -5955.5, z: 4626, h: 0.909 }),
      station({ id: 'azs6', street: '77b Street', x: -1321.9, z: -1993, h: 2.66 }),
    ],
  },
};
export const plotsOf = (town) => PLOTS[town] ?? PLOTS.almaty;
export const { venues: VENUES, stations: STATIONS } = plotsOf(TOWN);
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
