import { adjacent, isLion, LIONS, REGALIA } from './board.ts';
import type { Space } from './board.ts';

export const QUARRY = {
  Priestess: ['Wizard', 'Archer', 'Jester'],
  Assassin: ['Jester', 'King', 'Priestess'],
  Wizard: ['Knight', 'Jester', 'Assassin'],
  Demon: ['Priestess', 'Wizard', 'Knight'],
  Knight: ['Assassin', 'Demon', 'Wizard'],
  King: ['Archer', 'Priestess', 'Demon'],
  Jester: ['King', 'Assassin', 'Archer'],
  Archer: ['King', 'Knight', 'Demon'],
} as const;
export type Pawn = keyof typeof QUARRY;
export const PAWNS = Object.keys(QUARRY) as Pawn[];
export type Player = 0 | 1;
export const other = (player: Player): Player => player === 0 ? 1 : 0;
export type Positions = Record<Pawn, Space | null>;
export type Tile = { id: Pawn; neutral: boolean };
export type Move = { tile: Pawn; pawn: Pawn; from: Space; to: Space; capture: Pawn | null };
export type Entry = Move & { player: Player; number: number };
export type Reason = 'regalia' | 'identity' | 'quarry' | 'fourth' | 'resign' | 'double-quarry' | 'blocked';
export type Result = { winner: Player | null; reason: Reason; revealed?: Pawn };
export type Private = { hand: Pawn[]; chosen: Pawn | null };
export type Public = {
  positions: Positions; queue: Tile[]; first: Player; turn: Player; number: number;
  closed: Space[]; captured: Pawn[]; history: Entry[]; result: Result | null;
  phase: 'choosing' | 'playing' | 'finished';
};
export type Game = { board: Public; seats: [Private, Private] };
export type View = { board: Public; seat: Player | null; private: Private | null; ready: [boolean, boolean] };
export type Random = () => number;

function shuffle<T>(values: readonly T[], rng: Random): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function setup(first: Player = 0, rng: Random = Math.random): Game {
  const positions = Object.fromEntries(shuffle(PAWNS, rng).map((pawn, i) => [pawn, LIONS[i]])) as Positions;
  const queue = shuffle(PAWNS, rng).map(id => ({ id, neutral: false }));
  const deal = shuffle(PAWNS, rng);
  return {
    board: { positions, queue, phase: 'choosing', first, turn: first, number: 1, closed: [], captured: [], history: [], result: null },
    seats: [{ hand: deal.slice(0, 3), chosen: null }, { hand: deal.slice(3, 6), chosen: null }],
  };
}
export function view(game: Game, seat: Player | null): View {
  const own = seat === null ? null : game.seats[seat];
  return {
    board: game.board, seat, private: own && { chosen: own.chosen, hand: [...own.hand] },
    ready: [!!game.seats[0].chosen, !!game.seats[1].chosen],
  };
}
export function choose(game: Game, seat: Player, pawn: Pawn): Game {
  const own = game.seats[seat];
  if (game.board.phase !== 'choosing' || own.chosen || !own.hand.includes(pawn)) throw new Error('This identity cannot be selected.');
  const seats: Game['seats'] = [...game.seats];
  seats[seat] = { ...own, chosen: pawn };
  const board = seats.every(player => player.chosen) ? { ...game.board, phase: 'playing' as const } : game.board;
  return { board, seats };
}

export const permissions = (index: number) => ({
  move: index >= 0 && index < 5, capture: index >= 0 && index < 2, regalia: index >= 0 && index < 3,
});
export function resolves(queue: readonly Tile[], index: number): Pawn | null {
  for (let i = index; i >= 0 && i < queue.length; i++) {
    if (!queue[i].neutral) return queue[i].id;
  }
  return null;
}
export function occupants(board: Public): Partial<Record<Space, Pawn>> {
  const result: Partial<Record<Space, Pawn>> = {};
  for (const pawn of PAWNS) {
    const at = board.positions[pawn];
    if (at) result[at] = pawn;
  }
  return result;
}

