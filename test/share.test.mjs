import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../js/scene.js';
import { TEMPLATES, surprise } from '../js/templates.js';
import { SCALES, MAGNETS } from '../js/scales.js';
import { snapshot, restore, encodeScene, decodeScene, sceneLink, sceneIn, isScene } from '../js/share.js';

const SIZES = [[1280, 760], [1920, 1000], [1100, 700], [700, 760], [390, 780], [412, 915], [844, 390]];
const stage = (w, h) => { const s = new Scene(); s.padBottom = Math.min(w, h) < 540 ? (w < h ? 124 : 84) : 112; s.resize(w, h); return s; };
const acting = s => s.strings.map(x => s.linksOf(x).map(m => m.id).sort().join());
const out = s => s.modules.filter(m => !m.docked).map(m => m.id).sort();

test('a link reopens the same scene on the same screen', () => {
  const a = stage(1280, 760);
  a.load(TEMPLATES[1]);
  a.tune({ scale: SCALES[5], root: 2, magnet: MAGNETS[2] });
  a.cell = 2; a.advance = false;
  a.strings[0].twist = 0.6; a.strings[0].spread = 0.8;
  for (let t = 16; t < 2000; t += 16) a.update([], t);     // let everything settle
  const b = stage(1280, 760);
  restore(b, sceneIn('#' + sceneLink(a, 'https://example.test/').split('#')[1]));
  for (const k of ['scale', 'root', 'magnet', 'octave', 'bpm', 'bars', 'mode', 'cell', 'advance']) assert.equal(b[k], a[k], k);
  a.strings.forEach((s, i) => {
    const r = b.strings[i];
    assert.deepEqual(r.notes, s.notes);
    for (const k of ['x', 'y', 'half']) assert(Math.abs(r[k] - s[k]) < 2, `${k} ${r[k]} ${s[k]}`);
    for (const k of ['morph', 'angle', 'twist', 'spread']) assert(Math.abs(r[k] - s[k]) < 0.01, k);
  });
  for (const m of a.modules) {
    const r = b.modules.find(o => o.id === m.id);
    assert.equal(r.docked, m.docked);
    if (!m.docked) assert(Math.hypot(r.x - m.x, r.y - m.y) < 2 && Math.abs(r.a - m.a) < 0.01 && Math.abs(r.b - m.b) < 0.01, m.id);
  }
});

test('the same modules act on the same strings on screens of other sizes', () => {
  let n = 0;
  const patches = [...TEMPLATES, ...Array.from({ length: 5 }, () => surprise(() => (n = (n + 0.137) % 1)))];
  for (const from of SIZES) for (const p of patches) {
    const a = stage(...from);
    a.load(p);
    const text = encodeScene(snapshot(a));
    for (const to of SIZES) {
      const b = stage(...to);
      restore(b, decodeScene(text));
      const where = `${p.id} ${from} to ${to}`;
      assert.deepEqual(out(b), out(a), where);
      const was = acting(a);
      acting(b).forEach((now, i) => { for (const id of was[i].split(',').filter(Boolean)) assert(now.split(',').includes(id), `${where}: string ${i} lost ${id}`); });
      for (const m of b.modules) if (!m.docked) assert(m.x >= b.tray && m.x <= b.w && m.y >= 0 && m.y <= b.h, `${where}: ${m.id} off stage`);
      for (const s of b.strings) assert(s.x >= 0 && s.x <= b.w && s.y >= b.top - 1 && s.y <= b.bottom + 1, where);
    }
  }
});

test('a broken link, or one of an unknown version, is ignored', () => {
  const a = stage(1280, 760);
  a.load(TEMPLATES[0]);
  const good = snapshot(a), bad = change => { const d = structuredClone(good); change(d); return d; };
  assert(isScene(good));
  assert(decodeScene(encodeScene(good)));
  for (const d of [bad(d => { d.v = 2; }), bad(d => { d.k[0] = 'nope'; }), bad(d => { d.k[6] = 'dance'; }), bad(d => { d.s[0][0] = [60]; }),
    bad(d => { d.s[0][7] = 20; }), bad(d => { d.m[0][0] = 'fuzz'; }), bad(d => { d.m[1] = d.m[0]; }), bad(d => { d.w.push([0, 99]); }),
    bad(d => { d.s = Array(9).fill(d.s[0]); }), bad(d => { delete d.m; }), null, 5, []]) assert.equal(decodeScene(encodeScene(d)), null);
  for (const text of ['', null, '!!!', 'aGVsbG8', encodeScene(good).slice(0, 40), 'A'.repeat(7000)]) assert.equal(decodeScene(text), null);
  for (const hash of ['', '#', '#scene=', '#other=1']) assert.equal(sceneIn(hash), null);
});

test('what was on stage before a shared scene can be brought back', () => {
  const a = stage(1280, 760);
  a.load(TEMPLATES[0]);
  const b = stage(1280, 760);
  b.load(TEMPLATES[1]);
  const was = b.strings.map(s => s.target);
  restore(b, snapshot(a));
  assert.deepEqual(b.saved.strings.map(s => s.notes[0]), was);
});

test('a window that changed size never makes the scene unreadable', () => {
  const a = stage(1920, 1000);
  a.load(TEMPLATES[1]);
  const s = a.strings[0], m = a.modules.find(m => !m.docked);
  s.x = a.w * 1.8; s.half = a.unit * 2; m.x = a.w * 3; m.y = a.h * 4;
  assert(isScene(snapshot(a)));
});

test('turning the screen while holding does not put back old positions', () => {
  const a = stage(1280, 760);
  a.load(TEMPLATES[0]);
  const s = a.strings.at(-1), p = { id: 'mouse', x: s.x, y: s.y, down: true };
  for (let t = 16; t < 200; t += 16) a.update([p], t);
  s.loops = { end: { start: 0, length: 4, points: [{ at: 0, v: [1, 300] }] } };
  a.padBottom = 124; a.resize(390, 780);
  a.update([{ ...p, down: false }], 220);
  assert(s.x <= a.w);
  assert(s.half <= a.maxHalf);
  assert(s.loops.end.points[0].v[1] <= a.maxHalf);
});

test('the sound of the scene travels with it, and scenes from before still open', () => {
  const a = stage(1280, 760), b = stage(1280, 760);
  a.load(TEMPLATES[0]);
  const plain = snapshot(a);
  assert.equal(plain.k.length, 9);                    // a plain scene is written as before
  for (const t of TEMPLATES.filter(t => t.sound)) {
    a.load(t);
    restore(b, decodeScene(encodeScene(snapshot(a))));
    assert.equal(b.sound, t.sound, t.id);
  }
  restore(b, plain);
  assert.equal(b.sound, 'synth');
  for (const sound of ['nope', 'toString', 5]) assert(!isScene({ ...plain, k: [...plain.k, sound] }));
});

test('an empty stage goes back to the plain sound, and undo brings the other one back', () => {
  const a = stage(1280, 760);
  a.load(TEMPLATES.find(t => t.sound === 'bell'));
  a.clear();
  assert.equal(a.sound, 'synth');
  a.undoClear();
  assert.equal(a.sound, 'bell');
});
