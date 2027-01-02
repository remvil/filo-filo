// Playing together from different devices: what travels and how the clocks are lined up.
// No DOM and no audio, so it can be tested alone.
import { MODULES } from './modules.js';
import { SOUNDS } from './sounds.js';
export const SEND_MS = 50;             // at most this often
const CODE = /^[a-z0-9]{10}$/;

// A chat line as it is shown: one line, no hidden characters, short.
export const LINE = 200;
export const cleanLine = text => (typeof text === 'string' ? text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').trim().slice(0, LINE) : '');

export const roomIn = hash => {
  const code = new URLSearchParams(hash.slice(1)).get('room');
  return code && CODE.test(code) ? code : null;
};
export function newCode(random = n => crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(10), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
}

const round = v => Math.round(v * 1000) / 1000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Places travel as shares of the stage right of the tray, so they fit any screen.
const across = (scene, x) => round((x - scene.tray) / (scene.w - scene.tray));

// What the others need to hear and see me. Strings and theremin voices:
// [id, x, note, volume, wave, wrist filter, resonance, linked modules as bits, 1 if theremin, half length, angle].
// Plus the sound of the scene, whether the clock runs, the modules, face and head, and the hands:
// [pinching, x, y of each of the 21 points], or [pinching, x, y] for a mouse or a finger. Never the picture.
export function stateOf(scene, { head, mouth, mix = 0, hands = [], pointers = [] } = {}) {
  const down = y => round(y / scene.h);
  const voices = [...scene.strings, ...scene.leads].map(s => {
    const level = s.lead ? (s.by ? 0.42 : 0) : scene.closing(s) ? 0 : scene.level(s);
    const links = scene.linksOf(s).reduce((bits, m) => bits | 1 << MODULES.findIndex(d => d.id === m.id), 0);
    return [s.id, across(scene, s.x), round(s.note), round(level), round(s.morph), round(scene.tone(s)), round(s.spread), links, s.lead ? 1 : 0,
      round((s.half || 0) / scene.unit), round(s.angle || 0)];
  });
  return {
    sound: scene.sound, run: scene.running ? 1 : 0, v: voices,
    m: scene.modules.map(m => [round(m.a), round(m.b), m.docked ? 0 : 1, across(scene, m.x || 0), down(m.y || 0)]),
    h: [...hands.map(h => [h.down ? 1 : 0, ...h.pts.flatMap(p => [across(scene, p.x), down(p.y)])]),
      ...pointers.map(p => [p.down ? 1 : 0, across(scene, p.x), down(p.y)])].slice(0, 4),
    head: head ? [round(head.echo), round(head.bend), round(head.shine)] : null,
    mouth: mouth && mix > 0 ? [round(mouth.open), round(mouth.wide), round(mix)] : null,
  };
}

const numbers = (row, length) => Array.isArray(row) && row.length === length && row.every(Number.isFinite);

// Another player's state as something the sound engine can play like a scene of its own.
// Nothing that arrives is trusted: whatever is out of range is brought back or thrown away.
export function guestScene({ bpm, bars }, data) {
  const modules = MODULES.map((def, i) => {
    const row = numbers(data.m?.[i], 5) ? data.m[i] : [def.a, def.b, 0, 0, 0];
    return { ...def, a: clamp(row[0], 0, 1), b: clamp(row[1], 0, 1), docked: !row[2], x: clamp(row[3], -0.5, 1.5), y: clamp(row[4], 0, 1) };
  });
  const strings = [], leads = [];
  for (const row of Array.isArray(data.v) ? data.v.slice(0, 16) : []) {
    if (!numbers(row, 11)) continue;
    const [id, x, note, level, morph, tone, spread, links, lead, half, angle] = row;
    (lead ? leads : strings).push({ id, x, note: clamp(note, 0, 127), level: clamp(level, 0, 1), morph: clamp(morph, 0, 3), tone: clamp(tone, 0, 1),
      spread: clamp(spread, 0, 1), links: modules.filter((m, i) => links >> i & 1), lead: !!lead, by: lead && level > 0,
      half: clamp(half, 0, 1), angle: clamp(angle, -100, 100) });
  }
  return {
    bpm, bars, advance: false,                 // their notes already follow their chords
    running: !!data.run, sound: Object.hasOwn(SOUNDS, data.sound) ? data.sound : 'synth', strings, leads, modules,
    linksOf: s => s.links, level: s => s.level, tone: s => s.tone, closing: () => false,
  };
}

export function guestHands(data) {
  return (Array.isArray(data.h) ? data.h.slice(0, 4) : []).filter(row => numbers(row, 43) || numbers(row, 3)).map(([down, ...flat]) => ({
    down: !!down, pts: Array.from({ length: flat.length / 2 }, (_, i) => ({ x: clamp(flat[2 * i], -0.5, 1.5), y: clamp(flat[2 * i + 1], -0.5, 1.5) })),
  }));
}

export function guestFace(data) {
  const head = numbers(data.head, 3) ? { echo: clamp(data.head[0], 0, 1), bend: clamp(data.head[1], -1, 1), shine: clamp(data.head[2], 0, 1) } : undefined;
  const mouth = numbers(data.mouth, 3) ? { open: clamp(data.mouth[0], 0, 1), wide: clamp(data.mouth[1], 0, 1) } : null;
  return { head, mouth, mix: mouth ? clamp(data.mouth[2], 0, 1) : 0 };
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
