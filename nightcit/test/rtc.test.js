import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, HALL } from '../lib/room.js';

test('голос пересылается только между гостями внутри зала', () => {
  const room = new Room();
  const [a, b] = [room.join('А'), room.join('Б')];
  assert.equal(room.canTalk(a.id, b.id), false);
  for (const p of [a, b]) room.move(p.id, { x: HALL.x, z: HALL.z, ry: 0 });
  assert.equal(room.canTalk(a.id, b.id), true);
  assert.equal(room.canTalk(a.id, a.id), false);
  assert.equal(room.canTalk(a.id, 999), false);
});
