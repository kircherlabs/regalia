import assert from 'node:assert/strict';
import { adjacent, isLion, REGALIA } from '../src/game/board.ts';
import { choose, legal, other, PAWNS, permissions, play, resolves, setup, view } from '../src/game/rules.ts';
import type { Game, Player, Reason } from '../src/game/rules.ts';
import { pickIdentity, pickMove } from '../src/ai/strategy.ts';
import type { Level } from '../src/ai/strategy.ts';

const count = Number(process.argv[2] || 10_000);
const seed = Number(process.argv[3] || 20261213);
const cap = Number(process.argv[4] || 240);
if (![count, seed, cap].every(Number.isSafeInteger) || count < 1 || cap < 1) throw new Error('Usage: simulate.ts [games] [seed] [turn cap]');
let state = seed >>> 0;
const rng = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);

function integrity(game: Game) {
  const { board } = game;
  const occupied = Object.values(board.positions).filter(space => space !== null);
  assert.equal(new Set(occupied).size, occupied.length);
  assert.equal(occupied.length + board.captured.length, 8);
  assert.equal(board.queue.length, 8);
  assert.equal(new Set(board.queue.map(tile => tile.id)).size, 8);
  assert.ok(board.closed.every(space => isLion(space) && !occupied.includes(space)));
  assert.ok(board.captured.every(pawn => board.positions[pawn] === null));
  assert.equal(board.number, board.history.length + 1);
  if (!board.result) {
    assert.ok(!occupied.includes(REGALIA));
    assert.deepEqual(board.queue.filter(tile => tile.neutral).map(tile => tile.id).sort(), [...board.captured].sort());
  }
}

const reasons: Partial<Record<Reason, number>> = {};
let capped = 0;
let repeats = 0;
let firstWins = 0;
let secondWins = 0;
let draws = 0;
const lengths: number[] = [];
const records = Object.fromEntries(PAWNS.map(pawn => [pawn, { selected: 0, won: 0 }])) as Record<typeof PAWNS[number], { selected: number; won: number }>;
for (let index = 0; index < count; index++) {
  const first = (rng() < .5 ? 0 : 1) as Player;
  const pool: [Level, Level] = (index % 10 === 0) ? ['Medium', 'Medium'] : index % 4 === 0 ? ['Medium', 'Easy'] : index % 4 === 1 ? ['Easy', 'Medium'] : ['Easy', 'Easy'];
  let game = setup(first, rng);
  for (const seat of [0, 1] as const) {
    const own = view(game, seat);
    const pawn = pickIdentity({ board: own.board, seat, private: own.private! }, pool[seat], rng);
    records[pawn].selected++;
    game = choose(game, seat, pawn);
  }
  const seen = new Set<string>();
  let repeated = false;
  for (let ply = 0; ply < cap && !game.board.result; ply++) {
    const board = game.board;
    const key = JSON.stringify([board.turn, PAWNS.map(pawn => board.positions[pawn]), board.queue.map(tile => [tile.id, tile.neutral]), [...board.closed].sort()]);
    if (seen.has(key)) repeated = true;
    seen.add(key);
    const seat = board.turn;
    const own = view(game, seat);
    const move = pickMove({ board: own.board, seat, private: own.private! }, pool[seat], rng);
    assert.ok(move, 'No legal move in a live state');
    assert.ok(legal(board, own.private!.chosen).some(candidate => candidate.tile === move.tile && candidate.to === move.to));
    const rank = board.queue.findIndex(tile => tile.id === move.tile);
    assert.equal(resolves(board.queue, rank), move.pawn);
    assert.ok(adjacent(move.from).includes(move.to));
    assert.ok(permissions(rank).move && (move.capture ? permissions(rank).capture : true));
    game = play(game, seat, move);
    integrity(game);
  }
  if (repeated) repeats++;
  const result = game.board.result;
  if (!result) capped++;
  else {
    reasons[result.reason] = (reasons[result.reason] || 0) + 1;
    if (result.winner === null) draws++;
    else {
      if (result.winner === first) firstWins++;
      if (result.winner === other(first)) secondWins++;
      records[game.seats[result.winner].chosen!].won++;
    }
  }
  lengths.push(game.board.history.length);
  if ((index + 1) % 2500 === 0) console.error('Completed ' + (index + 1) + ' simulations');
}
lengths.sort((a, b) => a - b);
const avg = lengths.reduce((sum, current) => sum + current, 0) / count;
console.log(JSON.stringify({
  games: count, seed, cap, firstWins, secondWins, draws, terminationReasons: reasons, capped, repeatedPublicStates: repeats,
  lengths: { min: lengths[0], median: lengths[Math.floor(count / 2)], p95: lengths[Math.floor(count * .95)], max: lengths.at(-1), avg },
  illegalStates: 0, crashes: 0, identities: records,
}, null, 2));

