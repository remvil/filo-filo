import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../js/scene.js';
import { Tutorial, STEPS } from '../js/tutorial.js';
import { STRINGS } from '../js/i18n.js';

function stage() {
  const scene = new Scene(), tutorial = new Tutorial(scene);
  let now = 1000;
  const go = (down, x = 600, y = 360, frames = 1) => {
    for (let i = 0; i < frames; i++) { scene.update([{ id: 'h1', x, y, down }], now += 16); tutorial.update(scene); }
  };
  return { scene, tutorial, go };
}

test('pinch, move, let go: each step waits for its gesture', () => {
  const { tutorial, go } = stage();
  go(false);
  assert.equal(tutorial.step, 0);
  go(true, 600, 360, 10);              // not held long enough yet
  assert.equal(tutorial.step, 0);
  go(true, 600, 360, 30);
  assert.equal(tutorial.step, 1);
  go(true, 605, 365, 10);              // a still hand has not moved
  assert.equal(tutorial.step, 1);
  go(true, 600, 250, 10);
  assert.equal(tutorial.step, 2);
  assert.equal(tutorial.done, false);
  go(false, 600, 250);
  assert.equal(tutorial.done, true);
});

test('letting go too early asks to take the string again', () => {
  const { scene, tutorial, go } = stage();
  go(false); go(true, 600, 360, 40); go(false, 600, 360, 60);
  assert.equal(tutorial.step, 1);
  assert.equal(tutorial.key('camera'), 'tutorial.move.camera.again');
  const s = scene.strings[0];
  go(false, s.x, s.y); go(true, s.x, s.y);
  assert.equal(tutorial.key('camera'), 'tutorial.move.camera');
  go(true, s.x, s.y - 120, 10); go(false, s.x, s.y - 120);
  assert.equal(tutorial.done, true);
});

test('a string pulled out with the mouse counts as the first step', () => {
  const scene = new Scene(), tutorial = new Tutorial(scene);
  let now = 1000;
  for (let i = 0; i <= 30; i++) {
    scene.update([{ id: 'mouse', x: 500 + i * 10, y: 360, down: true }], now += 16);
    tutorial.update(scene);
  }
  assert.equal(scene.strings.length, 1);
  assert.equal(tutorial.step, 1);
});

test('every sentence the guide can show exists in both languages', () => {
  const tutorial = new Tutorial(new Scene()), keys = [];
  for (const input of ['camera', 'mouse', 'fingers']) {
    for (let step = 0; step <= STEPS.length; step++) {
      for (const holding of [true, false]) { Object.assign(tutorial, { step, holding }); keys.push(tutorial.key(input)); }
    }
  }
  for (const key of keys) assert.ok(STRINGS.it[key] && STRINGS.en[key], key);
});

test('pulling a string out with the mouse does not count as letting go', () => {
  const scene = new Scene(); scene.resize(1280, 760);
  const guide = new Tutorial(scene);
  let now = 0;
  const move = (x, down) => { for (let i = 0; i < 5; i++) { scene.update([{ id: 'mouse', x, y: 380, down }], now += 16); guide.update(scene); } };
  move(500, true); move(800, true);
  assert.ok(scene.draft?.string);
  assert.equal(guide.key('mouse'), 'tutorial.move.mouse');
});
