import test from 'node:test';
import assert from 'node:assert/strict';
import * as cards from '../lib/games/cards.js';
import * as togyz from '../lib/games/togyz.js';
import * as pool from '../lib/games/pool.js';
import { Table } from '../lib/games/table.js';
import { rack, simulate } from '../public/js/games/pool-physics.js';

test('бір: раздача и чужие карты не видны', () => {
  const s = cards.init(3);
  assert.equal(s.hands.length, 3);
  assert.equal(s.hands[1].length, 7);
  const v = cards.view(s, 1);
  assert.deepEqual(v.hand, s.hands[1]);
  assert.deepEqual(v.counts, [7, 7, 7]);
  assert.equal(v.hands, undefined);
});

test('бір: нельзя ходить не в свою очередь и неподходящей картой; +2 берёт следующий', () => {
  const s = cards.init(2);
  s.turn = 0;
  s.top = { c: 'r', v: '5' };
  s.color = 'r';
  s.hands = [[{ c: 'b', v: '7' }, { c: 'r', v: '+2' }, { c: 'g', v: '1' }], [{ c: 'g', v: '2' }]];
  assert.equal(cards.act(s, 1, { play: 0 }), false);
  assert.equal(cards.act(s, 0, { play: 0 }), false);
  assert.equal(cards.act(s, 0, { play: 1 }), true);
  assert.equal(s.hands[1].length, 3);
  assert.equal(s.turn, 0); // вдвоём следующий пропускает ход
});

test('бір: партия ботов доходит до победителя, карты не теряются', () => {
  for (let game = 0; game < 20; game++) {
    const s = cards.init(4);
    for (let i = 0; i < 3000 && s.winner === null; i++) assert.equal(cards.act(s, s.turn, cards.bot(s, s.turn)), true);
    assert.notEqual(s.winner, null);
    assert.equal(s.hands.flat().length + s.deck.length + s.pile.length + 1, 108);
  }
});

test('тоғызқұмалақ: первый ход с седьмой лунки берёт десять', () => {
  const s = togyz.init();
  assert.equal(togyz.act(s, 0, { hole: 6 }), true);
  assert.equal(s.holes[0][6], 1);
  assert.equal(s.holes[1][5], 0);
  assert.equal(s.kazan[0], 10);
  assert.equal(s.turn, 1);
});

test('тоғызқұмалақ: боты доигрывают, камней всегда 162', () => {
  const s = togyz.init();
  for (let i = 0; i < 2000 && s.winner === null; i++) {
    assert.equal(togyz.act(s, s.turn, togyz.bot(s, s.turn)), true);
    assert.equal(s.holes.flat().reduce((a, b) => a + b) + s.kazan[0] + s.kazan[1], 162);
  }
  assert.notEqual(s.winner, null);
});

test('бильярд: удар разбивает пирамиду, шары остаются на столе', () => {
  // расстановка чуть случайная, поэтому смотрим на лучший из нескольких ударов
  let before, balls, moved = 0;
  for (let n = 0; n < 5 && moved <= 5; n++) {
    before = rack();
    ({ balls } = simulate(before, 0, 1));
    moved = balls.filter((ball, i) => !ball.in && Math.hypot(ball.x - before[i].x, ball.y - before[i].y) > 0.05).length;
  }
  assert.ok(moved > 5);
  for (const b of balls.filter((x) => !x.in)) assert.ok(b.x >= 0 && b.x <= 2 && b.y >= 0 && b.y <= 1);
});

test('бильярд: ход только своего игрока, бот бьёт по правилам', () => {
  const s = pool.init(2);
  assert.equal(pool.act(s, 1, { angle: 0, power: 0.5 }), false);
  assert.equal(pool.act(s, 0, { angle: NaN, power: 0.5 }), false);
  for (let i = 0; i < 400 && s.winner === null; i++) assert.equal(pool.act(s, s.turn, pool.bot(s, s.turn)), true);
});

test('стол: места, бот и выход игрока', () => {
  const t = new Table(togyz);
  assert.equal(t.join(1, 'А'), true);
  assert.equal(t.join(1, 'А'), false);
  assert.equal(t.start(1), false); // одному нельзя
  t.addBot(1);
  assert.equal(t.start(1), true);
  assert.equal(t.join(2, 'Б'), false); // мест нет
  t.leave(1);
  assert.equal(t.seats.length, 0); // одни боты не играют
  assert.equal(t.state, null);
});

test('бильярд: кадры показа пронумерованы так же, как шары', () => {
  const before = rack();
  const { frames } = simulate(before, Math.PI, 0.2);
  for (const b of before.filter((x) => x.n !== 0)) assert.deepEqual(frames[0][b.n], [b.x, b.y]);
});

test('бильярд: пирамида каждый раз разная, восьмёрка в середине', () => {
  const racks = Array.from({ length: 12 }, () => rack());
  for (const r of racks) {
    assert.equal(r.length, 16);
    assert.equal(new Set(r.map((b) => b.n)).size, 16);
    assert.ok(Math.abs(r.find((b) => b.n === 8).y - 0.5) < 0.002);
    assert.equal(r[5].n, 8);
    const corners = [r.at(-5).n, r.at(-1).n];
    assert.ok(corners.some((n) => n < 8) && corners.some((n) => n > 8));
  }
  assert.ok(new Set(racks.map((r) => r.map((b) => b.n).join())).size > 8);
});

test('бильярд: один и тот же удар разбивает по-разному', () => {
  const first = new Set(Array.from({ length: 30 }, () => simulate(rack(), 0, 1).potted[0] ?? 'none'));
  assert.ok(first.size > 3, [...first].join());
});

test('бильярд: оттяжка возвращает биток назад, накат ведёт вперёд', () => {
  const two = [{ n: 0, x: 0.5, y: 0.5, in: false }, { n: 1, x: 0.8, y: 0.5, in: false }];
  const end = (spin) => simulate(two, 0, 0.3, spin).balls[0].x;
  assert.ok(end(-1) < end(0) - 0.05);
  assert.ok(end(1) > end(0) + 0.05);
});
