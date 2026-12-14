import assert from 'node:assert/strict';
import test from 'node:test';
import { adjacent, FLORETTES, LIONS, REGALIA, SPACES } from '../src/game/board.ts';
import type { Space } from '../src/game/board.ts';
import { choose, legal, PAWNS, permissions, play, QUARRY, resign, resolves, setup, view } from '../src/game/rules.ts';
import type { Game, Pawn, Positions } from '../src/game/rules.ts';
import { PANELS } from '../src/ui/geometry.ts';
import { beliefOf, LEVELS, pickIdentity, pickMove } from '../src/ai/strategy.ts';

const rng = (() => { let n = 2026; return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296); })();

test('all board connections match shared edges or a four-way florette', () => {
  assert.equal(SPACES.length, 30);
  assert.equal(adjacent(REGALIA).length, 6);
  const segments = (space: Space) => {
    const points = PANELS[space].points.split(' ');
    return points.map((point, i) => [point, points[(i + 1) % points.length]].sort().join('|'));
  };
  for (const space of SPACES) {
    const actual = adjacent(space);
    assert.equal(new Set(actual).size, actual.length);
    for (const candidate of SPACES) {
      const commonSide = segments(candidate).some(segment => segments(space).includes(segment));
      const sameFlorette = FLORETTES.some(group => (group as readonly Space[]).includes(space) && (group as readonly Space[]).includes(candidate));
      assert.equal(actual.includes(candidate), candidate !== space && (commonSide || sameFlorette), space + ' ↔ ' + candidate);
    }
  }
  const seen: Space[] = [REGALIA];
  for (const space of seen) for (const neighbor of adjacent(space)) if (!seen.includes(neighbor)) seen.push(neighbor);
  assert.equal(seen.length, SPACES.length);
});

test('setup randomizes placement, queue and two disjoint private hands', () => {
  const setups = Array.from({ length: 25 }, () => setup(1, rng));
  assert.equal(new Set(setups.map(game => JSON.stringify(game.board.queue))).size, setups.length);
  assert.equal(new Set(setups.map(game => JSON.stringify(game.board.positions))).size, setups.length);
  for (const game of setups) {
    assert.deepEqual(Object.values(game.board.positions).sort(), [...LIONS].sort());
    assert.deepEqual(game.board.queue.map(tile => tile.id).sort(), [...PAWNS].sort());
    assert.equal(new Set(game.seats.flatMap(player => player.hand)).size, 6);
    for (const player of game.seats) assert.equal(player.hand.length, 3);
    assert.equal(game.board.turn, 1);
    assert.equal(legal(game.board, game.seats[0].hand[0]).length, 0);
  }
});

test('all eight identities have the supplied three Quarry and appear three times', () => {
  assert.deepEqual(Object.values(QUARRY), [
    ['Wizard','Archer','Jester'], ['Jester','King','Priestess'], ['Knight','Jester','Assassin'],
    ['Priestess','Wizard','Knight'], ['Assassin','Demon','Wizard'], ['Archer','Priestess','Demon'],
    ['King','Assassin','Archer'], ['King','Knight','Demon'],
  ]);
  for (const pawn of PAWNS) {
    const appearances = PAWNS.filter(other => (QUARRY[other] as readonly Pawn[]).includes(pawn));
    assert.equal(appearances.length, 3);
    assert.ok(!appearances.includes(pawn));
  }
});

test('simultaneous Quarry completion cannot occur while both chosen pawns are alive', () => {
  for (const first of PAWNS) {
    for (const second of PAWNS.filter(pawn => pawn !== first)) {
      const combined = new Set<Pawn>([...QUARRY[first], ...QUARRY[second]]);
      assert.ok(combined.has(first) || combined.has(second) || combined.size > 4);
    }
  }
});

function fixture(positions: Partial<Positions> = {}, retired: Pawn[] = [], mine: Pawn = 'Wizard', rival: Pawn = 'Archer'): Game {
  const game = setup(0, rng);
  game.seats = [{ hand: [mine, ...PAWNS.filter(p => p !== mine && p !== rival).slice(0, 2)], chosen: mine },
    { hand: [rival, ...PAWNS.filter(p => p !== mine && p !== rival).slice(2, 4)], chosen: rival }];
  game.board.phase = 'playing';
  game.board.positions = { Wizard: 'innerNW', Archer: 'l2', Knight: 'l0', Priestess: 'innerN', Demon: 'l3', King: 'l4', Jester: 'l5', Assassin: 'l6', ...positions };
  game.board.closed = ['l1', 'l7'];
  game.board.captured = retired;
  for (const pawn of retired) game.board.positions[pawn] = null;
  game.board.queue = (['Wizard','Priestess','Archer','Demon','Jester','Knight','King','Assassin'] as Pawn[])
    .map(id => ({ id, neutral: retired.includes(id) }));
  return game;
}
const action = (to: Space, tile: Pawn = 'Wizard') => ({ to, tile });

