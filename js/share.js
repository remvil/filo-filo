// A scene as data: what a shared link carries, and what can be saved and loaded again.
// No DOM, so it can be tested alone. Positions do not depend on the size of the screen.
import { MAX_STRINGS, CELLS, TURN } from './scene.js';
import { SCALES, MAGNETS } from './scales.js';
import { MODULES } from './modules.js';
import { SOUNDS } from './sounds.js';

export const SCENE_VERSION = 1;        // change it when the format below changes
const PARAM = 'scene';                 // in the fragment of the address, which is never sent to a server
const MODES = ['build', 'play', 'harp'];
const LIMIT = 6000;                    // longer than any real scene: not worth reading

const round = v => Math.round(v * 1000) / 1000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// A window that changed size can leave something just outside: kept inside what isScene accepts.
const within = (v, lo, hi) => round(clamp(v, lo, hi));

// { v, k: [scale, root, magnet, octave, bpm, bars, mode, chord, round on, sound unless "synth"],
//   s: strings [4 notes, x, half length, angle, wave, wah, resonance, first module or -1],
//   m: modules out of the tray [id, x, y, a, b], w: wires between them [from, to] }
// x is a share of the stage right of the tray, y of the playing height from its middle.
export function snapshot(scene) {
  const out = scene.modules.filter(m => !m.docked), index = m => out.indexOf(m);
  const wires = new Map();
  const strings = scene.strings.map(s => {
    const route = scene.routeOf(s);
    for (const [a, b] of route.wires) wires.set(`${a.id} ${b.id}`, [index(a), index(b)]);
    return [s.notes.slice(), within((s.x - scene.tray) / (scene.w - scene.tray), -0.5, 1.5), within(s.half / scene.unit, 0, 1),
      round(s.baseAngle), round(s.morph), round(s.twist), round(s.spread), route.first ? index(route.first) : -1];
  });
  return {
    v: SCENE_VERSION,
    k: [scene.scale.id, scene.root, scene.magnet.id, scene.octave, scene.bpm, scene.bars, scene.mode, scene.cell, scene.advance ? 1 : 0, ...(scene.sound === 'synth' ? [] : [scene.sound])],
    s: strings,
    m: out.map(m => [m.id, within((m.x - scene.tray) / (scene.w - scene.tray), -0.5, 1.5), within((m.y - scene.middle) / (scene.bottom - scene.top), -2, 2), round(m.a), round(m.b)]),
    w: [...wires.values()],
  };
}

// True only for data that restore() can take as it is.
export function isScene(d) {
  const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
  const int = (v, lo, hi) => Number.isInteger(v) && num(v, lo, hi);
  const rows = (list, max, size) => Array.isArray(list) && list.length <= max && list.every(r => Array.isArray(r) && r.length === size);
  if (d?.v !== SCENE_VERSION || !(Array.isArray(d.k) && (d.k.length === 9 || d.k.length === 10 && Object.hasOwn(SOUNDS, d.k[9]))) || !rows(d.s, MAX_STRINGS, 8) || !rows(d.m, MODULES.length, 5) || !rows(d.w, 64, 2)) return false;
  const [scale, root, magnet, octave, bpm, bars, mode, cell, advance] = d.k;
  const last = d.m.length - 1;
  return SCALES.some(s => s.id === scale) && int(root, 0, 11) && MAGNETS.some(m => m.id === magnet) && int(octave, -2, 2)
    && num(bpm, 30, 240) && [1, 2, 4].includes(bars) && MODES.includes(mode) && int(cell, 0, CELLS - 1) && int(advance, 0, 1)
    && d.s.every(([notes, x, half, angle, morph, twist, spread, first]) => rows([notes], 1, CELLS) && notes.every(n => int(n, 0, 127))
      && num(x, -0.5, 1.5) && num(half, 0, 1) && num(angle, -100, 100) && num(morph, 0, 3) && num(twist, -10, 10) && num(spread, 0, 1) && int(first, -1, last))
    && d.m.every(([id, x, y, a, b]) => MODULES.some(m => m.id === id) && num(x, -0.5, 1.5) && num(y, -2, 2) && num(a, 0, 1) && num(b, 0, 1))
    && new Set(d.m.map(m => m[0])).size === d.m.length
    && d.w.every(([a, b]) => int(a, 0, last) && int(b, 0, last) && a !== b);
}

