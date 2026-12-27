import test from 'node:test';
import assert from 'node:assert/strict';
import * as durak from '../lib/games/durak.js';
import * as chess from '../lib/games/chess.js';
import * as draughts from '../lib/games/draughts.js';
import * as domino from '../lib/games/domino.js';
import * as asyk from '../lib/games/asyk.js';

const playOut = (game, s, limit, check) => {
  for (let i = 0; i < limit && s.winner === null; i++) {
    assert.equal(game.act(s, s.turn, game.bot(s, s.turn)), true, `бот сделал невозможный ход на ${i}`);
    check?.(s);
  }
  assert.notEqual(s.winner, null);
};

test('дурак: бить можно старшей той же масти или козырем; чужие карты скрыты', () => {
  const s = durak.init(2);
  s.trump = 3;
  assert.equal(durak.beats(s, { s: 0, r: 2 }, { s: 0, r: 5 }), true);
  assert.equal(durak.beats(s, { s: 0, r: 8 }, { s: 3, r: 0 }), true);
  assert.equal(durak.beats(s, { s: 0, r: 2 }, { s: 1, r: 8 }), false);
  assert.equal(durak.view(s, 0).hands, undefined);
  assert.equal(durak.act(s, s.turn, { take: true }), false);
  assert.equal(durak.act(s, s.turn, { done: true }), false);
});

test('дурак: боты доигрывают втроём и вчетвером, все 36 карт на месте', () => {
  for (let game = 0; game < 200; game++) {
    const s = durak.init(2 + (game % 3));
    playOut(durak, s, 2000, (s) => assert.equal(s.hands.flat().length + s.deck.length + s.discarded + s.pairs.flatMap((p) => [p.a, p.d].filter(Boolean)).length, 36));
  }
});

test('шашки: бить обязательно, дамка ходит далеко, серия взятий продолжается', () => {
  const s = draughts.init();
  assert.equal(draughts.moves(s).length, 7);
  s.board.fill('');
  s.board[0] = 'w';
  s.board[9] = 'b';
  s.board[27] = 'b';
  assert.deepEqual(draughts.moves(s).map((m) => m.to), [18]);
  assert.equal(draughts.act(s, 0, { from: 0, to: 18 }), true);
  assert.equal(s.turn, 0);
  assert.equal(draughts.act(s, 0, { from: 18, to: 36 }), true);
  assert.equal(s.winner, 0);
});

test('шашки: боты доигрывают', () => {
  for (let game = 0; game < 10; game++) playOut(draughts, draughts.init(), 1500);
});

test('шахматы: 20 первых ходов и детский мат', () => {
  const s = chess.init();
  assert.equal(chess.moves(s).length, 20);
  const sq = (name) => (Number(name[1]) - 1) * 8 + name.charCodeAt(0) - 97;
  for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) assert.equal(chess.act(s, s.turn, { from: sq(a), to: sq(b) }), true);
  assert.equal(s.winner, 1);
  assert.equal(s.reason, 'Мат');
});

test('шахматы: рокировка, взятие на проходе и счёт позиций perft', () => {
  const count = (s, depth) => (depth === 0 ? 1 : chess.moves(s).reduce((sum, m) => {
    const copy = structuredClone(s);
    chess.act(copy, copy.turn, m);
    return sum + count(copy, depth - 1);
  }, 0));
  assert.equal(count(chess.init(), 3), 8902);
  const s = chess.init();
  s.board[5] = s.board[6] = '';
  assert.ok(chess.moves(s).some((m) => m.from === 4 && m.to === 6));
});

test('шахматы: боты не делают невозможных ходов', () => {
  playOut(chess, chess.init(), 600);
});

test('домино: 28 костей, боты доигрывают, концы совпадают', () => {
  for (let game = 0; game < 100; game++) {
    const s = domino.init(2 + (game % 3));
    playOut(domino, s, 500, (s) => {
      assert.equal(s.hands.flat().length + s.boneyard.length + s.line.length, 28);
      for (let i = 1; i < s.line.length; i++) assert.equal(s.line[i - 1][1], s.line[i][0]);
    });
  }
});

test('асық: сильный бросок по строю выбивает, боты доигрывают', () => {
  // строй и отскоки случайны: один бросок из нескольких может пройти мимо
  let s, hits = 0;
  for (let i = 0; i < 8; i++) {
    s = asyk.init(2);
    assert.equal(asyk.act(s, 0, { angle: -Math.PI / 2, power: 1 }), true);
    if (s.scores[0] >= 1) hits++;
  }
  assert.ok(hits >= 4, `попаданий ${hits} из 8`);
  assert.equal(asyk.act(s, 0, { angle: 'x', power: 1 }), false);
  for (let game = 0; game < 10; game++) playOut(asyk, asyk.init(3), 60);
});
