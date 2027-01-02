import test from 'node:test';
import assert from 'node:assert/strict';
import { MidiOut, CC, VOICE_CHANNELS } from '../js/midi.js';
import { Scene } from '../js/scene.js';
import { TEMPLATES } from '../js/templates.js';

// A receiver that keeps what is sounding, as an instrument would.
function rig(range) {
  const sent = [], on = new Map();
  const out = new MidiOut(([status, a, b]) => {
    const kind = status & 0xf0, channel = (status & 15) + 1, key = `${channel}:${a}`;
    sent.push({ kind, channel, a, b });
    if (kind === 0x90) { assert.ok(!on.has(key), `started twice ${key}`); on.set(key, b); }
    if (kind === 0x80) on.delete(key);
  }, range);
  const bend = channel => { const m = sent.filter(e => e.kind === 0xe0 && e.channel === channel).at(-1); return (m.a | m.b << 7) - 8192; };
  return { out, sent, on, bend, notes: () => [...on.keys()].map(k => Number(k.split(':')[1])).sort((a, b) => a - b), count: () => sent.filter(e => e.kind === 0x90).length };
}
const stage = () => { const s = new Scene(); s.addString(600, s.yOf(69), 150); s.addString(700, s.yOf(72), 150); return s; };

test('each string holds its note on a channel of its own, once', () => {
  const r = rig(), s = stage();
  r.out.update(s, 0); r.out.update(s, 16);
  assert.deepEqual(r.notes(), [69, 72]);
  assert.equal(r.count(), 2);
  assert.deepEqual([...r.on.keys()].map(k => Number(k.split(':')[0])), VOICE_CHANNELS.slice(0, 2));
  s.strings.pop(); r.out.update(s, 32);
  assert.deepEqual(r.notes(), [69]);
});

test('a held string bends, and starts a new note beyond the reach of the bend', () => {
  const r = rig(2), s = stage(), [a] = s.strings;
  s.strings.pop();
  s.holds.set('h', { item: a, part: 'mid' });
  r.out.update(s, 0);
  const channel = VOICE_CHANNELS[0];
  a.note = 70; r.out.update(s, 16);
  assert.equal(r.count(), 1);
  assert.equal(r.bend(channel), 4096);
  a.note = 72.2; r.out.update(s, 32);
  assert.deepEqual(r.notes(), [72]);
  assert.equal(r.count(), 2);
});

test('a new chord on a string nobody holds is a new note, without a slide', () => {
  const r = rig(48), s = stage();
  r.out.update(s, 0);
  s.strings[0].notes[1] = 71; s.strings[1].notes[1] = 74; s.cell = 1;
  r.out.update(s, 16);
  assert.deepEqual(r.notes(), [71, 74]);
  assert.equal(r.count(), 4);
});

test('the rhythm lets a note go and strikes it again', () => {
  const r = rig(), s = stage();
  r.out.update(s, 0, { strike: () => 1 });
  r.out.update(s, 16, { glow: () => 0.4, strike: () => 1 });
  assert.equal(r.on.size, 0);
  r.out.update(s, 32, { strike: () => 2 });
  r.out.update(s, 48, { strike: () => 3 });    // no gap between two frames: still two strikes
  assert.equal(r.count(), 6);
  assert.equal(r.on.size, 2);
});

test('face and wrist are controllers, and go back to rest', () => {
  const r = rig(), s = stage();
  r.out.update(s, 0);
  assert.ok(!r.sent.some(e => e.kind === 0xb0 && e.a === CC.wrist), 'no wrist until it turns');
  s.strings[0].twist = 10;
  r.out.update(s, 16, { mouth: { open: 1, wide: 0.5 }, head: { echo: 0.5, bend: -1, shine: 0 } });
  const last = n => r.sent.filter(e => e.kind === 0xb0 && e.a === n).at(-1)?.b;
  assert.equal(last(CC.wrist), 0);
  assert.equal(last(CC.mouthOpen), 127);
  assert.equal(last(CC.headTilt), 1);
  r.out.update(s, 32);
  assert.equal(last(CC.mouthOpen), 0);
  assert.equal(last(CC.headTilt), 64);
});

test('theremin voices end when the hand opens; the harp plays short notes', () => {
  const r = rig(), s = new Scene();
  s.setMode('play');
  s.update([{ id: 'h', x: 600, y: s.yOf(69), down: true }], 100);
  r.out.update(s, 100);
  assert.equal(r.on.size, 1);
  s.update([{ id: 'h', x: 600, y: s.yOf(69), down: false }], 116);
  r.out.update(s, 116);
  assert.equal(r.on.size, 0);
  r.out.pluck({ note: 64, force: 1, delay: 0.02 }, 200);
  r.out.pluck({ note: 64, force: 1, delay: 0.1 }, 200);
  r.out.update(s, 210); assert.equal(r.on.size, 0);
  r.out.update(s, 230); assert.deepEqual(r.notes(), [64]);
  r.out.update(s, 310); assert.deepEqual(r.notes(), [64]);
  r.out.update(s, 630); assert.deepEqual(r.notes(), [64], 'the second pluck still rings');
  r.out.update(s, 710); assert.equal(r.on.size, 0);
});

test('switching off leaves no note hanging, whatever was playing', () => {
  const r = rig(), s = new Scene();
  s.load(TEMPLATES[0]);
  r.out.setRange(12);
  r.out.update(s, 0, { mouth: { open: 1, wide: 1 } });
  r.out.pluck({ note: 64, force: 1 }, 0); r.out.pluck({ note: 65, force: 1, delay: 1 }, 0);
  r.out.update(s, 1);
  assert.ok(r.on.size > 1);
  r.out.silence();
  assert.equal(r.on.size, 0);
  r.out.update(s, 5000, { glow: () => 0 });
  assert.equal(r.on.size, 0);
  assert.equal(r.out.free.length, VOICE_CHANNELS.length);
});
