import test from 'node:test';
import assert from 'node:assert/strict';
import { Moments } from '../lib/moments.js';
import { today, start, did, level } from '../public/js/daily-logic.js';

const author = { id: 1, name: 'Айгерім', look: { g: 1 } };

test('момент: мусор отбрасывается, числа ограничены', () => {
  const feed = new Moments();
  assert.equal(feed.add(author, { x: 'a', z: 0, ry: 0 }), null);
  const m = feed.add(author, { x: 900, y: 50, z: 0, ry: 1, pose: 'hack', hour: 99, caption: '<b>Сәлем</b>' });
  assert.equal(m.x, 105);
  assert.equal(m.y, 6);
  assert.equal(m.pose, 'idle');
  assert.equal(m.hour, 23);
  assert.equal(m.caption, 'bСәлем/b');
});

test('лайк от игрока только один и не себе', () => {
  const feed = new Moments();
  const m = feed.add(author, { x: 0, z: 0, ry: 0 });
  assert.equal(feed.like(m.id, 1), null);
  assert.equal(feed.like(m.id, 2).likes, 1);
  assert.equal(feed.like(m.id, 2), null);
});

test('три жалобы убирают момент, лента не растёт бесконечно', () => {
  const feed = new Moments(3);
  const m = feed.add(author, { x: 0, z: 0, ry: 0 });
  for (const who of [2, 3, 3]) feed.report(m.id, who);
  assert.equal(feed.list().length, 1);
  feed.report(m.id, 4);
  assert.equal(feed.list().length, 0);
  for (let i = 0; i < 9; i++) feed.add(author, { x: i, z: 0, ry: 0 });
  assert.deepEqual(feed.list().map((x) => x.x), [8, 7, 6]);
});

test('серия растёт по дням подряд и обрывается после пропуска', () => {
  let s = start(null, '2026-12-23');
  assert.equal(s.streak, 1);
  assert.equal(start(s, '2026-12-23').streak, 1);
  s = start(s, '2026-12-24');
  assert.equal(s.streak, 2);
  assert.equal(start(s, '2026-12-27').streak, 1);
});

test('задание засчитывается один раз и даёт опыт', () => {
  const s = start(null, '2026-12-23');
  const [task] = today(s.date);
  const after = did(s, task.id);
  assert.equal(after.xp, s.xp + task.xp);
  assert.equal(did(after, task.id).xp, after.xp);
  assert.equal(today(s.date).length, 3);
  assert.deepEqual(level(250), { level: 3, into: 50 });
});
