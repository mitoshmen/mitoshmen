import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CABINS } from '../public/js/drive/cabins.js';
import { LOOKING } from '../public/js/drive/dials.js';
import { createCity } from '../public/js/drive/city.js';
import { HORNS, ON, PERIOD, RATE, hornLoop, relayLoop } from '../public/js/drive/clicks.js';
import { createLines } from '../public/js/drive/lines.js';
import { CARS } from '../public/js/drive/physics.js';

const loud = (d, a, b) => Math.sqrt(d.slice(Math.round(a * RATE), Math.round(b * RATE)).reduce((s, v) => s + v * v, 0) / ((b - a) * RATE));

test('реле поворотника: два коротких щелчка за круг, между ними тихо, на стыке нет треска', () => {
  const d = relayLoop();
  assert.equal(d.length, Math.round(PERIOD * RATE));
  assert.ok(d.every((v) => Number.isFinite(v) && Math.abs(v) < 1));
  const tick = loud(d, 0, 0.02), tock = loud(d, ON, ON + 0.02);
  assert.ok(tick > 0.05 && tock > 0.04 && tick > tock, `${tick} ${tock}`);
  assert.ok(loud(d, 0.15, ON - 0.01) < tick / 200 && loud(d, ON + 0.15, PERIOD - 0.001) < tick / 200);
  assert.ok(Math.abs(d[0] - d.at(-1)) < 0.02);
});

test('гудок: у каждой машины свой, громкость одинаковая, круг сходится, слышны оба рожка', () => {
  for (const kind of [...Object.keys(CARS), 'bus']) {
    const notes = HORNS[kind];
    assert.ok(notes, kind);
    const d = hornLoop(notes);
    let jump = 0;
    for (let i = 1; i < d.length; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
    assert.ok(Math.abs(d[0] - d.at(-1)) <= jump * 1.01, `${kind}: стык`);
    assert.ok(Math.abs(loud(d, 0, 1) - 0.23) < 0.03 && d.every((v) => Math.abs(v) < 0.9), kind);
    const power = (f) => {
      let a = 0, b = 0;
      for (let i = 0; i < d.length; i++) [a, b] = [a + d[i] * Math.cos((2 * Math.PI * f * i) / RATE), b + d[i] * Math.sin((2 * Math.PI * f * i) / RATE)];
      return Math.hypot(a, b) / d.length;
    };
    for (const f of notes) assert.ok(power(f) > 5 * power(f + 37), `${kind}: ${f}`);
  }
});

test('у каждой машины есть лампы поворота слева и справа, обычные и облегчённые', () => {
  const materials = (file) => {
    const b = readFileSync(new URL(`../public/models/cars/${file}.glb`, import.meta.url)), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    return { names: g.materials.map((m) => m.name), of: (node) => {
      const out = new Set(), walk = (n) => { for (const p of g.meshes[n.mesh]?.primitives ?? []) out.add(g.materials[p.material].name); for (const c of n.children ?? []) walk(g.nodes[c]); };
      walk(g.nodes.find((n) => n.name === node));
      return out;
    } };
  };
  for (const kind of Object.keys(CARS)) for (const set of [materials(kind).of(`car_${kind}`), materials(`flow/${kind}`).of(`car_${kind}_lo`)])
    for (const lamp of ['indicator_l', 'indicator_r', 'headlight', 'taillight']) assert.ok(set.has(lamp), `${kind}: ${lamp}`);
});

test('у каждого салона есть руль, приборы и всё, что обещано в списке', () => {
  for (const { cabin } of Object.values(CARS)) assert.ok(CABINS[cabin], cabin);
  for (const [cabin, { dials, radio }] of Object.entries(CABINS)) {
    const b = readFileSync(new URL(`../public/models/cars/cabins/${cabin}.glb`, import.meta.url)), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), names = g.nodes.map((n) => n.name), looks = g.materials.map((m) => m.name.replace(/\.\d+$/, ''));
    const tail = { modern: '' }[cabin] ?? `_${cabin}`;
    assert.ok(names.includes(`cockpit${tail}`) && names.includes(`steering${tail}`), cabin);
    assert.ok(looks.includes('screen_dash') && looks.includes('screen_radio') === !!radio, cabin);
    assert.ok(['modern', 'amber', ...LOOKING].includes(dials), dials);
  }
});

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)))), lines = createLines(city);

test('разметка не заходит на чужую дорогу и остаётся на своей', () => {
  let count = 0, foreign = 0;
  for (let i = 0; i < city.segments.length; i += 7) {
    const s = city.segments[i];
    for (const v of lines.lanes(s)) {
      count++;
      assert.ok(v.till > v.from && Math.abs(v.side) < s.width / 2 && v.from > -0.01 && v.till < s.len + 0.01);
      assert.ok(v.shift.every((k) => Number.isFinite(k) && Math.abs(k) <= Math.abs(v.side) * 1.1));
      const [x, z] = lines.point(s, (v.from + v.till) / 2, v.side);
      if (lines.over(s, x, z)) foreign++;
    }
  }
  assert.ok(count > 10000, count);
  assert.ok(foreign < count * 0.001, `${foreign} из ${count}`);
});

test('на изломе улицы края соседних линий сходятся в одной точке', () => {
  let seen = 0;
  for (const s of city.segments) {
    const next = city.segments[city.segments.indexOf(s, 0) + 1];
    if (seen > 60) break;
    if (!next || next.road !== s.road || s.level > 1 || Math.abs(next.s0 - s.s0 - s.len) > 0.01 || Math.abs(s.ux * next.uz - s.uz * next.ux) < 0.15) continue;
    for (const v of lines.lanes(s).filter((q) => q.till > s.len - 0.001)) {
      const w = lines.lanes(next).find((q) => q.from < 0.001 && q.side === v.side);
      if (!w) continue;
      const [x, z] = lines.point(s, v.till + v.shift[1], v.side), [p, q] = lines.point(next, w.from + w.shift[0], w.side);
      assert.ok(Math.hypot(x - p, z - q) < 0.05, `${Math.hypot(x - p, z - q)} м`);
      seen++;
    }
  }
  assert.ok(seen > 20, seen);
});

test('зебры двух улиц на развилке не лежат одна на другой', () => {
  const laid = [];
  for (const s of city.segments) for (const q of s.road.zebras ?? []) if (q.d >= s.s0 && q.d < s.s0 + s.len) for (const v of lines.zebra(s, q)) laid.push([...lines.point(s, (v.from + v.till) / 2, v.side), s.road, s]);
  const cells = new Map();
  let clash = 0;
  for (const [x, z, road, s] of laid) {
    const key = `${Math.round(x / 0.5)},${Math.round(z / 0.5)}`, other = cells.get(key);
    if (other && other[0] !== road && Math.abs(other[1].h0 + other[1].h1 - s.h0 - s.h1) < 5) clash++;
    cells.set(key, [road, s]);
  }
  assert.ok(laid.length > 5000, laid.length);
  assert.ok(clash < laid.length * 0.002, `${clash} из ${laid.length}`);
});
