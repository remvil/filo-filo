import test from 'node:test';
import assert from 'node:assert/strict';
import { roomIn, newCode, voicesOf, sample, bestOffset, median, gridAt } from '../js/room.js';
import { relay, cleanName, hostOf, MAX_BYTES } from '../server/relay.js';
import { Scene } from '../js/scene.js';

test('a room is named by the fragment of the link', () => {
  const code = newCode(n => new Uint8Array(n).map((_, i) => i * 7));
  assert.match(code, /^[a-z0-9]{10}$/);
  assert.equal(roomIn(`#room=${code}`), code);
  assert.equal(roomIn('#room=../x'), null);
  assert.equal(roomIn('#scene=abc'), null);
});

test('only voices that can be heard travel', () => {
  const scene = new Scene();
  scene.resize(1200, 800);
  scene.addString(700, 400, scene.maxHalf / 2, 0);
  const [voice] = voicesOf(scene);
  assert.equal(voice.length, 5);
  assert.ok(voice[2] > 0);
  scene.strings[0].half = 0;
  assert.deepEqual(voicesOf(scene), []);
});

test('the shortest trip gives the clock offset, and the grid is the same for everyone', () => {
  assert.equal(bestOffset([sample(0, 200, 1150), sample(0, 40, 1020)]), 1000);
  assert.equal(median([5, 1, 9]), 5);
  assert.equal(median([]), null);
  assert.deepEqual(gridAt(10.01, 2, 0.5, 0), { tick: 17, next: 10.5 });
  assert.deepEqual(gridAt(1, 2, 0.5), { tick: 0, next: 2 });
});

test('the server passes messages to the others, never back', () => {
  const got = [], players = [1, 2, 3].map(id => ({ id, send: m => got.push([id, JSON.parse(m)]) }));
  relay(players, players[0], '{"t":"state","v":[],"from":9}', 5);
  assert.deepEqual(got.map(([id, m]) => [id, m.from]), [[2, 1], [3, 1]]);
  got.length = 0;
  relay(players, players[1], '{"t":"echo","to":3,"c":1}', 5);
  assert.deepEqual(got.map(g => g[0]), [3]);
  got.length = 0;
  relay(players, players[2], '{"t":"ping","c":7}', 5);
  assert.deepEqual(got, [[3, { t: 'pong', c: 7, now: 5 }]]);
  got.length = 0;
  for (const bad of ['{"t":"welcome"}', 'no', 'x'.repeat(MAX_BYTES + 1)]) relay(players, players[0], bad, 5);
  assert.deepEqual(got, []);
  assert.equal(cleanName('  <b>Remi\u0007 '), 'bRemi');
  assert.equal(cleanName(''), '?');
  assert.equal(hostOf([{ id: 3 }, { id: 2 }]), 2);
});
