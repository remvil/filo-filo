// Gesture logic, with no DOM, camera or audio, so it can be tested alone.
// Pointers are hands or the mouse: { id, x, y, down }, in pixels.
//
// Height is pitch, the same for everything on stage. While a string is held its pitch
// follows the hand; when it is let go it settles on the closest note of the scale.
import { noteToHz } from './waves.js';
import { SCALES, MAGNETS, attract, nearest, inScale } from './scales.js';
import { CHAIN_SPOTS, TALL_SPOTS } from './templates.js';
import { MODULES, ARC, ARC_START, BODY, ARM_MIN, ARM_MAX } from './modules.js';

export const A4 = 69;
export const TURN = Math.PI / 3; // rotation from one waveform to the next
export const MAX_STRINGS = 8;
export const HOLD_MS = 420;      // pinch and keep still this long: a string is born
export const TRAY = 128;         // width of the module tray, on the left (narrower on phones)
const SMALL = 540;               // a screen with a side shorter than this is a phone
// What a repeated gesture replays, by the part that was moved.
const LOOPED = { arm: ['a', 'b'], wrist: ['twist', 'spread'], end: ['morph', 'half'] };
const FREE_TURN = 0.22;          // radians the wrist may turn before the filter moves
const FULL_TURN = 1.25;          // from fully open to fully closed
export const CELLS = 4;          // chords in the round
const RANGE = 24;                // semitones from the bottom line to the top line
const STILL = 34;                // pixels a "still" hand may wander
const OPENING_MS = 90;           // fingers opening drag the point: ignore this last bit

const byFinger = id => /^(mouse|touch)/.test(id);   // precise, unlike a hand on camera
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleOf = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function distToSegment(p, a, b) {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
  const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2, 0, 1);
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

// "target" is the exact note in the current cell of the round.
class StringItem {
  constructor(scene, props, note) {
    Object.defineProperty(this, 'scene', { value: scene });   // hidden from copies
    this.notes = Array(CELLS).fill(note);
    Object.assign(this, props);
  }
  get target() { return this.notes[this.scene.cell]; }
  set target(n) { this.notes[this.scene.cell] = n; }
}

export class Scene {
  constructor() {
    this.strings = [];
    this.maxLeads = 2;           // four with two players
    this.leads = [];             // theremin voices, alive while a hand pinches
    this.modules = MODULES.map((m, i) => ({ ...m, slot: i, docked: true, x: 0, y: 0 }));
    this.mode = 'build';         // or 'play' (theremin) or 'harp'
    this.sound = 'synth';        // one of SOUNDS (sounds.js), for everything on stage
    this.made = { 'harp-notes': 0, strings: 0, grabs: 0 };   // running totals, for the statistics
    this.plucked = [];           // harp strings just touched, for the sound engine to collect
    this.fingers = new Map();    // pointer id -> where its fingertip was
    this.beamHits = new Map();   // note -> time it was last plucked
    this.recording = false;      // gestures repeat in time when let go
    this.beat = 0;               // where the clock is, set by the page before each update
    this.draft = null;           // a string being pulled out between two points
    this.pending = new Map();    // pinches on empty space, waiting to become a string
    this.holds = new Map();      // pointer id -> { item, part, dx, dy, log }
    this.wasDown = new Map();
    this.scale = SCALES[0];
    this.root = 9;               // pitch class: 0 = C ... 9 = A
    this.magnet = MAGNETS[1];
    this.octave = 0;
    this.nextId = 1;
    this.bpm = 100;
    this.bars = 1;               // bars before the round moves on
    this.cell = 0;
    this.running = true;         // the clock: rhythm, waves and round
    this.advance = true;         // the round moves by itself
    this.padBottom = 0;          // height taken by the buttons, set by the page
    this.now = 0;
    this.resize(1280, 720);
  }

  // ---- pitch and space

