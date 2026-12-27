import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace, SCALES } from '../public/js/drive/pace.js';

const run = (pace, seconds, frame) => { for (let t = 0, n = 0; t < seconds; n++) { const dt = frame(pace.state, n); pace.feed(dt); t += dt; } return pace.state; };

test('плавность: быстрый телефон не трогаем', () => assert.deepEqual(run(createPace(2), 60, () => 1 / 60), { scale: 1, down: 0 }));

test('плавность: если тяжело видеокарте, снижаем чёткость, пока не станет 60 кадров', () => {
  const s = run(createPace(2), 30, ({ scale }) => Math.max(1 / 60, 0.024 * scale * scale));
  assert.ok(s.scale < 1 && s.down === 0);
});

test('плавность: совсем слабому телефону упрощаем и улицы', () => {
  const s = run(createPace(2), 60, ({ scale, down }) => 0.05 * scale ** 0.5 / (1 + down * 0.3));
  assert.deepEqual(s, { scale: SCALES.at(-1), down: 2 });
});

test('плавность: экономия заряда (ровно 30 кадров) не портит картинку', () => {
  assert.deepEqual(run(createPace(2), 40, () => 1 / 30), { scale: 1, down: 0 });
});

test('плавность: чёткость возвращается, но не прыгает туда-сюда', () => {
  const pace = createPace(1);
  let changes = 0, last = 1;
  run(pace, 200, ({ scale }, n) => { if (scale !== last) { changes++; last = scale; } return n < 400 ? 0.024 : scale === 1 ? 0.023 : 1 / 60; });
  assert.ok(changes <= 5, `смен: ${changes}`);
});
