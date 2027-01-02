// Playing together from different devices: what travels and how the clocks are lined up.
// No DOM and no audio, so it can be tested alone.
export const SEND_MS = 50;             // at most this often
const CODE = /^[a-z0-9]{10}$/;

export const roomIn = hash => {
  const code = new URLSearchParams(hash.slice(1)).get('room');
  return code && CODE.test(code) ? code : null;
};
export function newCode(random = n => crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(10), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
}

const round = v => Math.round(v * 100) / 100;

// What the others need to sound like me: [id, note, level, wave, wrist filter] for each voice.
export function voicesOf(scene) {
  const share = 0.5 / Math.sqrt(Math.max(1, scene.strings.length));
  return [...scene.strings, ...scene.leads].map(s => {
    const level = s.lead ? (s.by ? 0.42 : 0) : scene.closing(s) ? 0 : scene.level(s) * share;
    return [s.id, round(s.note), round(level), round(s.morph), round(scene.tone(s))];
  }).filter(v => v[2] > 0);
}

// The server's clock minus mine, from one question and answer: the shortest trip is the most exact.
export function bestOffset(samples) {
  const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
  return best.offset;
}
export const sample = (sent, received, server) => ({ rtt: received - sent, offset: server - (sent + received) / 2 });

export function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// The first tick of the shared grid that is still ahead: tick 0 is at "origin", same unit as "now".
export function gridAt(now, origin, length, ahead = 0.05) {
  const tick = Math.max(0, Math.ceil((now + ahead - origin) / length));
  return { tick, next: origin + tick * length };
}