  resize(w, h) {
    const kx = this.w ? w / this.w : 1, ky = this.h ? h / this.h : 1;
    this.w = w; this.h = h;
    this.unit = Math.min(w, h * 1.4);
    this.small = Math.min(w, h) < SMALL;
    this.size = this.small ? 0.72 : 1;  // modules and strings are drawn smaller on phones
    // The edges stay free for the buttons.
    const top = this.small ? 72 : Math.max(h * 0.15, 104), bottom = h - Math.max(this.small ? 60 : h * 0.15, this.padBottom);
    this.middle = (top + bottom) / 2;
    this.step = (bottom - top) / RANGE;   // vertical pixels per semitone
    this.top = top; this.bottom = bottom;
    this.columns = this.small && (bottom - top) / this.modules.length < 40 ? 2 : 1;
    this.tray = this.small ? this.columns * 46 + 8 : TRAY;
    this.minHalf = this.unit * 0.05;    // shorter than this: let go and it vanishes
    this.maxHalf = this.unit * 0.36;
    this.newHalf = Math.max(this.unit * 0.13, this.minHalf * 2);
    for (const s of this.strings) {
      s.x *= kx; s.y = this.yOf(s.target);
      s.half = clamp(s.half * kx, this.minHalf * 1.2, this.maxHalf);
      for (const p of s.loops?.end?.points || []) p.v = [p.v[0], clamp(p.v[1] * kx, 1, this.maxHalf)];
    }
    // What a hand has done so far was measured on the old screen: it must not be put back on the new one.
    for (const h of this.holds.values()) { h.log = []; delete h.rec; }
    for (const m of this.modules) {
      if (m.docked) { m.x = this.slotX(m); m.y = this.slotY(m); } else { m.x *= kx; m.y *= ky; }
    }
  }

  get centre() { return A4 + 12 * this.octave; }
  get low() { return this.centre - RANGE / 2; }
  get high() { return this.centre + RANGE / 2; }
  get rows() { return Math.ceil(this.modules.length / this.columns); }
  get slotGap() {
    return this.small ? Math.min(54, (this.bottom - this.top) / this.rows) : Math.min(84, (this.h - 200) / this.modules.length);
  }
  slotX(m) { return this.columns === 1 ? this.tray / 2 : 27 + 46 * Math.floor(m.slot / this.rows); }
  slotY(m) {
    const middle = this.small ? (this.top + this.bottom) / 2 : this.h * 0.5;
    return middle + (m.slot % this.rows - (this.rows - 1) / 2) * this.slotGap;
  }
  yOf(note) { return this.middle - (note - this.centre) * this.step; }
  rawAt(y) { return clamp(this.centre + (this.middle - y) / this.step, this.low, this.high); }
  slide(raw) { return attract(raw, this.scale, this.root, this.magnet.mix); }
  exact(raw) { return nearest(raw, this.scale, this.root); }
  // The wrist filter. "twist" is where the wrist left it, in radians: 0 is open, and turning
  // either way closes it, so there is always a way back.
  tone(s) { return 1 - Math.min(1, Math.abs(s.twist) / FULL_TURN); }
  hz(s) { return noteToHz(s.note); }
  level(s) { return clamp(0.25 + 0.75 * (s.half / this.maxHalf), 0, 1); }
  closing(s) { return s.half < this.minHalf; }

  ends(s) {
    const dx = Math.cos(s.angle) * s.half, dy = Math.sin(s.angle) * s.half;
    return [{ x: s.x - dx, y: s.y - dy }, { x: s.x + dx, y: s.y + dy }];
  }
  armAngle(m) { return ARC_START + m.a * ARC; }
  armLength(m) { return (ARM_MIN + m.b * (ARM_MAX - ARM_MIN)) * this.size; }
  armTip(m) {
    const a = this.armAngle(m), l = this.armLength(m);
    return { x: m.x + Math.cos(a) * l, y: m.y + Math.sin(a) * l };
  }

  // ---- which modules act on which strings

  get reach() { return Math.max(262, this.unit * 0.3); }          // module to string
  get chainReach() { return Math.max(130, this.unit * 0.2); }      // module to module

  gap(m, s) {
    // A string that the round moves up and down is measured from its average height,
    // so the links do not come and go with the chords.
    const still = s.lead || this.heldParts(s).includes('mid');
    const y = still ? s.y : this.yOf(s.notes.reduce((t, n) => t + n, 0) / s.notes.length);
    const [a, b] = this.ends({ ...s, x: s.x, y });
    return distToSegment(m, a, b);
  }