export function legal(board: Public, chosen: Pawn | null): Move[] {
  if (board.phase !== 'playing' || !chosen) return [];
  const occupied = occupants(board);
  const actions: Move[] = [];
  for (let index = 0; index < 5; index++) {
    const pawn = resolves(board.queue, index);
    const from = pawn && board.positions[pawn];
    if (!pawn || !from) continue;
    const flags = permissions(index);
    for (const to of adjacent(from)) {
      const capture = occupied[to] ?? null;
      if (board.closed.includes(to) || (capture && !flags.capture)) continue;
      if (to === REGALIA && (!flags.regalia || pawn !== chosen || capture)) continue;
      actions.push({ tile: board.queue[index].id, pawn, from, to, capture });
    }
  }
  return actions;
}

// Advance an already generated move, including when evaluating hypothesized identities.
export function advance(board: Public, chosen: readonly [Pawn, Pawn], move: Move, record = true): Public {
  const actor = board.turn;
  const opponent = other(actor);
  const positions = { ...board.positions, [move.pawn]: move.to };
  const used = board.queue.find(tile => tile.id === move.tile)!;
  let queue = [...board.queue.filter(tile => tile.id !== move.tile), used];
  let captured = board.captured;
  let result: Result | null = null;
  if (move.to === REGALIA) result = { winner: actor, reason: 'regalia', revealed: chosen[actor] };
  if (move.capture) {
    positions[move.capture] = null;
    captured = [...captured, move.capture];
    const actorQuarry = QUARRY[chosen[actor]].every(target => captured.includes(target));
    const rivalQuarry = QUARRY[chosen[opponent]].every(target => captured.includes(target));
    if (move.capture === chosen[opponent]) result = { winner: actor, reason: 'identity', revealed: move.capture };
    else if (move.capture === chosen[actor]) result = { winner: opponent, reason: 'identity', revealed: move.capture };
    else if (actorQuarry && rivalQuarry) result = { winner: null, reason: 'double-quarry' };
    else if (actorQuarry) result = { winner: actor, reason: 'quarry', revealed: chosen[actor] };
    else if (rivalQuarry) result = { winner: opponent, reason: 'quarry', revealed: chosen[opponent] };
    else if (captured.length >= 4) result = { winner: opponent, reason: 'fourth' };
    if (!result) queue = queue.map(tile => tile.id === move.capture ? { ...tile, neutral: true } : tile);
  }
  const next = {
    ...board, positions, queue, captured, result, turn: opponent, number: board.number + 1,
    closed: isLion(move.from) ? [...board.closed, move.from] : board.closed,
    history: record ? [...board.history, { ...move, player: actor, number: board.number }] : board.history,
    phase: result ? 'finished' as const : 'playing' as const,
  };
  if (!result && legal(next, chosen[opponent]).length === 0) {
    return { ...next, phase: 'finished', result: { winner: null, reason: 'blocked' } };
  }
  return next;
}

export function play(game: Game, actor: Player, request: Pick<Move, 'tile' | 'to'>): Game {
  if (game.board.turn !== actor) throw new Error("Wait for your opponent's turn.");
  const chosen = game.seats.map(seat => seat.chosen) as [Pawn | null, Pawn | null];
  const move = legal(game.board, chosen[actor]).find(candidate => candidate.tile === request.tile && candidate.to === request.to);
  if (!move || !chosen[0] || !chosen[1]) throw new Error('That action is no longer available.');
  return { ...game, board: advance(game.board, [chosen[0], chosen[1]], move) };
}

export function resign(game: Game, actor: Player): Game {
  if (game.board.phase === 'finished') throw new Error('The game is already finished.');
  return { ...game, board: { ...game.board, phase: 'finished', result: { winner: other(actor), reason: 'resign' } } };
}

export function explain(board: Public, chosen: Pawn, pawn: Pawn, to: Space, tile: Pawn): string {
  const from = board.positions[pawn];
  if (board.closed.includes(to)) return 'This starting space is permanently closed.';
  if (!from || !adjacent(from).includes(to)) return 'This space is not adjacent.';
  const index = board.queue.findIndex(item => item.id === tile);
  if (to === REGALIA && pawn !== chosen) return 'Only your Chosen Pawn can claim the Regalia.';
  if (to === REGALIA && !permissions(index).regalia) return 'This action tile cannot claim the Regalia.';
  if (occupants(board)[to]) return permissions(index).capture ? 'This space is occupied.' : 'Select a capture-enabled action tile.';
  return 'This destination is unavailable.';
}

