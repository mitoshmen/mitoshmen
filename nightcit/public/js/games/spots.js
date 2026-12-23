// Где стоит игровой зал и его столы. Общее для города и сервера.
export const GAMES = { x: -30, z: -30, w: 24, d: 18 };
export const SPOTS = {
  pool: { x: -35, z: -33, title: '🎱 Бильярд' },
  cards: { x: -25, z: -33, title: '🃏 Бір!' },
  togyz: { x: -35, z: -25.5, title: '🟤 Тоғызқұмалақ' },
};
export const NEAR = 3.4;
export const tableNear = (p) => Object.keys(SPOTS).find((k) => Math.hypot(SPOTS[k].x - p.x, SPOTS[k].z - p.z) < NEAR) ?? null;