  // The closest module takes the string; modules near that one join in, one after the other.
  routeOf(s) {
    const out = this.modules.filter(m => !m.docked && !m.solo);
    let first = null, best = this.reach;
    for (const m of out) { const d = this.gap(m, s); if (d < best) { best = d; first = m; } }
    if (!first) return { first: null, modules: [], wires: [] };
    const modules = [first], wires = [];
    for (let i = 0; i < modules.length; i++) {
      const near = out.filter(m => !modules.includes(m) && dist(m, modules[i]) < this.chainReach);
      for (const m of near.sort((p, q) => dist(p, modules[i]) - dist(q, modules[i]))) { modules.push(m); wires.push([modules[i], m]); }
    }
    return { first, modules: s.lead ? modules.filter(m => m.id !== 'pulse' && m.id !== 'envelope') : modules, wires };
  }
  linksOf(s) { return this.routeOf(s).modules; }

  // ---- grabbing

  heldParts(item) { return [...this.holds.values()].filter(h => h.item === item).map(h => h.part); }
  radius(p) { return byFinger(p.id) ? 30 : Math.max(40, this.unit * 0.055); }

  // What a pinch at this point would grab: part 0/1 = ends, 'arm', or 'mid' = centre.
  pick(p, radius = this.radius(p)) {
    if (this.mode !== 'build') return null;
    let best = null;
    const test = (item, part, q, extra = 0) => {
      const d = dist(p, q) - extra;
      if (d < radius && (!best || d < best.d)) best = { item, part, d };
    };
    for (const s of this.strings) {
      const [a, b] = this.ends(s);
      test(s, 0, a); test(s, 1, b); test(s, 'mid', s);
    }
    for (const m of this.modules) {
      test(m, 'mid', m, 12);
      if (!m.docked) test(m, 'arm', this.armTip(m));
    }
    return best;
  }

  busy(id) { return this.holds.has(id) || !!this.draft?.ids.includes(id) || this.leads.some(l => l.by === id); }

  update(pointers, now = performance.now()) {
    const dt = clamp((now - this.now) / 1000, 0, 0.05);
    this.now = now;
    const live = new Map(pointers.map(p => [p.id, p]));

    for (const [id, hold] of this.holds) {
      if (!live.get(id)?.down) { this.holds.delete(id); this.letGo(hold, id); }
    }
    for (const id of this.pending.keys()) if (!live.get(id)?.down) this.pending.delete(id);
    if (this.draft) this.updateDraft(live);

    for (const p of pointers) {
      if (p.down && !this.wasDown.get(p.id) && !this.busy(p.id)) this.press(p);
    }
    if (this.mode === 'build') {
      if (!this.draft) this.tryDraft(pointers);
      this.updatePending(live);
    }
    for (const [id, hold] of this.holds) this.drag(hold, live.get(id));
    if (this.running) this.playLoops();
    if (this.mode === 'harp') this.updateHarp(pointers, dt);
    this.updateLeads(live);
    this.ease(dt);
    this.wasDown = new Map(pointers.map(p => [p.id, p.down]));
  }

  press(p) {
    if (this.mode === 'harp') return;
    if (this.mode === 'play') return this.startLead(p);
    const hit = this.pick(p);
    if (hit) {
      const { item, part } = hit;
      const q = part === 'mid' ? item : part === 'arm' ? this.armTip(item) : this.ends(item)[part];
      this.hold(p, item, part, q.x - p.x, q.y - p.y);
    } else if (p.x > this.tray && this.strings.length < MAX_STRINGS) {
      this.pending.set(p.id, { x: p.x, y: p.y, t: this.now });
    }
  }

  hold(p, item, part, dx = 0, dy = 0) {
    this.made.grabs++;
    if (item.loops) delete item.loops[this.loopKey(item, part)];   // taking it back by hand stops the repeat
    this.holds.set(p.id, { item, part, dx, dy, log: [], turn: p.turn || 0, twist: item.twist || 0 });
  }

  addString(x, y, half, angle = 0) {
    const raw = this.rawAt(y);
    const s = new StringItem(this, { id: this.nextId++, x, y, half, angle, baseAngle: angle, morph: 0, twist: 0, spread: 0.5, note: this.slide(raw) }, this.exact(raw));
    this.strings.push(s);
    return s;
  }

  // ---- three ways to make a string

