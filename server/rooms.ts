import { randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { choose, PAWNS, play, resign, setup, view } from '../src/game/rules.ts';
import { SPACES } from '../src/game/board.ts';
import type { Game, Player } from '../src/game/rules.ts';
import type { Snapshot, Welcome } from '../src/net/protocol.ts';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const lifetime = 7 * 24 * 60 * 60 * 1_000;
const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const sameToken = (a: string, b: string) => timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

type Room = { code: string; host: string; guest: string | null; game: Game; version: number; round: number; rematch: [boolean, boolean]; expires: number };
type Row = Omit<Room, 'game' | 'rematch'> & { game: string; rematch: string };
export class RoomError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function openRooms(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000;
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY, host TEXT NOT NULL, guest TEXT, game TEXT NOT NULL, version INTEGER NOT NULL,
      round INTEGER NOT NULL, rematch TEXT NOT NULL, expires INTEGER NOT NULL
    );`);
  const read = db.prepare('SELECT * FROM rooms WHERE code = ? AND expires > ?');
  const insert = db.prepare('INSERT INTO rooms VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const save = db.prepare('UPDATE rooms SET guest=?, game=?, version=?, round=?, rematch=?, expires=? WHERE code=?');

  function roomFor(code: string): Room {
    const row = read.get(code, Date.now()) as Row | undefined;
    if (!row) throw new RoomError(404, 'This room code was not found or has expired.');
    return { ...row, game: JSON.parse(row.game), rematch: JSON.parse(row.rematch) };
  }
  function snapshot(room: Room, seat: Player): Snapshot {
    return {
      ...view(room.game, seat), code: room.code, version: room.version, round: room.round,
      joined: !!room.guest, rematch: room.rematch,
    };
  }
  function persist(room: Room) {
    room.version++;
    save.run(room.guest, JSON.stringify(room.game), room.version, room.round, JSON.stringify(room.rematch), Date.now() + lifetime, room.code);
  }
  function authenticate(room: Room, token: string): Player {
    if (!/^[0-9a-f]{64}$/.test(token)) throw new RoomError(401, 'A room session is required.');
    const hash = tokenHash(token);
    if (sameToken(hash, room.host)) return 0;
    if (room.guest && sameToken(hash, room.guest)) return 1;
    throw new RoomError(403, 'This session does not belong to the room.');
  }
  function transaction<T>(change: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = change();
      db.exec('COMMIT');
      return value;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function create(experienced: boolean): Welcome {
    return transaction(() => {
      db.prepare('DELETE FROM rooms WHERE expires < ?').run(Date.now());
      let code: string;
      do {
        code = Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join('');
      } while (read.get(code, Date.now()));
      const token = randomBytes(32).toString('hex');
      const game = setup(experienced ? randomInt(2) as Player : 0, secureRandom);
      const room: Room = { code, host: tokenHash(token), guest: null, game, version: 1, round: 1, rematch: [false, false], expires: Date.now() + lifetime };
      insert.run(code, room.host, null, JSON.stringify(game), 1, 1, '[false,false]', room.expires);
      return { connection: { code, token, seat: 0 }, snapshot: snapshot(room, 0) };
    });
  }
  function join(code: string): Welcome {
    return transaction(() => {
      const room = roomFor(code);
      if (room.guest) throw new RoomError(409, 'This room already has two players.');
      const token = randomBytes(32).toString('hex');
      room.guest = tokenHash(token);
      persist(room);
      return { connection: { code, token, seat: 1 }, snapshot: snapshot(room, 1) };
    });
  }
  function command(code: string, token: string, body: Record<string, unknown>): Snapshot {
    return transaction(() => {
      const room = roomFor(code);
      const seat = authenticate(room, token);
      if (body.round !== room.round) throw new RoomError(409, 'The round changed. Try again.');
      try {
        switch (body.kind) {
          case 'choose':
            if (!PAWNS.includes(body.pawn as never)) throw new Error('Choose one of your identity cards.');
            room.game = choose(room.game, seat, body.pawn as typeof PAWNS[number]);
            break;
          case 'move': {
            if (body.version !== room.version) throw new RoomError(409, 'The board changed. Select an action again.');
            const move = body.move as { tile: typeof PAWNS[number]; to: typeof SPACES[number] } | undefined;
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
              room.game = setup(randomInt(2) as Player, secureRandom);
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
      persist(room);
      return snapshot(room, seat);
    });
  }
  function get(code: string, token: string) {
    const room = roomFor(code);
    return snapshot(room, authenticate(room, token));
  }
  return { create, join, get, command, close: () => db.close() };
}


