// Здания из almaty-3d и объёмная карта: все файлы на месте, виды сменяются с расстоянием, метро идёт через станции
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { levelAt } from '../public/js/drive/blocks.js';
import { ribbon, unpack } from '../public/js/drive/city3d.js';

const map = JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)));
const file = (name) => new URL(`../public/almaty/blocks/${name}.glb`, import.meta.url);

test('у каждого участка есть оба файла, и телефон не качает лишнего', () => {
  assert.ok(map.blocks.at.length > 250);
  map.blocks.at.forEach(([x, z, reach, tall], i) => {
    for (const name of [i, `${i}-near`]) assert.ok(existsSync(file(name)) && statSync(file(name)).size < 900e3, `участок ${name}`);
    assert.ok(Math.abs(x) < 16500 && Math.abs(z) < 16500 && reach > 2 && reach < 420 && tall < 260, `участок ${i}: ${[x, z, reach, tall]}`);
  });
});

test('вблизи подробный вид, дальше проще, слабый телефон подробный не берёт', () => {
  assert.equal(levelAt(10, 600, 1), 'near');
  assert.equal(levelAt(200, 600, 1), 'mid');
  assert.equal(levelAt(500, 600, 1), 'far');
  assert.equal(levelAt(5000, 600, 1), null);
  assert.equal(levelAt(-5, 200, 0.2), 'mid');
  assert.equal(levelAt(100, 200, 0.2), 'far');
  assert.ok(levelAt(900, 600, 1, 160), 'высокая башня видна дальше'); // Есентай Тауэр
});

test('линия метро проходит через все станции', () => {
  const line = map.transit.line;
  for (const [name, x, z] of map.transit.metro) {
    let best = Infinity;
    for (let i = 0; i < line.length; i += 2) best = Math.min(best, Math.hypot(line[i] - x, line[i + 1] - z));
    assert.ok(best < 15, `${name}: ${best}`);
  }
});

test('на месте чужого дома наш не рисуется, но запомнена его высота', () => {
  const taken = map.buildings.filter((b) => b[2] === 9);
  assert.ok(taken.length > 400);
  for (const [h, pts, , was] of taken) assert.ok(h === 0 && was >= 1 && unpack(pts).every(Number.isFinite));
});

test('лента дороги: отрезок — два треугольника', () => {
  const pos = [], index = [];
  ribbon([0, 0, 10, 0, 10, 10], 4, 1, pos, index);
  assert.equal(index.length, 12);
  assert.ok(Math.max(...index) < pos.length / 3);
});