  // 1. Pinch empty space and keep still: it grows out of the fingers, already in hand.
  updatePending(live) {
    for (const [id, w] of this.pending) {
      const p = live.get(id);
      if (dist(p, w) > STILL) {
        this.pending.delete(id);
        // 2. With the mouse, dragging away pulls the string out.
        if (byFinger(id) && !this.draft) this.draft = { ids: [id], a: { x: w.x, y: w.y }, b: { x: p.x, y: p.y }, string: null };
      } else if (this.now - w.t > HOLD_MS && this.strings.length < MAX_STRINGS) {
        this.pending.delete(id);
        this.made.strings++;
        this.hold(p, this.addString(p.x, p.y, this.newHalf), 'mid');
      }
    }
  }

  // 3. Two hands pinch close to each other and move apart.
  tryDraft(pointers) {
    if (this.strings.length >= MAX_STRINGS) return;
    const free = pointers.filter(p => p.down && !byFinger(p.id) && p.x > this.tray && !this.holds.has(p.id));
    if (free.length < 2) return;
    // The two closest hands: with two players, one each will do, and the string is stretched between them.
    const pairs = free.flatMap((p, i) => free.slice(i + 1).map(q => (p.x <= q.x ? [p, q] : [q, p])));
    const [a, b] = pairs.reduce((best, pair) => (dist(...pair) < dist(...best) ? pair : best));
    if (dist(a, b) > this.unit * 0.24) return;
    this.pending.delete(a.id); this.pending.delete(b.id);
    this.draft = { ids: [a.id, b.id], a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, string: null };
  }

  updateDraft(live) {
    const d = this.draft, hands = d.ids.map(id => live.get(id));
    if (hands.some(h => !h?.down)) {
      this.draft = null;
      return;                                     // the string eases to its note by itself
    }
    if (hands.length === 2) d.a = { x: hands[0].x, y: hands[0].y };
    const last = hands[hands.length - 1];
    d.b = { x: last.x, y: last.y };
    const half = dist(d.a, d.b) / 2, x = (d.a.x + d.b.x) / 2, y = (d.a.y + d.b.y) / 2;
    if (!d.string && half > this.unit * 0.11) { d.string = this.addString(x, y, half); this.made.strings++; }
    if (!d.string) return;
    const s = d.string;
    s.x = x; s.half = Math.min(half, this.maxHalf);
    s.angle = s.baseAngle = angleOf(d.a, d.b);
    this.bend(s, y);
  }

  // ---- moving things

  bend(s, y) {
    const raw = this.rawAt(y);
    s.y = clamp(y, this.yOf(this.high), this.yOf(this.low));
    s.note = this.slide(raw);
    s.target = this.exact(raw);
    return raw;
  }

  // Turn the wrist of the hand that holds a note: wah. The other fingers set the resonance.
  wring(s, grip, p) {
    if (p.turn === undefined) return;
    const d = p.turn - grip.turn, moved = Math.sign(d) * Math.max(0, Math.abs(d) - FREE_TURN);
    s.twist = clamp(grip.twist + moved, -FULL_TURN, FULL_TURN);
    if (p.spread !== undefined) s.spread = p.spread;
  }

  drag(hold, p) {
    const { item, part } = hold, x = p.x + hold.dx, y = p.y + hold.dy;
    const isModule = 'slot' in item;
    let raw = 0;
    if (part === 'mid') {
      item.x = clamp(x, 0, this.w);
      if (isModule) { item.y = clamp(y, 0, this.h); item.docked = false; }
      else { raw = this.bend(item, y); this.wring(item, hold, p); }
    } else if (part === 'arm') {
      const l = dist(item, { x, y });
      item.b = clamp((l / this.size - ARM_MIN) / (ARM_MAX - ARM_MIN), 0, 1);
      if (l > 20) item.a = clamp(item.a + wrap(angleOf(item, { x, y }) - this.armAngle(item)) / ARC, 0, 1);
    } else {
      const q = { x, y };
      item.half = clamp(dist(item, q), 1, this.maxHalf);
      if (!this.closing(item)) {                  // too near the centre there is no angle to read
        const aim = angleOf(item, q) + (part === 0 ? Math.PI : 0);
        item.morph = clamp(item.morph + wrap(aim - item.angle) / TURN, 0, 3);
        item.angle = item.baseAngle + item.morph * TURN;
      }
    }
    hold.log.push({ t: this.now, raw, x: item.x, half: item.half, angle: item.angle, morph: item.morph, twist: item.twist, spread: item.spread, a: item.a, b: item.b });
    if (hold.log.length > 90) hold.log.shift();
    const key = this.loopKey(item, part);
    if (this.recording && this.running && key) {
      (hold.rec ||= []).push({ beat: this.beat, t: this.now, v: LOOPED[key].map(f => item[f]) });
    }
  }

