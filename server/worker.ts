import { setup } from '../src/game/rules.ts';
import type { Player } from '../src/game/rules.ts';
import { applyCommand, roomAlphabet, RoomError, roomLifetime, roomSnapshot } from './room-state.ts';
import type { Room } from './room-state.ts';

type StoredRoom = { httpEtag: string; json(): Promise<Room> };
type RoomBucket = {
  get(key: string): Promise<StoredRoom | null>;
  put(key: string, value: string, options: { onlyIf: Headers }): Promise<object | null>;
};
type Env = { ROOMS: RoomBucket };
const webOrigin = 'https://kircherlabs.github.io';
const attempts = 4;
const keyFor = (code: string) => 'rooms/' + code;
const hex = (values: Uint8Array) => Array.from(values, value => value.toString(16).padStart(2, '0')).join('');
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (token: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));

function sameToken(a: string, b: string) {
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function authorize(room: Room, token: string): Promise<Player> {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new RoomError(401, 'A room session is required.');
  const received = await hash(token);
  if (sameToken(received, room.host)) return 0;
  if (room.guest && sameToken(received, room.guest)) return 1;
  throw new RoomError(403, 'This session does not belong to the room.');
}

async function readRoom(bucket: RoomBucket, code: string) {
  const stored = await bucket.get(keyFor(code));
  if (!stored) throw new RoomError(404, 'This room code was not found or has expired.');
  const room = await stored.json();
  if (room.expires <= Date.now()) throw new RoomError(404, 'This room code was not found or has expired.');
  return { room, etag: stored.httpEtag };
}

async function mutate<T>(bucket: RoomBucket, code: string, update: (room: Room) => Promise<T>) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const { room, etag } = await readRoom(bucket, code);
    const response = await update(room);
    room.version++;
    room.expires = Date.now() + roomLifetime;
    if (await bucket.put(keyFor(code), JSON.stringify(room), { onlyIf: new Headers({ 'If-Match': etag }) })) {
      return { room, response };
    }
  }
  throw new RoomError(409, 'The room changed. Try that action again.');
}

async function readJSON(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new RoomError(400, 'A JSON object is required.');
  const decoder = new TextDecoder();
  let body = '';
  let bytes = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    bytes += next.value.byteLength;
    if (bytes > 3072) {
      await reader.cancel();
      throw new RoomError(413, 'This request is too large.');
    }
    body += decoder.decode(next.value, { stream: true });
  }
  try {
    const value = JSON.parse(body + decoder.decode());
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new RoomError(400, 'A JSON object is required.');
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' });
    const json = (body: object, status = 200) => Response.json(body, { status, headers });
    if (origin && origin !== webOrigin) return json({ error: 'This site origin is not configured for multiplayer.' }, 403);
    if (origin) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const { pathname } = new URL(request.url);
    const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const bucket = env.ROOMS;
    try {
      if (request.method === 'GET' && (pathname === '/api/health' || pathname === '/')) {
        return bucket ? json({ ok: true }) : json({ error: 'Room storage is unavailable.' }, 503);
      }
      if (request.method === 'POST' && pathname === '/api/rooms') {
        const body = await readJSON(request);
        const token = newToken();
        const host = await hash(token);
        for (let attempt = 0; attempt < attempts; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(10)), value => roomAlphabet[value & 31]).join('');
          const room: Room = {
            code, host, guest: null, game: setup(body.experienced === true && random() < .5 ? 1 : 0, random),
            version: 1, round: 1, rematch: [false, false], expires: Date.now() + roomLifetime,
          };
          if (await bucket.put(keyFor(code), JSON.stringify(room), { onlyIf: new Headers({ 'If-None-Match': '*' }) })) {
            return json({ connection: { code, token, seat: 0 }, snapshot: roomSnapshot(room, 0) }, 201);
          }
        }
        throw new RoomError(503, 'Could not reserve a room code. Try again.');
      }
      const route = /^\/api\/rooms\/([A-HJ-NP-Z2-9]{10})(?:\/(join|commands))?$/.exec(pathname);
      if (!route) return json({ error: 'This multiplayer route was not found.' }, 404);
      const [, code, action] = route;
      if (action === 'join' && request.method === 'POST') {
        const guestToken = newToken();
        const guest = await hash(guestToken);
        const { room } = await mutate(bucket, code, async room => {
          if (room.guest) throw new RoomError(409, 'This room already has two players.');
          room.guest = guest;
        });
        return json({ connection: { code, token: guestToken, seat: 1 }, snapshot: roomSnapshot(room, 1) });
      }
      if (action === 'commands' && request.method === 'POST') {
        const body = await readJSON(request);
        const { room, response: seat } = await mutate(bucket, code, async room => {
          const seat = await authorize(room, token);
          applyCommand(room, seat, body, random);
          return seat;
        });
        return json(roomSnapshot(room, seat));
      }
      if (!action && request.method === 'GET') {
        const { room } = await readRoom(bucket, code);
        return json(roomSnapshot(room, await authorize(room, token)));
      }
      return json({ error: 'This multiplayer route was not found.' }, 404);
    } catch (error) {
      if (error instanceof RoomError) return json({ error: error.message }, error.status);
      console.error('Room storage or dispatch failed.', error instanceof Error ? error.name : 'Error');
      return json({ error: 'The multiplayer server encountered a problem.' }, 500);
    }
  },
};

