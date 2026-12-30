import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrip } from '../public/js/drive/driver.js';

const pair = () => [createGrip(1), createGrip(-1)];
const run = ([l, r], seconds, turn) => {
  for (let t = 0; t < seconds; t += 0.016) {
    l.update(0.016, turn(t), r);
    r.update(0.016, turn(t), l);
    assert.ok(!(l.off > 0 && r.off > 0), 'обе руки сняты с руля');
    for (const g of [l, r]) assert.ok(Math.abs(g.at) < 2.4, `рука вывернута: ${g.at}`);
  }
};

test('в небольшом повороте руки едут вместе с ободом', () => {
  const both = pair();
  run(both, 0.4, (t) => t);
  for (const g of both) assert.ok(Math.abs(g.at - g.grip - 0.4) < 0.03 && g.off === 0);
});

test('на полном повороте рука перехватывается, а не выворачивается', () => {
  for (const s of [1, -1]) {
    const both = pair();
    let swaps = 0;
    run(both, 3, (t) => {
      swaps += both.some((g) => g.off > 0.9);
      return s * Math.min(2.2, t * 1.6);
    });
    assert.ok(swaps > 0);
  }
});

test('руль прямо — руки возвращаются на свои места', () => {
  const both = pair();
  run(both, 2, (t) => Math.min(2.2, t * 2));
  run(both, 4, (t) => Math.max(0, 2.2 - t * 2));
  for (const g of both) assert.ok(Math.abs(g.at - g.side * 0.25) < 0.1, `${g.side}: ${g.at}`);
});
