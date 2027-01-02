import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../js/scene.js';
import { TEMPLATES } from '../js/templates.js';
import { snapshot, restore } from '../js/share.js';
import { createSaves } from '../js/save.js';

const stage = (w = 1280, h = 760) => { const s = new Scene(); s.padBottom = 112; s.resize(w, h); return s; };
const loaded = (i, ...size) => { const s = stage(...size); s.load(TEMPLATES[i]); return s; };
const memory = () => {
  const m = new Map();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
};
const setup = () => { const storage = memory(); return { storage, saves: createSaves(() => storage) }; };
const notes = s => s.strings.map(x => x.notes);

test('the scene is there again at the next visit, also on another screen', () => {
  const { saves } = setup(), a = loaded(1);
  saves.save(a);
  for (const size of [[1280, 760], [390, 780]]) {
    const b = stage(...size);
    assert.ok(saves.resume(b));
    assert.deepEqual(notes(b), notes(a));
    assert.equal(b.bpm, a.bpm);
  }
});

test('an empty stage leaves nothing to resume', () => {
  const { saves } = setup(), a = loaded(1);
  saves.save(a);
  a.clear();
  saves.save(a);
  assert.equal(saves.has, false);
  assert.equal(saves.resume(stage()), false);
});

test('a broken save does not stop the start', () => {
  for (const text of ['{', 'null', '{"d":1}', '{"d":{"v":1}}', '[]']) {
    const { storage, saves } = setup(), s = stage();
    storage.setItem('filo-scene', text);
    storage.setItem('filo-scene-kept', text);
    assert.equal(saves.resume(s), false, text);
    assert.equal(saves.kept, false, text);
    assert.equal(saves.swap(s), false, text);
  }
  const closed = createSaves(() => { throw new Error('no storage'); });
  closed.save(loaded(0));
  assert.equal(closed.resume(stage()), false);
});

test('a scene from a link puts the player\'s own aside, and it comes back', () => {
  const { saves } = setup(), mine = loaded(0), theirs = loaded(1);
  saves.save(mine);
  assert.ok(saves.keep());
  const s = stage();
  restore(s, snapshot(theirs));
  saves.received(s);
  assert.ok(saves.kept);
  assert.ok(saves.swap(s));
  assert.deepEqual(notes(s), notes(mine));
  assert.equal(saves.kept, false);        // the untouched link scene still has its link
});

test('a second link does not push out the player\'s own with an untouched scene', () => {
  const { saves } = setup(), mine = loaded(0);
  saves.save(mine);
  saves.keep();
  const s = stage();
  restore(s, snapshot(loaded(1)));
  saves.received(s);
  const phone = stage(390, 780);          // reopened on a smaller screen, the round moving on
  saves.resume(phone);
  phone.cell = (phone.cell + 1) % 4;
  saves.save(phone);
  assert.equal(saves.keep(), false);
  saves.swap(phone);
  assert.deepEqual(notes(phone), notes(mine));
});

test('a link scene the player changed is theirs: swapping keeps both', () => {
  const { saves } = setup(), s = stage();
  saves.save(loaded(0));
  saves.keep();
  restore(s, snapshot(loaded(1)));
  saves.received(s);
  s.bpm += 4;
  saves.save(s);
  const changed = notes(s), bpm = s.bpm;
  saves.swap(s);
  saves.swap(s);
  assert.deepEqual(notes(s), changed);
  assert.equal(s.bpm, bpm);
});

test('starting empty sets the scene aside', () => {
  const { saves } = setup();
  saves.save(loaded(0));
  saves.setAside();
  assert.equal(saves.has, false);
  assert.ok(saves.kept);
});

test('with a full storage the player\'s scene is never thrown away', () => {
  const storage = memory(), saves = createSaves(() => storage), mine = loaded(0), theirs = loaded(1);
  saves.save(theirs);
  saves.keep();                                   // something already aside
  saves.save(mine);
  const set = storage.setItem;
  storage.setItem = (k, v) => { if (k === 'filo-scene-kept') throw new Error('full'); set(k, v); };
  assert.equal(saves.keep(), false);
  saves.setAside();
  assert.ok(saves.has);
  assert.equal(saves.swap(mine), false);
  const s = stage();
  saves.resume(s);
  assert.deepEqual(notes(s), notes(mine));
});

test('a link scene stays a link scene when the window changes size', () => {
  const { saves } = setup(), s = stage();
  restore(s, snapshot(loaded(1)));
  saves.received(s);
  assert.ok(saves.untouched(s));
  s.resize(700, 760);
  saves.received(s);
  saves.save(s);
  assert.equal(saves.keep(), false);
  s.strings[0].notes = [60, 60, 60, 60];
  assert.equal(saves.untouched(s), false);
});
