import { SPACES } from '../src/game/board.ts';
import { choose, PAWNS, play, resign, setup, view } from '../src/game/rules.ts';
import type { Game, Move, Pawn, Player, Random } from '../src/game/rules.ts';
import type { Snapshot } from '../src/net/protocol.ts';

export const roomAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const roomLifetime = 7 * 24 * 60 * 60 * 1_000;

export type Room = {
  code: string; host: string; guest: string | null; game: Game;
  version: number; round: number; rematch: [boolean, boolean]; expires: number;
};

export class RoomError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function roomSnapshot(room: Room, seat: Player): Snapshot {
  return {
    ...view(room.game, seat), code: room.code, version: room.version, round: room.round,
    joined: !!room.guest, rematch: room.rematch,
  };
}

export function applyCommand(room: Room, seat: Player, body: Record<string, unknown>, random: Random) {
  if (body.round !== room.round) throw new RoomError(409, 'The round changed. Try again.');
  try {
    switch (body.kind) {
      case 'choose':
        if (!PAWNS.includes(body.pawn as Pawn)) throw new Error('Choose one of your identity cards.');
        room.game = choose(room.game, seat, body.pawn as Pawn);
        break;
      case 'move': {
        if (body.version !== room.version) throw new RoomError(409, 'The board changed. Select an action again.');
        const move = body.move as Pick<Move, 'tile' | 'to'> | undefined;
        if (!move || !PAWNS.includes(move.tile) || !SPACES.includes(move.to)) throw new Error('That action is invalid.');
        room.game = play(room.game, seat, move);
        break;
      }
      case 'resign':
        if (!room.guest) throw new Error('Wait for the other player to join.');
        room.game = resign(room.game, seat);
        break;
      case 'rematch':
        if (room.game.board.phase !== 'finished') throw new Error('Finish the current game first.');
        room.rematch[seat] = true;
        if (room.rematch.every(Boolean)) {
          room.round++;
          room.game = setup(random() < .5 ? 0 : 1, random);
          room.rematch = [false, false];
        }
        break;
      default:
        throw new Error('Unknown multiplayer command.');
    }
  } catch (error) {
    if (error instanceof RoomError) throw error;
    throw new RoomError(422, error instanceof Error ? error.message : 'This action is unavailable.');
  }
}