// Put a scene on stage. What was there can be brought back with undoClear.
export function restore(scene, d) {
  const [scale, root, magnet, octave, bpm, bars, mode, cell, advance, sound = 'synth'] = d.k;
  scene.clear();
  scene.setMode(mode);
  Object.assign(scene, { scale: SCALES.find(s => s.id === scale), root, magnet: MAGNETS.find(m => m.id === magnet), octave, sound, bpm, bars, cell, advance: !!advance, running: true });
  const across = x => scene.tray + x * (scene.w - scene.tray);
  const strings = d.s.map(([notes, x, half, angle, morph, twist, spread]) => {
    const s = scene.addString(clamp(across(x), 0, scene.w), scene.h / 2, clamp(half * scene.unit, scene.minHalf * 1.2, scene.maxHalf), angle + morph * TURN);
    s.notes = notes.map(n => clamp(scene.exact(n), scene.low, scene.high));
    Object.assign(s, { baseAngle: angle, morph, twist, spread });
    s.note = s.target; s.y = scene.yOf(s.target);
    return s;
  });
  const edge = 32 * scene.size;
  const modules = d.m.map(([id, x, y, a, b]) => Object.assign(scene.modules.find(m => m.id === id), {
    a, b, docked: false,
    x: clamp(across(x), scene.tray + edge, scene.w - edge),
    y: clamp(scene.middle + y * (scene.bottom - scene.top), edge, scene.h - edge),
  }));
  reconnect(scene, strings, modules, d);
}

// A wider screen spreads things out: pull back together what was linked where the link was made.
function reconnect(scene, strings, modules, d) {
  // Only a broken link is touched, so on a screen of the same size nothing moves.
  const pull = (m, to, reach) => {
    const far = Math.hypot(m.x - to.x, m.y - to.y);
    if (far < reach) return;
    const k = reach * 0.92 / far;
    m.x = to.x + (m.x - to.x) * k; m.y = to.y + (m.y - to.y) * k;
  };
  // The whole chain moves together towards a string it was acting on.
  const chainOf = i => {
    const found = new Set([i]);
    for (const j of found) for (const [a, b] of d.w) { if (a === j) found.add(b); if (b === j) found.add(a); }
    return [...found].map(j => modules[j]);
  };
  for (let pass = 0; pass < 6; pass++) {
    for (const [a, b] of d.w) pull(modules[b], modules[a], scene.chainReach);
    d.s.forEach((row, i) => {
      const m = modules[row[7]], string = strings[i];
      if (!m) return;
      const far = scene.gap(m, string), reach = scene.reach;
      if (far < reach) return;
      const [a, b] = scene.ends(string);
      const t = clamp(((m.x - a.x) * (b.x - a.x) + (m.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1), 0, 1);
      const k = 1 - reach * 0.92 / far, dx = (a.x + t * (b.x - a.x) - m.x) * k, dy = (a.y + t * (b.y - a.y) - m.y) * k;
      for (const o of chainOf(row[7])) { o.x += dx; o.y += dy; }
    });
  }
}

// To and from the text of a link.
export const encodeScene = data => btoa(JSON.stringify(data)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export function decodeScene(text) {
  if (!text || text.length > LIMIT) return null;
  try {
    const data = JSON.parse(atob(text.replaceAll('-', '+').replaceAll('_', '/')));
    return isScene(data) ? data : null;
  } catch { return null; }
}

export const sceneLink = (scene, page) => `${page}#${PARAM}=${encodeScene(snapshot(scene))}`;
export const sceneIn = hash => decodeScene(new URLSearchParams(hash.slice(1)).get(PARAM));
