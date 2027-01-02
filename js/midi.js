// What the stage sends to another instrument over MIDI. No DOM and no Web MIDI here: messages
// go to a "send" function, so it can be tested alone. Nothing in the scene is changed.
//
// Every string and theremin voice takes a channel of its own, so that each one bends by itself.
// Channel 1 carries the harp and the face; channel 10 is left out, many instruments keep it for drums.

export const VOICE_CHANNELS = [2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16];
export const BEND_RANGES = [2, 12, 48];   // semitones: the other instrument must use the same
export const CC = { expression: 11, mouthOpen: 20, mouthWide: 21, headTurn: 22, headTilt: 23, brows: 24, wrist: 74 };
const HARP_MS = 400;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const seven = v => clamp(Math.round(v * 127), 0, 127);

export class MidiOut {
  constructor(send, range = BEND_RANGES[0]) {
    this.send = send;
    this.range = range;
    this.voices = new Map();      // string or lead id -> what was last sent for it
    this.free = [...VOICE_CHANNELS];   // the channel freed longest ago goes first: its tail has faded
    this.face = new Map();        // controller -> last value
    this.queue = [];              // harp notes still to start or end
  }

  message(status, channel, a, b) { this.send([status | (channel - 1), a, b]); }
  cc(channel, number, value) { this.message(0xb0, channel, number, value); }

  // Tell every voice channel how far a full pitch bend goes (registered parameter 0).
  setRange(range = this.range) {
    this.silence();
    this.range = range;
    for (const ch of VOICE_CHANNELS) for (const [n, v] of [[101, 0], [100, 0], [6, range], [38, 0], [101, 127], [100, 127]]) this.cc(ch, n, v);
  }

  bend(ch, voice, semitones) {
    const value = clamp(Math.round(8192 + semitones / this.range * 8192), 0, 16383);
    if (value === voice.bend) return;
    voice.bend = value;
    this.message(0xe0, ch, value & 127, value >> 7);
  }

  end(id) {
    const v = this.voices.get(id);
    if (!v) return;
    this.voices.delete(id);
    this.message(0x80, v.channel, v.note, 0);
    this.free.push(v.channel);
  }

  // One voice as it sounds now. "hit" changes each time the rhythm strikes the string again.
  voice({ id, pitch, level, tone, hit, held }) {
    let v = this.voices.get(id);
    // Beyond the reach of the bend, or a new chord on a string nobody holds: play a new note.
    const moved = v && !held && !v.held && Math.abs(pitch - v.pitch) > 0.5;
    if (v && (v.hit !== hit || moved || Math.abs(pitch - v.note) > this.range + 0.01)) { this.end(id); v = null; }
    const fresh = !v;
    if (fresh) {
      const channel = this.free.shift();
      if (!channel) return;
      v = { channel, note: clamp(Math.round(pitch), 0, 127), hit, wrist: 127 };
      this.voices.set(id, v);
    }
    v.pitch = pitch; v.held = held;
    this.bend(v.channel, v, pitch - v.note);
    const loud = Math.max(1, seven(level));
    if (loud !== v.loud) { v.loud = loud; this.cc(v.channel, CC.expression, loud); }
    const wrist = seven(tone);
    if (wrist !== v.wrist) { v.wrist = wrist; this.cc(v.channel, CC.wrist, wrist); }
    if (fresh) this.message(0x90, v.channel, v.note, loud);
  }

  control(number, value) {
    if (this.face.get(number) === value) return;
    this.face.set(number, value);
    this.cc(1, number, value);
  }

  // mouth: { open, wide } or null; head: { echo, bend, shine } or null.
  sendFace(mouth, head) {
    const rest = (number, value, still) => { if (value !== null) this.control(number, value); else if (this.face.has(number)) this.control(number, still); };
    rest(CC.mouthOpen, mouth ? seven(mouth.open) : null, 0);
    rest(CC.mouthWide, mouth ? seven(mouth.wide) : null, 0);
    rest(CC.headTurn, head ? seven(head.echo) : null, 0);
    rest(CC.headTilt, head ? clamp(Math.round(64 + head.bend * 63), 0, 127) : null, 64);
    rest(CC.brows, head ? seven(head.shine) : null, 0);
  }

  // A beam of the harp: a short note, the same shape scene.plucked holds.
  pluck({ note, force, delay = 0 }, now) {
    const n = clamp(Math.round(note), 0, 127), at = now + delay * 1000;
    this.queue.push({ at, status: 0x90, note: n, value: Math.max(1, seven(force)) }, { at: at + HARP_MS, status: 0x80, note: n, value: 0 });
  }

  flush(now) {
    const due = this.queue.filter(e => e.at <= now).sort((a, b) => a.at - b.at);
    if (!due.length) return;
    this.queue = this.queue.filter(e => e.at > now);
    this.harp ||= new Map();      // note -> how many plucks of it are still ringing
    for (const { status, note, value } of due) {
      const ringing = this.harp.get(note) || 0;
      if (status === 0x90) {
        if (ringing) this.message(0x80, 1, note, 0);
        this.message(status, 1, note, value);
        this.harp.set(note, ringing + 1);
      } else if (ringing === 1) { this.message(status, 1, note, 0); this.harp.delete(note); }
      else if (ringing) this.harp.set(note, ringing - 1);
    }
  }

  // Called every frame. glow and strike come from the sound engine, so the rhythm is the same.
  update(scene, now, { glow = () => 1, strike = () => 0, mouth = null, head = null } = {}) {
    const tilt = 2 * (head?.bend || 0), seen = new Set();   // the head bends what is heard by up to two semitones
    for (const s of [...scene.strings, ...scene.leads]) {
      if (s.lead ? !s.by : scene.closing(s) || glow(s.id) < 1) continue;
      const held = s.lead || scene.heldParts(s).includes('mid') || scene.draft?.string === s;
      seen.add(s.id);
      this.voice({ id: s.id, pitch: (held ? s.note : s.target) + tilt, level: s.lead ? 0.8 : scene.level(s), tone: scene.tone(s), hit: strike(s.id), held });
    }
    for (const id of [...this.voices.keys()]) if (!seen.has(id)) this.end(id);
    this.sendFace(mouth, head);
    this.flush(now);
  }

  // No note may stay hanging: switching off, leaving the stage or hiding the page.
  silence() {
    for (const id of [...this.voices.keys()]) this.end(id);
    for (const note of this.harp?.keys() || []) this.message(0x80, 1, note, 0);
    this.harp?.clear();
    this.queue = [];
    this.sendFace(null, null);
    this.face.clear();
    for (const ch of [1, ...VOICE_CHANNELS]) {
      this.message(0xe0, ch, 0, 64);
      this.cc(ch, CC.expression, 127);
      this.cc(ch, 123, 0);          // all notes off
    }
  }
}
