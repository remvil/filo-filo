import test from 'node:test';
import assert from 'node:assert/strict';
import { Looper, barSeconds, MAX_SECONDS } from '../js/looper.js';

// A stage with a clock we move by hand: 120 BPM, one bar every two seconds.
function rig(line = null) {
  const log = [], engine = {
    t: 0, line,
    now() { return this.t; },
    barLine() { return this.line; },
    cut(start, seconds) { log.push(['cut', start, seconds]); return Promise.resolve('phrase'); },
    play(phrase, start) { log.push(['play', phrase, start]); },
    stop() { log.push(['stop']); },
  };
  return { engine, log, looper: new Looper(engine), at(t) { engine.t = t; this.looper.press(120); return new Promise(setImmediate); } };
}

test('a bar is four beats', () => assert.equal(barSeconds(120), 2));

test('the phrase starts and ends on the nearest bar lines of the clock', async () => {
  const r = rig(10);                 // bar lines at 10, 12, 14...
  await r.at(11.7);
  assert.equal(r.looper.start, 12);
  assert.equal(r.looper.anchor, 12);
  await r.at(16.4);
  assert.deepEqual(r.log, [['cut', 12, 4], ['play', 'phrase', 12]]);
  assert.equal(r.looper.state, 'playing');
});

test('with no clock the phrase starts where it is pressed, and lasts one bar at least', async () => {
  const r = rig();
  await r.at(5);
  await r.at(5.3);
  assert.deepEqual(r.log[0], ['cut', 5, 2]);
});

test('stop, resume and delete', async () => {
  const r = rig();
  await r.at(0); await r.at(2);
  await r.at(3); assert.equal(r.looper.state, 'stopped');
  await r.at(4); assert.equal(r.looper.state, 'playing');
  r.looper.clear();
  assert.equal(r.looper.state, 'empty');
  assert.equal(r.looper.anchor, null);
  assert.equal(r.looper.bpm, 0);
  assert.deepEqual(r.log.map(l => l[0]), ['cut', 'play', 'stop', 'play', 'stop']);
});

test('a phrase deleted while its bar ends never plays', async () => {
  const r = rig();
  await r.at(0);
  r.engine.t = 1.5; r.looper.press(120);
  r.looper.clear();
  await new Promise(setImmediate);
  assert.equal(r.looper.state, 'empty');
  assert.ok(!r.log.some(l => l[0] === 'play'));
});

test('the longest phrase closes by itself, on a whole bar', async () => {
  const r = rig();
  await r.at(0);
  r.engine.t = MAX_SECONDS + 1; r.looper.tick();
  await new Promise(setImmediate);
  assert.deepEqual(r.log[0], ['cut', 0, MAX_SECONDS]);
});

test('leaving keeps a finished phrase, silent, and drops an unfinished one', async () => {
  const r = rig();
  await r.at(0);
  r.looper.pause();
  assert.equal(r.looper.state, 'empty');
  await r.at(0); await r.at(2);
  r.looper.pause();
  assert.equal(r.looper.state, 'stopped');
  assert.equal(r.looper.phrase, 'phrase');
});
