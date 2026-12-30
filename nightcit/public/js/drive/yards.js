// Дворы: стоянки, детские и спортивные площадки, заборы — по местам с открытой карты
import { doorOf } from './plots.js';
import * as THREE from 'three';
import { TILE } from './city.js';
import { dice } from './style.js';
import { PARKED } from './stock.js';

const COATS = [0xe9ecf2, 0x15161c, 0x8b929e, 0x5e141a, 0x1a2f55, 0xc9c2b2, 0x2f4d42, 0x5a6470];
const SHEET = [0x5b3a2c, 0x2f4a3c, 0x4a5260, 0x6b6157, 0x7a3a32]; // железо заборов частного сектора
const RAILS = [0x3f6f58, 0x3d5f8c, 0xd9dce0, 0x4a4f58];

export function furnish(t, { city, rich, put, free, inTile, area, beacon }) {
  const x0 = t.i * TILE, z0 = t.j * TILE;
  const ringOf = (p) => Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]);
  const middle = (ring) => ring.reduce(([x, z], p) => [x + p[0] / ring.length, z + p[1] / ring.length], [0, 0]);
  const sides = (ring, each) => {
    const [mx, mz] = middle(ring);
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 1) return;
      const ux = (bx - ax) / len, uz = (bz - az) / len, s = (mx - ax) * -uz + (mz - az) * ux > 0 ? 1 : -1; // s — в какую сторону середина
      each({ ax, az, ux, uz, len, ix: -uz * s, iz: ux * s });
    });
  };
  const rail = (name, ring, color, height = 1) => sides(ring, ({ ax, az, ux, uz, len }) => {
    for (let d = 1.5; d < len - 0.5; d += 3) {
      const x = ax + ux * d, z = az + uz * d;
      if (city.roadAt(x, z).gap > 0.6 && !city.blocked(x, z)) put(name, x, z, Math.atan2(-uz, ux), height, color);
    }
  });

  for (const p of t.parking) {
    const ring = ringOf(p);
    area('road', ring, 0.034);
    if (rich > 0.2) sides(ring, ({ ax, az, ux, uz, len, ix, iz }) => {
      if (len < 9) return;
      for (let d = 1.8; d < len - 1.6; d += 2.7) {
        const x = ax + ux * d + ix * 2.8, z = az + uz * d + iz * 2.8, n = dice(x, z, 11);
        if (n < 0.62 && free(x, z, 1.4) && free(x + ix * 2, z + iz * 2, 0.8)) put(PARKED[Math.floor(n * 311) % 6], x, z, Math.atan2(ix, iz) + (n < 0.3 ? 0 : Math.PI), 1, COATS[Math.floor(n * 173) % COATS.length]);
      }
    });
  }
  for (const p of t.pitch) {
    const ring = ringOf(p);
    area('court', ring, 0.036);
    if (rich > 0.3) rail('fence_bars', ring, RAILS[0], 1.25);
  }
  for (const p of t.play) {
    const ring = ringOf(p), [x, z] = middle(ring), turn = dice(x, z) * 6.28;
    area('rubber', ring, 0.036);
    if (rich > 0.2 && free(x, z, 3)) {
      put('play_tower', x, z, turn);
      for (const [name, a] of [['play_swing', 1.2], ['bench', 2.6], ['play_swing', 4.1]]) {
        const px = x + Math.sin(turn + a) * 6, pz = z + Math.cos(turn + a) * 6;
        if (free(px, pz, 2)) put(name, px, pz, turn + a);
      }
    }
  }
  if (rich < 0.2) return;
  // стройки: каркас растёт этажами, низ уже заложен блоками; рядом кран, бытовки, бетон и песок
  for (const f of t.frames) {
    const c = Math.cos(f.turn), s = Math.sin(f.turn), at = (a, b) => [f.x + c * a - s * b, f.z + s * a + c * b], n = (k) => dice(f.x, f.z, k), walled = Math.floor(f.floors * 0.45);
    for (let k = 0; k < f.floors; k++) put(k < walled ? 'site_wall' : 'site_floor', f.x, f.z, -f.turn, 1, null, k * 3.1);
    put('site_top', f.x, f.z, -f.turn, 1, null, f.floors * 3.1);
    const side = n(1) < 0.5 ? 1 : -1, near = (name, a, b, r) => free(...at(a, b), 2) && put(name, ...at(a, b), r - f.turn);
    if (f.crane && free(...at(3, side * 11.4), 3)) {
      put('site_crane', ...at(3, side * 11.4), n(2) * Math.PI * 2);
      beacon(...at(3, side * 11.4), 54);
    }
    near('site_cabin', -13 + n(3) * 6, -side * 13.4, side > 0 ? 0 : Math.PI);
    if (n(4) < 0.7) near('site_heap', 9, -side * 14, n(4) * 6);
    if (n(5) < 0.8) near('site_pallets', -6, side * 11.5, n(5));
    if (n(6) < 0.45) near('site_mixer', 17.5, side * 3, n(6) < 0.2 ? 0 : Math.PI);
  }
  t.hoards.forEach(([ax, az, bx, bz]) => {
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, blue = dice(Math.floor(ax / 400), Math.floor(az / 400), 7) < 0.5;
    for (let d = 1.5; d < len; d += 3) {
      const x = ax + ux * d, z = az + uz * d;
      if (inTile(x, z) && city.roadAt(x, z).gap > 1.6 && !city.blocked(x, z) && !city.claimed(x, z)) put('fence_sheet', x, z, Math.atan2(-uz, ux), 1, Math.floor(d / 3) % 4 ? (blue ? 0x2c5f9e : 0x3f7a55) : 0xe4e6e8);
    }
  });
  // ограды школ, садиков и новых комплексов
  for (const [ax, az, bx, bz] of t.fences) {
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, color = RAILS[Math.floor(dice(Math.floor(ax / 90), Math.floor(az / 90), 6) * RAILS.length)];
    for (let d = 1.5; d < len; d += 3) {
      const x = ax + ux * d, z = az + uz * d;
      if (inTile(x, z) && city.roadAt(x, z).gap > 0.8 && !city.blocked(x, z) && !city.claimed(x, z)) put('fence_bars', x, z, Math.atan2(-uz, ux), 1, color);
    }
  }
  // частный сектор: вдоль улиц глухие заборы из профлиста с кирпичными столбами
  for (const s of t.roads) {
    if (s.level < 2 || s.level > 3 || s.road.link) continue;
    for (const side of [-1, 1]) for (let d = 1.5; d < s.len - 1; d += 3) {
      const out = side * (s.width / 2 + (s.level === 2 ? 8.4 : 2.6)), at = (o) => [s.ax + s.ux * d - s.uz * o, s.az + s.uz * d + s.ux * o], [x, z] = at(out);
      const home = [4, 8, 13].map((o) => city.houseAt(...at(out + side * o))).find(Boolean);
      if (!home || home.h > 9 || Math.abs(home.area) > 330 || city.roadAt(x, z).gap < 1.4 || city.blocked(x, z) || city.claimed(x, z) || city.paved(x, z, 1.5)) continue;
      const n = dice(home.x, home.z, 6);
      if (dice(x, z, 8) < 0.06) continue; // калитка нараспашку
      const door = doorOf(home, (px, pz) => city.roadAt(px, pz).gap); // напротив крыльца проход открыт
      if (door && Math.abs((x - door[0]) * door[3] - (z - door[1]) * door[2]) < 2.4 && (x - door[0]) * door[2] + (z - door[1]) * door[3] > 0) continue;
      put(n < 0.75 ? 'fence_sheet' : 'fence_brick', x, z, Math.atan2(-s.uz, s.ux) + (side > 0 ? 0 : Math.PI), 1, SHEET[Math.floor(n * 53) % SHEET.length]);
    }
  }
}

// провода троллейбуса и уличные линии над большими улицами
export function wires(t, { at, line }) {
  for (const s of t.roads) {
    if (s.level > 1 || s.road.link || s.len < 10 || s.h0 || s.h1) continue;
    for (const o of s.road.one ? [2.6, 3.2] : [-4.4, -3.8, 3.8, 4.4]) line(at(s, 0, o), at(s, s.len, o), 5.7);
    // растяжки держатся за фонарные столбы, они стоят так же (streets.js)
    for (let d = 6; d < s.len; d += 9) if (Math.floor((s.s0 + d) / 9) % 4 === 0) line(at(s, d, -s.width / 2 - 1.3), at(s, d, s.width / 2 + 1.3), 6.1);
  }
}
export const wireMaterial = new THREE.LineBasicMaterial({ color: 0x20242c, transparent: true, opacity: 0.4 });
