import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DECK, SPOTS, X0, createGround, createTrack, rollCart } from '../public/js/koktobe/plan.js';
import { HILL, Room, within } from '../lib/room.js';

const plan = JSON.parse(readFileSync(new URL('../public/koktobe/plan.json', import.meta.url)));
const ground = createGround(plan), track = createTrack(plan);

test('Көк-Төбе: у каждого места можно стоять, и сервер туда пускает', () => {
  for (const s of SPOTS) {
    const [x, z] = s.stand ?? [s.x, s.z], y = s.high ? ground.top : ground.walk(z);
    assert.equal(ground.blocked(x, z, y), false, s.id);
    assert.deepEqual(within(X0 + x, y, z), { x: X0 + x, y, z }, s.id);
  }
});

test('Көк-Төбе: от канатки пешком можно дойти до каждого места', () => {
  const step = 0.5, seen = new Set(), queue = [[-20, -48]], key = (x, z) => `${x},${z}`;
  seen.add(key(-20, -48));
  while (queue.length) {
    const [x, z] = queue.pop();
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const a = x + dx, b = z + dz;
      if (seen.has(key(a, b)) || ground.blocked(a, b, ground.walk(b))) continue;
      seen.add(key(a, b));
      queue.push([a, b]);
    }
  }
  for (const s of SPOTS.filter((q) => !q.high)) {
    const [x, z] = s.stand ?? [s.x, s.z];
    assert.ok([...seen].some((q) => { const [a, b] = q.split(',').map(Number); return Math.hypot(a - x, b - z) < 0.8; }), s.id);
  }
});

test('Көк-Төбе: за ограждение и сквозь башню не пройти', () => {
  assert.equal(ground.blocked(0, -90), true);
  assert.equal(ground.blocked(...plan.tower, ground.walk(plan.tower[1])), true);
  assert.equal(ground.blocked(plan.tower[0] + 14, plan.tower[1], ground.top), true);
  assert.equal(ground.floorAt(0, 155, ground.top), ground.walk(plan.tower[1]) + DECK);
});

test('Көк-Төбе: горка доезжает сама, тормоз замедляет', () => {
  const run = (brake) => {
    const cart = { s: 0, v: 3, clock: 0, time: 0 };
    let fast = 0;
    while (cart.s < track.long && cart.clock < 600) {
      rollCart(track, cart, 1 / 60, brake);
      fast = Math.max(fast, cart.v);
    }
    return { ...cart, fast };
  };
  const free = run(false), slow = run(true);
  assert.ok(free.time > 20 && free.time < 50, `${free.time}`);
  assert.ok(free.fast > 12 && free.fast < 25);
  assert.ok(slow.time > free.time * 1.5 && slow.clock < 600);
});

test('Көк-Төбе: сервер держит гостя в пределах вершины', () => {
  const r = new Room(), p = r.join('A');
  r.move(p.id, { x: 9999, y: 9999, z: -9999, ry: 0 });
  assert.deepEqual([p.x, p.y, p.z], [HILL.x2, HILL.high, HILL.z1]);
});