  // The note that was meant: the middle of a vibrato, or the last place reached by a slide.
  meant(log, id) {
    const last = byFinger(id) ? this.now : this.now - OPENING_MS;
    const useful = log.filter(e => e.t <= last);
    const end = useful.at(-1) || log[0];
    const recent = useful.filter(e => e.t > last - 320).map(e => e.raw);
    const lo = Math.min(...recent), hi = Math.max(...recent);
    // A vibrato turns back on itself; a slide only travels.
    let path = 0;
    for (let i = 1; i < recent.length; i++) path += Math.abs(recent[i] - recent[i - 1]);
    const net = Math.abs(recent.at(-1) - recent[0]);
    const vibrato = recent.length > 4 && hi - lo < 2.5 && path > net * 1.7;
    return { end, raw: vibrato ? (lo + hi) / 2 : end.raw };
  }

  letGo(hold, id) {
    const { item, part, log } = hold;
    if (hold.rec) this.keepLoop(item, this.loopKey(item, part), hold.rec.filter(e => byFinger(id) || e.t <= this.now - OPENING_MS));
    if (log.length) {
      const { end, raw } = this.meant(log, id);
      if (part === 'mid') { item.x = end.x; if (!('slot' in item)) { item.target = this.exact(raw); item.twist = end.twist; item.spread = end.spread; } }
      else if (part === 'arm') { item.a = end.a; item.b = end.b; }
      else { item.half = end.half; item.angle = end.angle; item.morph = end.morph; }
    }
    if ('slot' in item) {
      if (item.x < this.tray) { item.docked = true; item.loops = null; }
    } else if ((this.closing(item) || item.x < this.tray * 0.8) && !this.heldParts(item).length) this.remove(item);
  }

  // ---- gestures that repeat

  loopKey(item, part) { return part === 'arm' ? 'arm' : 'slot' in item ? null : part === 'mid' ? 'wrist' : 'end'; }

  // Keep a movement and round its length to 1, 2, 4, 8 or 16 beats.
  keepLoop(item, key, rec) {
    if (rec.length < 6) return;
    const start = rec[0].beat, long = rec.at(-1).beat - start;
    const moved = LOOPED[key].some((_, i) => Math.max(...rec.map(e => e.v[i])) - Math.min(...rec.map(e => e.v[i])) > 0.06);
    if (long < 0.6 || !moved) return;
    const length = [1, 2, 4, 8, 16].find(n => long <= n * 1.15) || 16;
    const points = rec.map(e => ({ at: e.beat - start, v: e.v })).filter(p => p.at <= length);
    (item.loops ||= {})[key] = { start, length, points };
  }

  playLoops() {
    for (const item of [...this.strings, ...this.modules]) {
      for (const key in item.loops || {}) {
        const { start, length, points } = item.loops[key];
        const at = (((this.beat - start) % length) + length) % length, last = points.at(-1);
        // Before starting over, slide back to the first value: no jump at the seam.
        const seam = Math.min(last.at, length * 0.88);
        let v;
        if (at >= seam) {
          const k = (at - seam) / (length - seam), from = points.findLast(p => p.at <= seam) || points[0];
          v = from.v.map((x, i) => x + (points[0].v[i] - x) * k);
        } else {
          let i = points.findIndex(p => p.at > at);
          if (i < 1) i = 1;
          const a = points[i - 1], b = points[i], k = clamp((at - a.at) / (b.at - a.at || 1), 0, 1);
          v = a.v.map((x, j) => x + (b.v[j] - x) * k);
        }
        LOOPED[key].forEach((f, i) => { item[f] = v[i]; });
        if (key === 'end') item.angle = item.baseAngle + item.morph * TURN;
      }
    }
  }

  // 0..1 along the repeat, or null: used to draw it.
  loopPhase(item) {
    const loop = Object.values(item.loops || {})[0];
    return loop ? ((((this.beat - loop.start) % loop.length) + loop.length) % loop.length) / loop.length : null;
  }

  // ---- harp: one upright beam per note of the scale, plucked by passing a fingertip through

