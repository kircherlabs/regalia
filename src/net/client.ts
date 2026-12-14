import type { Command, Connection, Snapshot, Welcome } from './protocol.ts';
import { readWithLegacyKey } from '../storage.ts';

const base = (import.meta.env.VITE_MULTIPLAYER_URL || '').replace(/\/+$/, '');
const key = 'regalia-room-v1';
async function send<T>(path: string, body?: object, token?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(base + '/api/' + path, {
    method: body ? 'POST' : 'GET', signal, cache: 'no-store',
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  const value = await response.json().catch(() => ({ error: 'The multiplayer server is unavailable.' }));
  if (!response.ok || value.error) throw new Error(value.error || 'The multiplayer request failed.');
  return value;
}
export const createRoom = (experienced: boolean) => send<Welcome>('rooms', { experienced });
export const joinRoom = (code: string) => send<Welcome>('rooms/' + encodeURIComponent(code.toUpperCase()) + '/join', {});
export const getRoom = (connection: Connection, signal?: AbortSignal) =>
  send<Snapshot>('rooms/' + connection.code, undefined, connection.token, signal);
export const sendCommand = (connection: Connection, command: Command) =>
  send<Snapshot>('rooms/' + connection.code + '/commands', command, connection.token);

export function storeRoom(connection: Connection) {
  try { localStorage.setItem(key, JSON.stringify(connection)); } catch { /* Private storage may be disabled. */ }
}
export function savedRoom(): Connection | null {
  try {
    const value = JSON.parse(readWithLegacyKey(key) || 'null');
    return value && /^[A-Z2-9]{10}$/.test(value.code) && typeof value.token === 'string' && [0, 1].includes(value.seat) ? value : null;
  } catch { return null; }
}

