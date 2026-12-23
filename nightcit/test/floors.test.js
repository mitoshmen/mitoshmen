import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUB, UP, clubFloor, clubCeiling, STAIR } from '../public/js/places/club-plan.js';
import { Room } from '../lib/room.js';

const west = CLUB.x - CLUB.w / 2, south = CLUB.z + CLUB.d / 2;

test('под балконом остаёшься внизу, наверху остаёшься наверху', () => {
  assert.equal(clubFloor(west + 2, CLUB.z, 0), 0);
  assert.equal(clubFloor(west + 2, CLUB.z, UP), UP);
});

test('по лестнице можно подняться на балкон и спуститься', () => {
  const z = (STAIR.z1 + STAIR.z2) / 2;
  let y = 0;
  for (let x = STAIR.x2 + 1; x >= west + 2; x -= 0.12) y = clubFloor(x, z, y);
  assert.equal(y, UP);
  for (let x = west + 2; x <= STAIR.x2 + 1; x += 0.12) y = clubFloor(x, z, y);
  assert.equal(y, 0);
});

test('вне клуба пол на нуле, потолок под балконом ниже', () => {
  assert.equal(clubFloor(0, 0, UP), 0);
  assert.ok(clubCeiling(west + 2, south - 2, 0) < UP);
  assert.ok(clubCeiling(west + 2, south - 2, UP) > UP + 4);
});

test('сервер передаёт этаж игрока и не верит выдуманной высоте', () => {
  const room = new Room();
  const p = room.join('А');
  room.move(p.id, { x: 0, z: 0, y: UP, ry: 0 });
  assert.equal(p.y, UP);
  room.move(p.id, { x: 0, z: 0, y: 500, ry: 0 });
  assert.equal(p.y, 6);
  room.move(p.id, { x: 0, z: 0, ry: 0 });
  assert.equal(p.y, 0);
});
