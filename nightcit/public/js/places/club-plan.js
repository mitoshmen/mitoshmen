// План двухэтажного клуба без графики: где балкон, где лестница, какая высота пола под ногами.
export const CLUB = { x: -24, z: 40, w: 24, d: 24 };
export const UP = 4.6, HEIGHT = 10, DEPTH = 5; // высота балкона, потолка и ширина балкона

const west = CLUB.x - CLUB.w / 2, north = CLUB.z - CLUB.d / 2, south = CLUB.z + CLUB.d / 2;
// лестница поднимается с востока на запад вдоль южного балкона
export const STAIR = { x1: west + DEPTH, x2: west + DEPTH + 9, z1: south - DEPTH - 2.4, z2: south - DEPTH };

const inside = (x, z) => Math.abs(x - CLUB.x) < CLUB.w / 2 && Math.abs(z - CLUB.z) < CLUB.d / 2;
const onGallery = (x, z) => inside(x, z) && (x < west + DEPTH || z < north + DEPTH || z > south - DEPTH);
const stairHeight = (x, z) => (x >= STAIR.x1 && x <= STAIR.x2 && z >= STAIR.z1 && z <= STAIR.z2 ? (UP * (STAIR.x2 - x)) / (STAIR.x2 - STAIR.x1) : null);

// самая высокая поверхность, на которую можно шагнуть с высоты y
export function clubFloor(x, z, y) {
  let floor = 0;
  for (const h of [stairHeight(x, z), onGallery(x, z) ? UP : null]) if (h !== null && h <= y + 0.6 && h > floor) floor = h;
  return floor;
}

export function clubCeiling(x, z, y) {
  if (!inside(x, z)) return Infinity;
  return y < UP - 0.8 && onGallery(x, z) ? UP - 0.35 : HEIGHT - 0.2;
}
