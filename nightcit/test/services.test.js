import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { SERVICES, nearest } from '../public/js/drive/services.js';
import { createCity } from '../public/js/drive/city.js';

const read = (path) => fs.readFileSync(new URL(`../public/${path}`, import.meta.url));
const glb = read('models/services.glb'), names = new Set(JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))).nodes.map((n) => n.name));
const maps = Object.fromEntries(['almaty', 'astana', 'shymkent', 'taraz', 'turkistan'].map((t) => [t, JSON.parse(read(`${t}/map.json`))]));

test('у каждого вида обычных зданий есть модель, а у каждого места на карте — вид', () => {
  for (const kind of Object.keys(SERVICES)) assert.ok(names.has(kind), `нет модели ${kind}`);
  for (const [town, map] of Object.entries(maps)) for (const [x, z, face, kind] of map.services) assert.ok(SERVICES[kind] && [x, z, face].every(Number.isFinite), `${town}: ${kind}`);
});

test('в каждом городе есть больница, аптека, банк, полиция, кафе и ЦОН или акимат', () => {
  for (const [town, map] of Object.entries(maps)) {
    const kinds = new Set(map.services.map((s) => s[3]));
    for (const kind of ['svc_hospital', 'shop_pharmacy', 'shop_bank', 'svc_police', 'shop_cafe']) assert.ok(kinds.has(kind), `${town}: ${kind}`);
    assert.ok(kinds.has('svc_con') || kinds.has('svc_akimat'), town);
  }
});

test('вход в больницу свободен: на нём ничего не растёт и не стоит', () => {
  const city = createCity(maps.almaty, [], undefined), all = maps.almaty.services.filter((s) => s[3] === 'svc_hospital');
  for (const [x, z, face] of all) assert.ok(city.claimed(x + Math.sin(face) * 3, z + Math.cos(face) * 3));
  const [x, z, face] = all[0];
  assert.ok(city.houseAt(x - Math.sin(face) * 1.2, z - Math.cos(face) * 1.2)?.civic, 'на первом этаже больницы нет магазинов');
});

test('«Рядом» находит ближайшее место каждого вида', () => {
  const [hospital] = nearest([[100, 0, 0, 'svc_hospital'], [10, 0, 0, 'svc_hospital'], [5, 0, 0, 'нет такого']], { x: 0, z: 0 });
  assert.equal(hospital.title, 'Больница');
  assert.equal(hospital.x, 10);
  assert.equal(nearest([], { x: 0, z: 0 }).length, 0);
});
