import test from 'node:test';
import assert from 'node:assert/strict';
import { astanaClock, sunElevation, daylight } from '../public/js/astana.js';

const at = (iso) => new Date(iso);

test('часы Астаны идут по UTC+5', () => {
  assert.equal(astanaClock(at('2026-12-22T17:40:00Z')), '22:40');
  assert.equal(astanaClock(at('2026-12-22T20:05:00Z')), '01:05');
});

test('зимой в Астане низкое солнце и ранняя темнота', () => {
  const noon = sunElevation(at('2026-12-22T07:15:00Z'));
  assert.ok(noon > 13 && noon < 18, String(noon));
  assert.equal(daylight(at('2026-12-22T07:00:00Z')), 1);
  assert.equal(daylight(at('2026-12-22T13:00:00Z')), 0); // 18:00
});

test('летом в 19:00 ещё светло', () => {
  assert.equal(daylight(at('2026-06-21T14:00:00Z')), 1);
});
