import test from 'node:test';
import assert from 'node:assert/strict';
import { onAir } from '../public/js/schedule.js';

const list = [
  { time: '10:00', minutes: 90, title: 'А', id: 'x' },
  { time: '23:00', minutes: 120, title: 'Б', id: 'y' },
];

test('идущий сеанс и сколько секунд прошло', () => {
  const now = onAir(list, '10:30');
  assert.equal(now.current.title, 'А');
  assert.equal(now.offset, 1800);
  assert.equal(now.next.title, 'Б');
});

test('сеанс через полночь', () => {
  const now = onAir(list, '00:30');
  assert.equal(now.current.title, 'Б');
  assert.equal(now.offset, 5400);
  assert.equal(now.next.title, 'А');
});

test('перерыв: ничего не идёт, известен следующий', () => {
  const now = onAir(list, '15:00');
  assert.equal(now.current, null);
  assert.equal(now.next.time, '23:00');
});

test('пустое расписание', () => assert.deepEqual(onAir([], '10:00'), { current: null, offset: 0, next: null }));
