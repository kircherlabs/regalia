import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { openRooms, RoomError } from './rooms.ts';

async function readJSON(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 3_072) throw new RoomError(413, 'This request is too large.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new RoomError(400, 'A JSON object is required.');
  }
}
function json(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

export function roomServer(path: string, origins: string[], staticFile?: (request: IncomingMessage, response: ServerResponse) => boolean) {
  const rooms = openRooms(path);
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const origin = request.headers.origin;
    response.setHeader('Vary', 'Origin');
    if (origin && !origins.includes(origin)) {
      json(response, 403, { error: 'This site origin is not configured for multiplayer.' });
      return;
    }
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
      return;
    }
    try {
      const url = new URL(request.url || '/', 'http://localhost');
      const method = request.method;
      const token = (request.headers.authorization || '').replace(/^Bearer /, '');
      if (method === 'GET' && url.pathname === '/api/health') return json(response, 200, { ok: true });
      if (method === 'POST' && url.pathname === '/api/rooms') {
        const body = await readJSON(request);
        return json(response, 201, rooms.create(body.experienced === true));
      }
      const route = /^\/api\/rooms\/([A-HJ-NP-Z2-9]{10})(?:\/(join|commands))?$/.exec(url.pathname);
      if (route) {
        const [, code, action] = route;
        if (action === 'join' && method === 'POST') return json(response, 200, rooms.join(code));
        if (!action && method === 'GET') return json(response, 200, rooms.get(code, token));
        if (action === 'commands' && method === 'POST') {
          const body = await readJSON(request);
          return json(response, 200, rooms.command(code, token, body));
        }
      }
      if (staticFile?.(request, response)) return;
      json(response, 404, { error: 'This multiplayer route was not found.' });
    } catch (error) {
      if (error instanceof RoomError) json(response, error.status, { error: error.message });
      else {
        console.error(error);
        json(response, 500, { error: 'The multiplayer server encountered a problem.' });
      }
    }
  });
  server.on('close', () => rooms.close());
  return server;
}