test('identity selection is private and immutable', () => {
  const game = setup(0, rng);
  const mine = game.seats[0].hand[0];
  const next = choose(game, 0, mine);
  assert.equal(game.seats[0].chosen, null);
  assert.throws(() => choose(next, 0, next.seats[0].hand[1]));
  assert.throws(() => choose(next, 1, mine));
  assert.deepEqual(view(next, 1).private, game.seats[1]);
  assert.notDeepEqual(view(next, 1).private, next.seats[0]);
  assert.equal(view(next, null).private, null);
  assert.equal(view(next, 1).board.phase, 'choosing');
  assert.equal(choose(next, 1, next.seats[1].hand[0]).board.phase, 'playing');
  assert.ok(!('seats' in view(next, 1)));
});

test('locked ranks and ordinary rotation use the exact activated action tile', () => {
  const game = fixture();
  assert.deepEqual(game.board.queue.map((_, index) => permissions(index)), [
    { move: true, capture: true, regalia: true }, { move: true, capture: true, regalia: true },
    { move: true, capture: false, regalia: true }, { move: true, capture: false, regalia: false },
    { move: true, capture: false, regalia: false }, ...Array(3).fill({ move: false, capture: false, regalia: false }),
  ]);
  assert.throws(() => play(game, 0, action('north', 'Knight')));
  assert.throws(() => play(game, 0, action('south')));
  assert.throws(() => play(game, 1, action('northBridge')));
  const next = play(game, 0, action('westBridge'));
  assert.equal(next.board.positions.Wizard, 'westBridge');
  assert.equal(next.board.turn, 1);
  assert.equal(next.board.number, 2);
  assert.deepEqual(next.board.queue, [...game.board.queue.slice(1), game.board.queue[0]]);
  assert.deepEqual(next.board.history[0], { tile: 'Wizard', pawn: 'Wizard', from: 'innerNW', to: 'westBridge', capture: null, player: 0, number: 1 });
});

test('a Lion may be captured before closing, then permanently prevents re-entry', () => {
  const game = fixture({ Wizard: 'nwGate' });
  const result = play(game, 0, action('l0'));
  assert.equal(result.board.positions.Knight, null);
  assert.equal(result.board.positions.Wizard, 'l0');
  assert.ok(!result.board.closed.includes('l0'));
  const leave = fixture({ Wizard: 'l0', Priestess: 'north' });
  const left = play(leave, 0, action('nwGate'));
  assert.ok(left.board.closed.includes('l0'));
  assert.throws(() => play(left, 1, action('l0', 'Priestess')));
});

test('capture requires a top-two tile and flips the captured tile in its new position', () => {
  const game = fixture({ Archer: 'innerNE' }, [], 'Wizard', 'Knight');
  assert.throws(() => play(game, 0, action('innerN', 'Archer')));
  const next = play(game, 0, action('innerN'));
  assert.equal(next.board.positions.Priestess, null);
  assert.equal(next.board.queue[0].id, 'Priestess');
  assert.equal(next.board.queue[0].neutral, true);
  assert.deepEqual(next.board.captured, ['Priestess']);
  assert.equal(next.board.result, null);
});

test('every neutral pattern resolves downwards with no wrap, and only its own rank grants powers', () => {
  for (let mask = 0; mask < 256; mask++) {
    const queue = PAWNS.map((id, i) => ({ id, neutral: Boolean(mask & (1 << i)) }));
    for (let i = 0; i < 8; i++) {
      assert.equal(resolves(queue, i), queue.find((tile, j) => j >= i && !tile.neutral)?.id || null);
    }
  }
  const game = fixture({}, ['Wizard','Priestess','Archer'], 'Knight', 'King');
  game.board.positions.Demon = 'innerNW';
  game.board.positions.Jester = 'innerN';
  const possible = legal(game.board, 'Knight').filter(move => move.pawn === 'Demon' && move.to === 'innerN');
  assert.deepEqual(possible.map(move => move.tile), ['Wizard', 'Priestess']);
  assert.equal(play(game, 0, action('innerN', 'Priestess')).board.queue.at(-1)?.id, 'Priestess');

  const borrow = fixture({}, ['Priestess'], 'Demon', 'King');
  borrow.board.queue = (['Wizard','Archer','Jester','King','Priestess','Knight','Demon','Assassin'] as Pawn[])
    .map(id => ({ id, neutral: id === 'Priestess' }));
  assert.ok(legal(borrow.board, 'Demon').some(move => move.pawn === 'Knight' && move.tile === 'Priestess'));
  assert.ok(!legal(borrow.board, 'Demon').some(move => move.tile === 'Knight'));
});

