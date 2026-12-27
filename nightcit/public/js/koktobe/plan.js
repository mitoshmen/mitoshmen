// Парк на Көк-Төбе без графики: где можно ходить, рельсы горки, места. Работает и в Node.
export const X0 = 600; // парк стоит в стороне от городских помещений: x игры = X0 + x парка
export const DECK = 146; // смотровая телебашни над площадкой
// парк как «заведение» езды: вход у нижней станции канатки
export const HILL = { id: 'koktobe', title: 'Көк-Төбе', about: 'канатка, горка, колесо, телебашня', mark: 'cablecar', room: [X0 - 180, -300, X0 + 60, 300], at: [X0 - 19.5, -47], yaw: -2.5 };

// что есть в парке: x, z — где стоять, r — с какого расстояния предлагать, look — куда повернуться
export const SPOTS = [
  { id: 'down', title: 'Канатка вниз', text: '🚡 В город', x: -19.8, z: -50, r: 3.2, look: Math.PI / 2 },
  { id: 'look1', title: 'Бинокли на город', text: '🔭 Смотреть', x: -8, z: -63.6, r: 2.4, look: 0.3, turn: Math.PI },
  { id: 'look2', text: '🔭 Смотреть', x: 6, z: -63.6, r: 2.4, look: 0, turn: Math.PI },
  { id: 'look3', text: '🔭 Смотреть', x: -43.6, z: -14, r: 2.4, look: Math.PI / 2, turn: -Math.PI / 2 },
  { id: 'wish', title: 'Фонтан желаний', text: '🪙 Загадать желание', x: 2, z: -24, r: 6, stand: [2, -18.5], look: 0 },
  { id: 'cafe', title: 'Кафе', text: '☕ Горячее какао', x: -23, z: -20, r: 3, look: Math.PI / 2 },
  { id: 'band', title: 'Музыканты на скамейке', x: 14, z: -10.4, r: 0, stand: [14, -5], look: 0 },
  { id: 'wheel', title: 'Колесо обозрения', text: '🎡 Прокатиться', x: -26, z: 8, r: 4.2, look: Math.PI / 2 },
  { id: 'coaster', title: 'Горка по склону', text: '🛷 Поехали с горы', x: -41.2, z: 40, r: 4, look: Math.PI / 2 },
  { id: 'shoot', title: 'Тир', text: '🎯 Стрелять', x: 27, z: 10, r: 4.4, look: -Math.PI / 2 },
  { id: 'climb', title: 'Скалодром', text: '🧗 Лезть наверх', x: 30.6, z: 34.3, r: 3.6, look: -Math.PI / 2 },
  { id: 'bump', title: 'Автодром', text: '🚗 Сесть в машинку', x: 2, z: 43, r: 4.2, look: Math.PI },
  { id: 'farm', title: 'Ферма', text: '🥕 Покормить', x: 21.4, z: 60, r: 4, look: -Math.PI / 2 },
  { id: 'up', title: 'Телебашня', text: '🛗 Наверх, 146 м', x: 0, z: 149.6, r: 4, look: Math.PI },
  { id: 'back', text: '🛗 Вниз', x: 0, z: 153.6, r: 3.4, stand: [0, 151.4], high: true, look: 0 },
  { id: 'look4', text: '🔭 Смотреть', x: -7.6, z: 153.4, r: 2.4, high: true, look: 0.8, turn: Math.PI + 0.75 },
  { id: 'look5', text: '🔭 Смотреть', x: 7.6, z: 153.4, r: 2.4, high: true, look: -0.8, turn: Math.PI - 0.75 },
];

const smooth = (t) => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));

export function createGround(plan) {
  const [z1, z2, high] = plan.rise, [tx, tz] = plan.tower, ring = plan.plateau;
  const walk = (z) => high * smooth((z - z1) / (z2 - z1));
  const top = walk(tz) + DECK;
  // координаты парка, y — где игрок сейчас
  const floorAt = (x, z, y) => (y > 60 ? top : walk(z));
  const inside = (x, z) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[j];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
    }
    return odd;
  };
  const nearEdge = (x, z, gap) => ring.some(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < gap;
  });
  function blocked(x, z, y = 0, gap = 0.45) {
    if (y > 60) {
      const r = Math.hypot(x - tx, z - tz);
      return r < 6.4 + gap || r > 12.3 - gap;
    }
    if (!inside(x, z) || nearEdge(x, z, gap)) return true;
    return plan.rects.some(([ax, az, bx, bz, h]) => y < h + (az > 140 ? high : 0) && x > ax - gap && x < bx + gap && z > az - gap && z < bz + gap)
      || plan.circles.some(([cx, cz, r, h]) => y < h && Math.hypot(x - cx, z - cz) < r + gap);
  }
  // пускаем ли камеру: вершина открыта, мешают только постройки
  const solid = (x, z, y) => (y > 60 ? Math.hypot(x - tx, z - tz) < 6.6 : plan.rects.some(([ax, az, bx, bz, h]) => y < h + (az > 140 ? high : 0) && x > ax - 0.2 && x < bx + 0.2 && z > az - 0.2 && z < bz + 0.2) || y < walk(z) + 0.3);
  return { walk, top, floorAt, blocked, solid, inside };
}

// рельсы: точка, направление и уклон по пройденным метрам
export function createTrack(plan) {
  const p = plan.track, n = p.length, at = [0];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const long = at[n];
  const point = (s) => {
    s = ((s % long) + long) % long;
    let lo = 0, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (at[mid] <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - at[lo]) / (at[lo + 1] - at[lo]), a = p[lo], b = p[(lo + 1) % n];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const slope = (s) => (point(s + 1)[1] - point(s - 1)[1]) / 2;
  return { long, point, slope, bottom: at[plan.lift[0]], top: at[plan.lift[1]] };
}

// тележка: тяжесть, трение, воздух, тормоз; на подъёме тянет цепь
export function rollCart(track, cart, dt, brake) {
  const lifting = cart.s >= track.bottom && cart.s < track.top;
  if (lifting) cart.v += (9 - cart.v) * Math.min(1, dt * 2);
  else {
    cart.v += (-9.81 * track.slope(cart.s) - 0.18 - cart.v * cart.v * 0.0042 - (brake ? 7 : 0)) * dt;
    cart.v = Math.max(brake ? 1.5 : 3, cart.v);
  }
  cart.s += cart.v * dt;
  if (!cart.time && cart.s >= track.bottom) cart.time = cart.clock;
  cart.clock += dt;
  return lifting;
}
