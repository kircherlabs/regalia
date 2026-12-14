import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { legal } from '../src/game/rules.ts';
import { roomServer } from '../server/http.ts';
import { openRooms } from '../server/rooms.ts';
import type { Connection, Snapshot, Welcome } from '../src/net/protocol.ts';

test('private rooms sync two authenticated seats, protect identities and reconnect', async t => {
  const service = roomServer(':memory:', ['https://game.test']);
  service.listen(0, '127.0.0.1');
  await once(service, 'listening');
  t.after(() => service.close());
  const base = 'http://127.0.0.1:' + (service.address() as AddressInfo).port + '/api/';
  async function request(path: string, expected: number, body?: object, token?: string, origin = 'https://game.test') {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { Origin: origin, ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const data = await response.json();
    assert.equal(response.status, expected, JSON.stringify(data));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return data;
  }
  const host: Welcome = await request('rooms', 201, {});
  const path = 'rooms/' + host.connection.code;
  assert.equal(host.snapshot.joined, false);
  assert.equal(host.snapshot.private?.hand.length, 3);
  await request(path, 401);
  await request(path, 403, undefined, 'f'.repeat(64));
  await request(path, 403, undefined, host.connection.token, 'https://different.test');
  const guest: Welcome = await request(path + '/join', 200, {});
  assert.ok(guest.snapshot.joined);
  assert.notEqual(guest.connection.token, host.connection.token);
  await request(path + '/join', 409, {});
  const codeFor = (connection: Connection) => request(path, 200, undefined, connection.token) as Promise<Snapshot>;
  const command = (connection: Connection, expected: number, body: object, round = 1) =>
    request(path + '/commands', expected, { ...body, round }, connection.token) as Promise<Snapshot>;
  const hostPick = host.snapshot.private!.hand[0];
  const guestPick = guest.snapshot.private!.hand[0];
  await command(guest.connection, 422, { kind: 'choose', pawn: hostPick });
  await Promise.all([
    command(host.connection, 200, { kind: 'choose', pawn: hostPick }),
    command(guest.connection, 200, { kind: 'choose', pawn: guestPick }),
  ]);
  const before = await codeFor(host.connection);
  const guestView = await codeFor(guest.connection);
  assert.equal(before.board.phase, 'playing');
  assert.deepEqual(guestView.board, before.board);
  assert.deepEqual(guestView.private, { hand: guest.snapshot.private!.hand, chosen: guestPick });
  assert.ok(!('seats' in guestView) && !('undealt' in guestView));
  assert.ok(!('token' in guestView) && !('guest' in guestView));
  const move = legal(before.board, hostPick)[0];
  await command(guest.connection, 422, { kind: 'move', move, version: before.version });
  await command(host.connection, 422, { kind: 'move', move: { ...move, to: 'regalia' }, version: before.version });
  const after = await command(host.connection, 200, { kind: 'move', move, version: before.version });
  const refresh = await codeFor(guest.connection);
  assert.deepEqual(after.board, refresh.board);
  assert.equal(after.board.history.length, 1);
  await command(host.connection, 409, { kind: 'move', move, version: before.version });
  assert.deepEqual(await codeFor(guest.connection), refresh);
  await command(guest.connection, 200, { kind: 'resign' });
  await command(host.connection, 200, { kind: 'rematch' });
  const rematch = await command(guest.connection, 200, { kind: 'rematch' });
  assert.equal(rematch.round, 2);
  assert.equal(rematch.board.phase, 'choosing');
  assert.equal(rematch.private!.chosen, null);
  await command(guest.connection, 409, { kind: 'resign' });
});

test('room sessions and the committed board survive reopening the database', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'enthrone-test-'));
  const file = join(folder, 'rooms.sqlite');
  t.after(() => rm(folder, { recursive: true, force: true }));
  const rooms = openRooms(file);
  const host = rooms.create(false);
  const guest = rooms.join(host.connection.code);
  const code = host.connection.code;
  const mine = host.snapshot.private!.hand[0];
  rooms.command(code, host.connection.token, { kind: 'choose', pawn: mine, round: 1 });
  const before = rooms.command(code, guest.connection.token, { kind: 'choose', pawn: guest.snapshot.private!.hand[0], round: 1 });
  const move = legal(before.board, mine)[0];
  rooms.command(code, host.connection.token, { kind: 'move', move, round: 1, version: before.version });
  const saved = rooms.get(code, guest.connection.token);
  rooms.close();
  const reopened = openRooms(file);
  try {
    assert.deepEqual(reopened.get(code, guest.connection.token), saved);
  } finally {
    reopened.close();
  }
});

