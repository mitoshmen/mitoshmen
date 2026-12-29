import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QUALITY, loadSettings, recall, remember, thrifty } from '../public/js/drive/settings.js';

test('объектив: на слабых телефонах его нет, на графике выше проб больше', () => {
  assert.equal(QUALITY.tiny.lens, undefined);
  assert.equal(QUALITY.low.lens, undefined);
  for (const k of ['ao', 'rays', 'taps', 'hops']) assert.ok(QUALITY.high.lens[k] > QUALITY.mid.lens[k], k);
});

test('тяжёлый объектив запоминается вместе с уровнем графики и сбрасывается с ним', () => {
  const box = new Map();
  globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) };
  assert.equal(thrifty(), false);
  remember('mid', true);
  assert.deepEqual([recall(), thrifty()], ['mid', true]);
  remember('low');
  assert.equal(thrifty(), false);
  remember(null);
  assert.deepEqual([recall(), thrifty(), loadSettings().blur], [null, false, 'on']);
  delete globalThis.localStorage;
});

test('рельеф дороги укладывается в плитку города целое число раз: на стыках кварталов нет шва', () => {
  const code = readFileSync(new URL('../public/js/drive/asphalt.js', import.meta.url), 'utf8');
  for (const name of ['grain', 'crust']) {
    const k = Number(code.match(new RegExp(`texture2D\\(${name}, vMapUv \\* ([\\d.]+)\\)`))[1]);
    assert.ok(Math.abs(k * 25 - Math.round(k * 25)) < 1e-6, `${name}: ${k}`);
  }
});
