// Что игроки сломали на улицах: деревья, столбы, отбойники. Список общий, запись живёт четыре минуты, хранится только в памяти.
const LIFE = 240_000, MOST = 160, REACH = 16;
const NAMES = new Set(['tree', 'rail', 'road_lamp', 'traffic_light', 'park_lamp', 'sign_stop', 'atm', 'charger', 'dumpster', 'parked_a', 'parked_b', 'parked_c', 'parked_d', 'parked_e', 'parked_f', 'fence', 'fence_bars', 'fence_sheet', 'fence_brick', 'bench', 'bin']);

export class Wrecks {
  constructor() { this.list = new Map(); } // город и место → запись

  // m от игрока за рулём; возвращает чистую запись или null
  add(player, m, now = Date.now()) {
    const { n, x, z, d, f, a } = m ?? {}, car = player?.drive;
    if (!car || car.f || !NAMES.has(n) || ![x, z, d, f, a].every(Number.isFinite)) return null;
    if (Math.hypot(car.x - x, car.z - z) > REACH) return null; // сломать можно только то, что рядом
    const one = { n, x, z, d: d % (Math.PI * 2), f: Math.max(0, Math.min(60, f)), a: Math.max(-2.5, Math.min(2.5, a)) };
    const key = `${player.town ?? 'almaty'}:${n}:${Math.round(x)}:${Math.round(z)}`;
    this.list.delete(key);
    this.list.set(key, { ...one, at: now, town: player.town ?? 'almaty' });
    if (this.list.size > MOST) this.list.delete(this.list.keys().next().value);
    return one;
  }

  // для вошедшего: сколько миллисекунд назад это случилось
  all(now = Date.now(), town = 'almaty') {
    for (const [key, { at }] of this.list) if (now - at > LIFE) this.list.delete(key);
    return [...this.list.values()].filter((v) => v.town === town).map(({ at, town: _, ...one }) => ({ ...one, ago: now - at }));
  }
}