test('only the chosen pawn can claim the Regalia from one step away with a qualifying tile', () => {
  const game = fixture();
  assert.throws(() => play(game, 0, action(REGALIA, 'Priestess')));
  assert.throws(() => play(game, 0, action(REGALIA, 'Archer')));
  const winner = play(game, 0, action(REGALIA));
  assert.deepEqual(winner.board.result, { winner: 0, reason: 'regalia', revealed: 'Wizard' });
  assert.throws(() => play(winner, 1, action('northBridge', 'Priestess')));
  const neutral = fixture({ Wizard: 'innerNW' }, ['Priestess'], 'Wizard', 'King');
  neutral.board.queue = (['Archer','King','Priestess','Wizard','Demon','Jester','Knight','Assassin'] as Pawn[])
    .map(id => ({ id, neutral: id === 'Priestess' }));
  assert.throws(() => play(neutral, 0, action(REGALIA)));
  assert.equal(play(neutral, 0, action(REGALIA, 'Priestess')).board.result?.reason, 'regalia');
});

test('capturing the opponent identity wins and taking your own loses', () => {
  const game = fixture({ Archer: 'innerN', Priestess: 'l1' });
  assert.deepEqual(play(game, 0, action('innerN')).board.result, { winner: 0, reason: 'identity', revealed: 'Archer' });
  const self = fixture({ Wizard: 'northBridge' });
  assert.deepEqual(play(self, 0, action('northBridge', 'Priestess')).board.result, { winner: 1, reason: 'identity', revealed: 'Wizard' });
});

test('Quarry counts either player’s captures and overrides the fourth-capture rule', () => {
  const game = fixture({ Knight: 'innerN', Priestess: 'l1' }, ['Jester','Assassin','Demon'], 'Wizard', 'Archer');
  assert.deepEqual(play(game, 0, action('innerN')).board.result, { winner: 0, reason: 'quarry', revealed: 'Wizard' });
  const against = fixture({ Knight: 'innerN', Priestess: 'l1' }, ['Priestess','Wizard'], 'Jester', 'Demon');
  against.board.positions.Archer = 'innerNE';
  against.board.queue = (['Archer','King','Priestess','Wizard','Demon','Jester','Knight','Assassin'] as Pawn[])
    .map(id => ({ id, neutral: against.board.captured.includes(id) }));
  assert.deepEqual(play(against, 0, action('innerN', 'Archer')).board.result, { winner: 1, reason: 'quarry', revealed: 'Demon' });
});

test('a fourth non-winning capture immediately loses, even when initiated by a neutral tile', () => {
  const game = fixture({ Priestess: 'innerN' }, ['Demon','King','Assassin']);
  const next = play(game, 0, action('innerN'));
  assert.deepEqual(next.board.result, { winner: 1, reason: 'fourth' });
  assert.equal(next.board.queue.find(tile => tile.id === 'Priestess')?.neutral, false);
  assert.deepEqual(resign(game, 1).board.result, { winner: 0, reason: 'resign' });
});

test('AI considers all plausible identities and sees neither the opponent seat nor their hand', () => {
  const game = fixture();
  const own = view(game, 0);
  const input = { board: own.board, seat: 0 as const, private: own.private! };
  const beliefs = beliefOf(input);
  assert.ok(beliefs.every(choice => !input.private.hand.includes(choice.pawn)));
  assert.ok(Math.abs(beliefs.reduce((total, item) => total + item.probability, 0) - 1) < 0.0001);
  assert.equal(beliefs.length, 5);
  for (const level of LEVELS) {
    assert.ok(input.private.hand.includes(pickIdentity(input, level, rng)));
    assert.equal(pickMove(input, level, rng)?.to, 'regalia');
    const noClaim = fixture({ Wizard: 'nwGate' });
    const move = pickMove({ ...input, board: noClaim.board }, level, rng);
    assert.ok(move && legal(noClaim.board, 'Wizard').some(candidate => candidate.tile === move.tile && candidate.to === move.to));
  }
});


