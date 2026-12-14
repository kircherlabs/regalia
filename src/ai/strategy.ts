import { adjacent, REGALIA, SPACES } from '../game/board.ts';
import type { Space } from '../game/board.ts';
import { advance, legal, other, PAWNS, QUARRY, resolves } from '../game/rules.ts';
import type { Move, Pawn, Player, Private, Public, Random } from '../game/rules.ts';

export const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'] as const;
export type Level = typeof LEVELS[number];
export type Perspective = { board: Public; seat: Player; private: Private };
export type Belief = { pawn: Pawn; probability: number };
const distance: Partial<Record<Space, number>> = { regalia: 0 };
const spaces: Space[] = [REGALIA];
for (const from of spaces) {
  for (const to of adjacent(from)) {
    if (distance[to] !== undefined) continue;
    distance[to] = distance[from]! + 1;
    spaces.push(to);
  }
}
if (spaces.length !== SPACES.length) throw new Error('Board has unreachable spaces.');
const depth = (space: Space | null) => space ? distance[space]! : 8;
const targets = (pawn: Pawn): readonly Pawn[] => QUARRY[pawn];

export function beliefOf({ board, seat, private: own }: Perspective): Belief[] {
  const candidates = PAWNS.filter(pawn => !own.hand.includes(pawn) && !!board.positions[pawn]);
  const actions = board.history.filter(move => move.player !== seat).slice(-20);
  const predictions = candidates.map(pawn => {
    let evidence = (4 - depth(board.positions[pawn])) * 0.15;
    for (const [index, move] of actions.entries()) {
      const weight = 0.45 + 0.55 * (index + 1) / actions.length;
      if (move.pawn === pawn) evidence += weight * (0.18 + (depth(move.from) - depth(move.to)) * 0.52);
      if (move.capture && targets(pawn).includes(move.capture)) evidence += weight * 0.66;
    }
    return { pawn, probability: Math.exp(Math.max(-7, Math.min(7, evidence))) };
  });
  const total = predictions.reduce((sum, entry) => sum + entry.probability, 0);
  return predictions.map(entry => ({ ...entry, probability: entry.probability / total }));
}

export function pickIdentity({ board, private: own }: Perspective, level: Level, rng: Random = Math.random): Pawn {
  if (level === 'Easy') return own.hand[Math.floor(rng() * own.hand.length)];
  const scores = own.hand.map(pawn => {
    const from = board.positions[pawn]!;
    const index = board.queue.findIndex(tile => tile.id === pawn);
    const exits = adjacent(from).filter(space => !Object.values(board.positions).includes(space));
    const threat = own.hand.reduce((sum, rival) => sum + Number(targets(rival).includes(pawn)), 0);
    const score = 0.50 * exits.length - 0.41 * index - 1.25 * depth(from) + 0.25 * threat
      + targets(pawn).filter(target => board.queue.findIndex(tile => tile.id === target) > 2).length * 0.29;
    return { pawn, score: score + 0.38 * rng() };
  });
  return scores.sort((a, b) => b.score - a.score)[0].pawn;
}

function pair(seat: Player, mine: Pawn, rival: Pawn): [Pawn, Pawn] {
  return seat === 0 ? [mine, rival] : [rival, mine];
}
function scoreBoard(board: Public, pair: [Pawn, Pawn], seat: Player): number {
  if (board.result) return board.result.winner === null ? 0 : board.result.winner === seat ? 110 : -110;
  const mine = pair[seat];
  const theirs = pair[other(seat)];
  const strength = (pawn: Pawn) => {
    const at = board.positions[pawn];
    const rank = board.queue.findIndex(tile => tile.id === pawn);
    const quarryCount = targets(pawn).filter(target => board.captured.includes(target)).length;
    const activated = board.queue.slice(0, 3).some((_, i) => resolves(board.queue, i) === pawn);
    return (4 - depth(at)) * 4 + (quarryCount ** 2) * 3.5
      + (8 - rank) * 0.43 + (activated && depth(at) === 1 ? 6 : 0);
  };
  const actions = legal(board, pair[board.turn]);
  const threatened = board.turn === seat ? theirs : mine;
  const immediate = actions.some(move => move.to === REGALIA || move.capture === threatened
    || (move.capture && targets(pair[board.turn]).every(target => target === move.capture || board.captured.includes(target))));
  const danger = immediate ? (board.turn === seat ? 26 : -31) : 0;
  return strength(mine) - strength(theirs) + danger;
}
function tactical(board: Public, chosen: Pawn, move: Move, rng: Random): number {
  if (move.to === REGALIA) return 100;
  if (move.capture === chosen) return -100;
  const capture = !!move.capture;
  const quarry = capture && targets(chosen).includes(move.capture!);
  if (quarry && targets(chosen).every(target => target === move.capture || board.captured.includes(target))) return 95;
  return (move.pawn === chosen ? (depth(move.from) - depth(move.to)) * 2.8 : 0)
    + (quarry ? 5 : capture && board.captured.length < 3 ? 1.7 : capture ? -2 : 0)
    + (capture ? 0 : (4 - depth(move.to)) * 0.4) + rng() * 3;
}
function sample(beliefs: Belief[], rng: Random): Pawn {
  let roll = rng();
  for (const entry of beliefs) {
    roll -= entry.probability;
    if (roll <= 0) return entry.pawn;
  }
  return beliefs[beliefs.length - 1].pawn;
}

