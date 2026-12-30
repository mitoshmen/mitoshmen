// Залы за дверями на улицах: лаунж-бар, мейрамхана, два банка, фитнес. Числа помещений — метры из tools/build_halls.py:
// x вправо, y вглубь от входа. Работает и в Node: сервер берёт отсюда, где может стоять гость.
export const SCALE = 1.3, RADIUS = 0.3, NEAR = -40; // колледж стоит у z = 0, залы — дальше NEAR
const hall = (id, title, about, w, d, high, z, kinds) => ({
  id: `hall-${id}`, hall: id, title, about, w, d, high: high * SCALE, z, kinds,
  room: [200 - (w / 2) * SCALE, z - d * SCALE, 200 + (w / 2) * SCALE, z], at: null, yaw: 0,
});
export const HALLS = {
  lounge: hall('lounge', 'Лаунж-бар', 'диваны, бар, официант', 16, 12, 3.5, -80, ['shop_lounge']),
  restaurant: hall('restaurant', 'Мейрамхана', 'казахская кухня, официант', 18, 14, 4, -130, ['shop_restaurant']),
  kaspi: hall('kaspi', 'Каспий', 'банкоматы, постамат, менеджеры', 14, 12, 3.5, -180, ['shop_kaspi']),
  freedom: hall('freedom', 'Freedom', 'банк и биржа', 14, 12, 3.6, -230, ['shop_freedom']),
  gym: hall('gym', 'Фитнес-клуб', 'тренажёры работают, можно заниматься', 20, 16, 4.2, -280, ['shop_gym']),
};
export const place = (h, x, y) => ({ x: 200 + x * SCALE, z: h.z - y * SCALE });
export const local = (h, x, z) => [(x - 200) / SCALE, (h.z - z) / SCALE];
for (const h of Object.values(HALLS)) {
  const p = place(h, 0, 2.1);
  h.at = [p.x, p.z];
}
const BY_KIND = Object.fromEntries(Object.values(HALLS).flatMap((h) => h.kinds.map((k) => [k, h])));
export const hallOf = (kind) => BY_KIND[kind] ?? null;
export const hallAt = (x, z) => Object.values(HALLS).find((h) => z < h.z + 3 && z > h.room[1] - 6 && Math.abs(x - 200) < 20) ?? null;
// где подают: заказ принимают только там
export const serves = (x, z) => ['lounge', 'restaurant'].includes(hallAt(x, z)?.hall);
// куда сервер пускает гостя: ближайший зал, не дальше стен
export function keep(x, z) {
  const h = Object.values(HALLS).sort((a, b) => Math.abs(z - (a.room[1] + a.z) / 2) - Math.abs(z - (b.room[1] + b.z) / 2))[0];
  return { x: Math.max(h.room[0], Math.min(h.room[2], x)), y: 0, z: Math.max(h.room[1], Math.min(h.z + 2, z)) };
}

// ---------- фитнес ----------
export const MOVES = {
  'running-treadmill': 'Бег', 'walking-treadmill': 'Ходьба', 'elliptical-trainer': 'Эллипс', 'bicycling-stationary': 'Велотренажёр', 'step-mill': 'Лестница', 'rowing-stationary': 'Гребля',
  'wide-grip-lat-pulldown': 'Тяга сверху', butterfly: 'Бабочка', 'leverage-chest-press': 'Жим от груди', 'leg-extensions': 'Разгибание ног', 'seated-cable-rows': 'Тяга к поясу', 'leg-press': 'Жим ногами',
  'smith-machine-squat': 'Присед в Смите', 'barbell-bench-press-medium-grip': 'Жим лёжа', 'seated-dumbbell-press': 'Жим гантелей', 'dumbbell-bicep-curl': 'Подъём на бицепс', 'kettlebell-swing': 'Махи гирей', 'barbell-squat': 'Присед со штангой',
};
// на кардио считают время, на остальных — повторы
export const CARDIO = new Set(['running-treadmill', 'walking-treadmill', 'elliptical-trainer', 'bicycling-stationary', 'step-mill', 'rowing-stationary']);
export const SET = 10; // повторов в подходе
export const effort = (name, time, long) => (CARDIO.has(name) ? `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}` : `${Math.floor(time / long)} повт.`);
