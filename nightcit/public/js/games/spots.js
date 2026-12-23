// Где стоит игровой зал и его столы. Общее для города и сервера.
export const GAMES = { x: 23, z: 46, w: 24, d: 22 };
export const SPOTS = {
  pool: { x: 23, z: 46, title: '🎱 Бильярд', sign: 'БИЛЬЯРД' },
  cards: { x: 30, z: 39.5, title: '🃏 Бір!', sign: 'БІР!' },
  durak: { x: 30, z: 52.5, title: '♠ Дурак', sign: 'ДУРАК' },
  chess: { x: 23, z: 39.5, title: '♞ Шахматы', sign: 'ШАХМАТ' },
  draughts: { x: 23, z: 52.5, title: '⛀ Шашки', sign: 'ДОЙБЫ · ШАШКИ' },
  domino: { x: 16, z: 39.5, title: '🁫 Домино', sign: 'ДОМИНО' },
  togyz: { x: 16, z: 52.5, title: '🟤 Тоғызқұмалақ', sign: 'ТОҒЫЗҚҰМАЛАҚ' },
  asyk: { x: 30, z: 46, title: '🦴 Асық ату', sign: 'АСЫҚ АТУ' },
};
export const NEAR = 3.3;
export const tableNear = (p) => Object.keys(SPOTS).find((k) => Math.hypot(SPOTS[k].x - p.x, SPOTS[k].z - p.z) < NEAR) ?? null;
