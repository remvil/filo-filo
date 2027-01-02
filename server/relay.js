// The rules of a room, apart from Cloudflare so that they can be tested.
export const MAX_PLAYERS = 4;
export const MAX_BYTES = 4000;
export const MAX_SIGNAL = 20000;     // setting up a video link takes longer texts
export const PER_SECOND = 80;          // messages from one player; more are dropped

export const cleanName = name => String(name ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 16) || '?';

const RELAYED = new Set(['state', 'pluck', 'tune', 'echo', 'echoed', 'signal', 'chat']);

// players: [{ id, name, send(text) }]. Handles one message from "from".
export function relay(players, from, text, now) {
  if (typeof text !== 'string' || text.length > MAX_SIGNAL) return;
  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (m?.t === 'ping') return from.send(JSON.stringify({ t: 'pong', c: m.c, now }));
  if (!RELAYED.has(m?.t) || (text.length > MAX_BYTES && m.t !== 'signal')) return;
  const out = JSON.stringify({ ...m, from: from.id });
  for (const p of players) if (p.id !== from.id && (m.to === undefined || m.to === p.id)) p.send(out);
}

// Whoever has been in the room longest sets scale and tempo.
export const hostOf = players => Math.min(...players.map(p => p.id));
