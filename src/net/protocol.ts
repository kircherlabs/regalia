import type { Move, Pawn, Player, View } from '../game/rules.ts';

export type Connection = { code: string; token: string; seat: Player };
export type Snapshot = View & {
  code: string; version: number; round: number; joined: boolean; rematch: [boolean, boolean];
};
export type Command =
  | { kind: 'choose'; pawn: Pawn; round: number }
  | { kind: 'move'; move: Pick<Move, 'tile' | 'to'>; round: number; version: number }
  | { kind: 'resign' | 'rematch'; round: number };
export type Welcome = { connection: Connection; snapshot: Snapshot };