  beams() {
    const notes = [];
    for (let n = this.low; n <= this.high; n++) if (inScale(n, this.scale, this.root)) notes.push(n);
    const from = this.w * 0.08, to = this.w * 0.92;
    return notes.map((note, i) => ({ note, x: from + (to - from) * (notes.length > 1 ? i / (notes.length - 1) : 0.5) }));
  }
  get beamTop() { return this.yOf(this.high) - 8; }
  get beamBottom() { return this.yOf(this.low) + 8; }

  touchBeam({ note }, tip, force, delay) {
    if (this.now - (this.beamHits.get(note) ?? -1e9) < 90) return;
    this.beamHits.set(note, this.now);
    const height = 1 - (tip.y - this.beamTop) / (this.beamBottom - this.beamTop);
    this.made['harp-notes']++;
    this.plucked.push({ note, force, bright: clamp(height, 0, 1), delay });
  }

  updateHarp(pointers, dt) {
    const beams = this.beams(), next = new Map();
    for (const p of pointers) {
      const tip = p.tip;
      if (!tip) continue;
      const was = this.fingers.get(p.id);
      // The followed point lags by a few pixels, so a finger resting on a beam does not trill.
      let x = was ? was.x : tip.x;
      if (tip.x > x + 7) x = tip.x - 7; else if (tip.x < x - 7) x = tip.x + 7;
      next.set(p.id, { x });
      // A finger on the glass also plucks where it lands.
      if (!was && p.tap && tip.y >= this.beamTop && tip.y <= this.beamBottom) {
        const b = beams.reduce((a, c) => (Math.abs(c.x - tip.x) < Math.abs(a.x - tip.x) ? c : a));
        if (Math.abs(b.x - tip.x) < 26) this.touchBeam(b, tip, 0.7, 0);
      }
      if (!was || x === was.x || tip.y < this.beamTop || tip.y > this.beamBottom) continue;
      const speed = Math.abs(x - was.x) / Math.max(dt, 0.008) / this.w;
      const crossed = beams.filter(b => (was.x < b.x && x >= b.x) || (was.x > b.x && x <= b.x));
      if (x < was.x) crossed.reverse();
      crossed.slice(0, 8).forEach((b, i) => {
        this.touchBeam(b, tip, clamp(0.35 + speed * 0.5, 0.35, 1), i * 0.018);
      });
    }
    this.fingers = next;
  }

  // Whatever is not in a hand glides to its exact place.
  ease(dt) {
    const k = 1 - Math.exp(-dt / 0.055), slow = 1 - Math.exp(-dt / 0.09);
    const go = (from, to, eps, by = k) => (Math.abs(to - from) < eps ? to : from + (to - from) * by);
    for (const s of this.strings) {
      if (this.draft?.string === s || this.heldParts(s).includes('mid')) continue;
      s.note = go(s.note, s.target, 0.004, slow);
      s.y = go(s.y, this.yOf(s.target), 0.3);
    }
    for (const m of this.modules) {
      if (!m.docked) continue;
      m.x = go(m.x, this.slotX(m), 0.3); m.y = go(m.y, this.slotY(m), 0.3);
    }
  }

  // ---- theremin: height is pitch, left to right is timbre

  startLead(p) {
    if (this.leads.filter(l => l.by).length >= this.maxLeads) return;
    const lead = { id: this.nextId++, lead: true, by: p.id, half: this.newHalf * 0.7, twist: 0, spread: 0.5, grip: { turn: p.turn || 0, twist: 0 }, angle: 0, baseAngle: 0, trail: [], log: [] };
    this.leads.push(lead);
    this.moveLead(lead, p);
  }

  moveLead(l, p) {
    l.x = p.x;
    l.morph = clamp((p.x / this.w - 0.12) / 0.76, 0, 1) * 3;
    const raw = this.bend(l, p.y);
    this.wring(l, l.grip, p);
    l.log.push({ t: this.now, raw, x: l.x });
    if (l.log.length > 90) l.log.shift();
  }

  updateLeads(live) {
    for (const l of this.leads) {
      const p = l.by && live.get(l.by);
      if (p?.down) this.moveLead(l, p);
      else {
        if (l.by) { l.target = this.exact(this.meant(l.log, l.by).raw); l.by = null; l.gone = this.now; }
        l.note += (l.target - l.note) * 0.3;
        l.y += (this.yOf(l.target) - l.y) * 0.3;
      }
      l.trail.push({ x: l.x, y: l.y, t: this.now });
      while (l.trail.length && this.now - l.trail[0].t > 900) l.trail.shift();
    }
    this.leads = this.leads.filter(l => l.by || this.now - l.gone < 700);
  }