export function pickMove(input: Perspective, level: Level, rng: Random = Math.random): Move | null {
  const { board, seat, private: own } = input;
  const mine = own.chosen;
  if (!mine || board.turn !== seat) return null;
  const moves = legal(board, mine);
  if (!moves.length) return null;
  const beliefs = beliefOf(input);
  if (!beliefs.length) return moves[0];
  const wins = moves.filter(move => move.to === REGALIA || beliefs.every(entry => advance(board, pair(seat, mine, entry.pawn), move, false).result?.winner === seat));
  if (wins.length) return wins[Math.floor(rng() * wins.length)];
  if (level === 'Easy') {
    const safe = moves.filter(move => move.capture !== mine);
    const pool = safe.length ? safe : moves;
    return pool[Math.floor(rng() * pool.length)];
  }
  const ranked = moves.map(move => {
    const expected = beliefs.reduce((total, guess) => {
      const identities = pair(seat, mine, guess.pawn);
      const next = advance(board, identities, move, false);
      return total + guess.probability * scoreBoard(next, identities, seat);
    }, 0);
    const cover = move.pawn === mine ? -0.3 * board.history.slice(-6).filter(entry => entry.player === seat && entry.pawn === mine).length : 0.3;
    return { move, expected: expected + cover + rng() * 0.65, visits: 0, sum: 0 };
  }).sort((a, b) => b.expected - a.expected);
  if (level === 'Medium') return ranked[0].move;
  if (level === 'Hard') {
    return ranked.slice(0, 8).map(candidate => {
      let worstExpected = 0;
      for (const guess of beliefs) {
        const identities = pair(seat, mine, guess.pawn);
        const next = advance(board, identities, candidate.move, false);
        const replies = legal(next, guess.pawn)
          .map(move => ({ move, score: tactical(next, guess.pawn, move, rng) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 7);
        const scores = replies.map(({ move }) => scoreBoard(advance(next, identities, move, false), identities, seat));
        worstExpected += guess.probability * (scores.length ? Math.min(...scores) : scoreBoard(next, identities, seat));
      }
      return { move: candidate.move, score: 0.26 * candidate.expected + 0.74 * worstExpected };
    }).sort((a, b) => b.score - a.score)[0].move;
  }

  // Root information-set search. Roots share statistics across all sampled
  // opponents. Each sampled world has its own legal rollout and evaluator.
  const roots = ranked.slice(0, 12);
  const trials = 280;
  for (let trial = 0; trial < trials; trial++) {
    const selected = roots.reduce((best, root) => {
      const ucb = (item: typeof root) => item.visits
        ? item.sum / item.visits + 0.82 * Math.sqrt(Math.log(trial + 1) / item.visits)
        : Infinity;
      return ucb(root) > ucb(best) ? root : best;
    });
    const identities = pair(seat, mine, sample(beliefs, rng));
    let next = advance(board, identities, selected.move, false);
    for (let ply = 0; ply < 10 && !next.result; ply++) {
      const side = next.turn;
      const options = legal(next, identities[side]);
      if (!options.length) break;
      let best = options[0];
      let bestValue = -Infinity;
      for (const move of options) {
        const value = move.capture === identities[other(side)] ? 100 : tactical(next, identities[side], move, rng);
        if (value > bestValue) {
          best = move;
          bestValue = value;
        }
      }
      next = advance(next, identities, best, false);
    }
    selected.visits++;
    selected.sum += Math.tanh(scoreBoard(next, identities, seat) / 28);
  }
  return roots.sort((a, b) =>
    (b.sum / b.visits + 0.29 * Math.tanh(b.expected / 28))
    - (a.sum / a.visits + 0.29 * Math.tanh(a.expected / 28)),
  )[0].move;
}

