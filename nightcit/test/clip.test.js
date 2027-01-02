import test from 'node:test';
import assert from 'node:assert/strict';
import { crop, typeOf } from '../public/js/drive/clip.js';

test('в кадр видео входит середина экрана нужной формы', () => {
  for (const [w, h] of [[1688, 780], [1920, 1080], [900, 1600]]) for (const shape of [720 / 900, 16 / 9]) {
    const [x, y, cw, ch] = crop(w, h, shape);
    assert.ok(Math.abs(cw / ch - shape) < 1e-9 && x >= 0 && y >= 0 && x + cw <= w + 1e-6 && y + ch <= h + 1e-6);
    assert.ok(Math.abs(x + cw / 2 - w / 2) < 1e-6 && Math.abs(y + ch / 2 - h / 2) < 1e-6);
  }
});

test('видео пишем в том виде, который телефон умеет: сначала mp4', () => {
  assert.match(typeOf(() => true), /^video\/mp4;codecs=avc1/);
  assert.match(typeOf((t) => t.includes('webm')), /^video\/webm/);
  assert.equal(typeOf(() => false), '');
});
