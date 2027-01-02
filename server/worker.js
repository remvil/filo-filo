// filo-filo-rooms: one Durable Object per room, passing gestures between players. Nothing is stored.
import { DurableObject } from 'cloudflare:workers';
import { MAX_PLAYERS, PER_SECOND, cleanName, relay, hostOf } from './relay.js';

const ROOM = /^\/rooms\/([a-z0-9]{10})$/;
const ALLOWED = /^(https:\/\/remvil\.github\.io|http:\/\/localhost(:\d+)?)$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url), found = url.pathname.match(ROOM);
    if (!found) return env.ASSETS.fetch(request);
    const origin = request.headers.get('Origin');
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (origin && origin !== url.origin && !ALLOWED.test(origin)) return new Response('Forbidden', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(found[1])).fetch(request);
  },
};

export class Room extends DurableObject {
  players(except) {
    return this.ctx.getWebSockets().filter(ws => ws !== except).map(ws => ({ ...ws.deserializeAttachment(), ws, send: text => { try { ws.send(text); } catch { /* gone */ } } }));
  }

  async fetch(request) {
    const [client, server] = Object.values(new WebSocketPair());
    const others = this.players();
    this.ctx.acceptWebSocket(server);
    if (others.length >= MAX_PLAYERS) {
      server.serializeAttachment({ id: -1, name: '' });
      server.send(JSON.stringify({ t: 'full' }));
      server.close(1000, 'full');
    } else {
      const id = Math.max(0, ...others.map(p => p.id)) + 1;
      // The beat of the room starts when its first player arrives.
      const t0 = others[0]?.t0 ?? Date.now();
      const name = cleanName(new URL(request.url).searchParams.get('name'));
      server.serializeAttachment({ id, name, t0 });
      const peers = others.map(p => ({ id: p.id, name: p.name }));
      server.send(JSON.stringify({ t: 'welcome', id, t0, now: Date.now(), peers, host: hostOf([...peers, { id }]) }));
      for (const p of others) p.send(JSON.stringify({ t: 'join', id, name }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, text) {
    const me = ws.deserializeAttachment();
    if (me.id < 0) return;
    // A simple brake. The count is lost if the object sleeps, which only happens when nobody is sending.
    this.counts ||= new Map();
    const second = Math.floor(Date.now() / 1000), c = this.counts.get(ws);
    if (!c || c.second !== second) this.counts.set(ws, { second, n: 1 });
    else if (++c.n > PER_SECOND) return;
    const players = this.players();
    relay(players, players.find(p => p.ws === ws), text, Date.now());
  }

  webSocketClose(ws) { this.left(ws); }
  webSocketError(ws) { this.left(ws); }
  left(ws) {
    const me = ws.deserializeAttachment();
    try { ws.close(); } catch { /* already closed */ }
    this.counts?.delete(ws);
    if (me.id < 0) return;
    const others = this.players(ws).filter(p => p.id > 0);
    if (others.length) for (const p of others) p.send(JSON.stringify({ t: 'leave', id: me.id, host: hostOf(others) }));
  }
}
