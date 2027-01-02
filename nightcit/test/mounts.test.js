import test from 'node:test';
import assert from 'node:assert/strict';
import { CEILING, MOUNTS, RIDES, getMount, mayRide, rideStep, saddleUp } from '../public/js/mounts.js';
import { cleanPath, packPath } from '../public/js/path.js';
import { Room } from '../lib/room.js';

const open = { push: () => null, posts: [], cars: [], floor: () => 0, sea: () => false, rough: () => false, roof: () => 0 };
const body = () => saddleUp({ x: 0, y: 0, z: 0, heading: 0, speed: 0 });
const go = (b, kind, input, sec, world = open) => { for (let t = 0; t < sec; t += 1 / 60) rideStep(b, kind, input, 0, 1 / 60, world); return b; };

test('покупка и прокат: деньги списываются раз, чужое не возьмёшь, купленное остаётся в кошельке', () => {
  const p = { coins: 400_000, rides: 0, hire: null };
  assert.ok(getMount(p, { kind: 'constructor' }).error && !mayRide(p, 'horse') && !mayRide(p, 'toString'));
  assert.equal(getMount(p, { kind: 'moto', rent: true }).price, MOUNTS.moto.rent);
  assert.ok(mayRide(p, 'moto') && !mayRide(p, 'heli'));
  assert.equal(getMount(p, { kind: 'horse' }).price, MOUNTS.horse.price);
  assert.ok(getMount(p, { kind: 'horse' }).error && getMount(p, { kind: 'heli' }).error);
  assert.equal(getMount(p, { kind: 'horse', rent: true }).price, 0, 'своё в прокат не берут');
  assert.equal(cleanPath(packPath({ work: 1, step: 2, been: 0, seen: 0, gifts: 0, rides: p.rides })).rides, 1);
});

test('едут по-настоящему: мотоцикл до сотни за четыре секунды, лошадь скачет, оба поворачивают куда просят', () => {
  const m = go(body(), 'moto', { x: 0, y: 1 }, 4.2);
  assert.ok(m.speed > 100 / 3.6 && m.speed < 45, `${m.speed}`);
  go(m, 'moto', { x: 0, y: -1 }, 3.2);
  assert.ok(m.speed <= 0.5, 'тормозит');
  const h = go(body(), 'horse', { x: 0, y: 1, run: true }, 4);
  assert.ok(h.speed > 11 && h.z > 25);
  const r = go(body(), 'moto', { x: 1, y: 0.4 }, 1.5), l = go(body(), 'horse', { x: -1, y: 0 }, 1.5);
  assert.ok(r.heading < -0.2 && r.lean < 0, 'вправо — по часовой и наклон вправо');
  assert.ok(l.heading > 0.4);
});

test('вертолёт взлетает, висит, не выше потолка, садится на крышу и не пролетает сквозь дом', () => {
  const b = go(body(), 'heli', { x: 0, y: 1, up: false }, 2);
  assert.equal(b.speed, 0, 'на земле вперёд не едет');
  go(b, 'heli', { x: 0, y: 0, up: true }, 4);
  assert.ok(b.y > 25 && b.air);
  const y = go(b, 'heli', { x: 0, y: 0 }, 3).y;
  assert.ok(Math.abs(go(b, 'heli', { x: 0, y: 0 }, 2).y - y) < 0.01, 'висит');
  go(b, 'heli', { x: 0, y: 0, up: true }, 60);
  assert.ok(b.y <= CEILING);
  const house = { ...open, roof: (x, z) => (z > 50 ? 30 : 0) }, low = go(go(body(), 'heli', { x: 0, y: 0, up: true }, 2), 'heli', { x: 0, y: 1 }, 8, house);
  assert.ok(low.z < 51, 'в стену не влетает');
  const roof = Object.assign(body(), { z: 60, y: 45, air: true });
  go(roof, 'heli', { x: 0, y: 0, down: true }, 5, house);
  assert.ok(Math.abs(roof.y - 30) < 0.01 && !roof.air, 'стоит на крыше');
});

test('стена и машина не пускают, вскользь едут дальше', () => {
  const wall = { ...open, push: (x, z) => (z > 30 ? { x: 0, z: -1, depth: z - 30 } : null) }, m = go(body(), 'moto', { x: 0, y: 1 }, 5, wall);
  assert.ok(m.z < 30.3 && Math.abs(m.speed) < 6);
});

test('сервер показывает другим только свой или взятый транспорт', () => {
  const r = new Room(), p = r.join('Ат', {});
  const at = { x: 0, z: 0, h: 0, car: 'nexia', f: [1, 1, 0], m: [RIDES.indexOf('horse') + 1, 0] };
  r.drive(p.id, at);
  assert.equal(p.drive.m, undefined);
  p.coins = 5_000;
  assert.equal(r.trade(p.id, { do: 'mount', kind: 'horse', rent: true }).price, MOUNTS.horse.rent);
  r.drive(p.id, at);
  assert.deepEqual(p.drive.m, [1, 0]);
  r.drive(p.id, { ...at, m: [3, 100] });
  assert.equal(p.drive.m, undefined);
});