  // ---- settings

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.holds.clear(); this.pending.clear(); this.draft = null; this.fingers.clear();
    for (const l of this.leads) if (l.by) { l.by = null; l.gone = this.now; }
    for (const m of this.modules) if (m.x < this.tray) m.docked = true;
  }

  // Change scale, root or magnet; strings move to the closest note that fits.
  tune(settings) {
    Object.assign(this, settings);
    for (const s of this.strings) s.notes = s.notes.map(n => this.exact(n));
  }

  setOctave(octave) {
    const next = clamp(octave, -2, 2), d = 12 * (next - this.octave);
    this.octave = next;
    for (const s of this.strings) { s.note += d; s.notes = s.notes.map(n => n + d); }
    for (const l of this.leads) { l.note += d; l.target += d; }
  }

  remove(s) {
    this.strings = this.strings.filter(o => o !== s);
    for (const [id, h] of this.holds) if (h.item === s) this.holds.delete(id);
  }

  // Empty the stage, keeping a copy so that a wrong pinch can be undone.
  clear() {
    if (this.strings.length) {
      this.saved = { tuning: { scale: this.scale, root: this.root, octave: this.octave, bpm: this.bpm, bars: this.bars, mode: this.mode, sound: this.sound },
        strings: this.strings.map(s => ({ ...s, notes: [...s.notes] })), modules: this.modules.map(({ x, y, a, b, docked, loops }) => ({ x, y, a, b, docked, loops })) };
    }
    this.strings = []; this.leads = [];
    this.sound = 'synth';
    this.holds.clear(); this.pending.clear(); this.draft = null;
    for (const m of this.modules) { m.docked = true; m.loops = null; }
  }

  undoClear() {
    if (!this.saved) return;
    Object.assign(this, this.saved.tuning);
    this.strings = this.saved.strings.map(s => new StringItem(this, s));
    this.saved.modules.forEach((m, i) => Object.assign(this.modules[i], m));
    this.saved = null;
    this.resize(this.w, this.h);
    this.tune({});
  }

  // Load a ready-made patch. What was on stage can be brought back with undoClear.
  load(t) {
    this.clear();
    this.setMode(t.mode || 'build');
    Object.assign(this, { scale: SCALES.find(s => s.id === t.scale), root: t.root, octave: t.octave, sound: t.sound || 'synth', bpm: t.bpm, bars: t.bars, cell: 0, advance: true, running: true });
    const tall = this.h > this.w * 1.3;       // a phone held upright
    t.voices.forEach(([notes, morph, half], i) => {
      const x = this.w * (t.voices.length > 1 ? (tall ? 0.33 : 0.35) + 0.29 * i / (t.voices.length - 1) : 0.45);
      const s = this.addString(x, this.h / 2, this.unit * half);
      s.notes = [...notes];
      s.morph = morph; s.baseAngle = -morph * TURN; s.angle = 0;   // level, whatever the waveform
      s.note = s.target; s.y = this.yOf(s.target);
    });
    t.chain.forEach(([id, a, b], i) => {
      const [x, y] = (tall ? TALL_SPOTS : CHAIN_SPOTS)[i];
      Object.assign(this.modules.find(m => m.id === id), { a, b, x: x * this.w, y: this.h * (0.5 + (y - 0.5) * (tall ? 1 : Math.min(1, 0.65 * this.w / this.h))), docked: false });
    });
    if (t.drums) {
      const [a, b] = t.drums;
      Object.assign(this.modules.find(m => m.id === 'drums'), { a, b, x: Math.max(this.w * 0.2, this.tray + 62 * this.size), y: this.h * 0.27, docked: false });
    }
  }

  // ---- the round: four sets of notes for the same strings

  setCell(cell) {
    this.cell = cell;
    // Strings struck in rhythm change at once; held ones slide to the new note.
    for (const s of this.strings) {
      if (!this.heldParts(s).includes('mid') && this.linksOf(s).some(m => m.id === 'pulse' || m.id === 'envelope')) s.note = s.target;
    }
  }
}
