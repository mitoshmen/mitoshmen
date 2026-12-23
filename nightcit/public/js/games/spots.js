// Где стоит игровой зал и его столы. Общее для города и сервера.
export const GAMES = { x: 20, z: 46, w: 18, d: 20 };
export const SPOTS = {
  pool: { x: 23.5, z: 50.5, title: '🎱 Бильярд' },
  cards: { x: 23.5, z: 41.5, title: '🃏 Бір!' },
  togyz: { x: 15.5, z: 50.5, title: '🟤 Тоғызқұмалақ' },
};
export const NEAR = 3.4;
export const tableNear = (p) => Object.keys(SPOTS).find((k) => Math.hypot(SPOTS[k].x - p.x, SPOTS[k].z - p.z) < NEAR) ?? null;
