import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLLEGE, CPR, PUSHES, QUESTIONS, SEATS, SEEN, busy, judge, local, nearLesson, place, roomAt } from '../public/js/college/plan.js';
import { within } from '../lib/room.js';
import { FAR } from '../public/js/drive/places.js';

const STEP = 0.2, key = (i, j) => `${i}:${j}`;
function reach() {
  const [x0, z0] = COLLEGE.at, seen = new Set([key(0, 0)]), list = [[0, 0]];
  while (list.length && seen.size < 40000) {
    const [i, j] = list.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = x0 + (i + a) * STEP, z = z0 + (j + b) * STEP, k = key(i + a, j + b);
      if (seen.has(k) || busy(x, z)) continue;
      seen.add(k);
      list.push([i + a, j + b]);
    }
  }
  return [...seen].map((k) => k.split(':').map((n, i) => (i ? z0 : x0) + n * STEP));
}

test('колледж: от входа можно дойти до каждого кабинета, мест, тренажёра и скелета, а за стены не выйти', () => {
  const spots = reach(), [x1, z1, x2, z2] = COLLEGE.room;
  assert.ok(spots.length < 40000 && spots.every(([x, z]) => x > x1 && x < x2 && z > z1 && z < z2));
  assert.deepEqual(new Set(spots.map(([x, z]) => roomAt(x, z))), new Set(Object.keys(SEEN)));
  assert.deepEqual(new Set(spots.map(([x, z]) => nearLesson(x, z)).filter(Boolean)), new Set(['cpr', 'quiz']));
  for (const s of SEATS) assert.ok(spots.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 1.4), `место ${local(s.x, s.z)}`);
  assert.equal(nearLesson(...Object.values(place(CPR[0], CPR[1] - 1))), 'cpr');
});

test('колледж: сервер принимает гостя внутри, а на карте есть здание и крыльцо', () => {
  const [x, z] = COLLEGE.at, at = within(x, 0, z);
  assert.deepEqual([at.x, at.z], [x, z]);
  const far = place(-13, 17.8), kept = within(far.x, 0, far.z);
  assert.deepEqual([kept.x, kept.z], [far.x, far.z]);
  const map = JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)));
  assert.ok(map.marks.some((m) => m[0] === COLLEGE.mark));
  assert.ok(FAR.rvmk);
});

test('колледж: зачёт по массажу сердца — ровный темп 100–120', () => {
  const run = (beat, shake = 0) => judge(Array.from({ length: PUSHES }, (_, i) => (i * 60) / beat + (i % 2) * shake));
  assert.ok(run(110).passed && run(102).passed);
  assert.ok(!run(80).passed && !run(140).passed);
  assert.ok(!run(110, 0.25).passed, 'рваный темп');
  for (const q of QUESTIONS) assert.equal(new Set(q).size, 4);
});
