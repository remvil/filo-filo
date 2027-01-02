import test from 'node:test';
import assert from 'node:assert/strict';
import { roomIn, newCode, stateOf, guestScene, guestFace, guestHands, cleanLine, sample, bestOffset, median, gridAt } from '../js/room.js';
import { relay, cleanName, hostOf, MAX_BYTES } from '../server/relay.js';
import { Scene } from '../js/scene.js';

test('a room is named by the fragment of the link', () => {
  const code = newCode(n => new Uint8Array(n).map((_, i) => i * 7));
  assert.match(code, /^[a-z0-9]{10}$/);
  assert.equal(roomIn(`#room=${code}`), code);
  assert.equal(roomIn('#room=../x'), null);
  assert.equal(roomIn('#scene=abc'), null);
});

test('the others hear my modules, my sound and my face', () => {
  const scene = new Scene();
  scene.resize(1200, 800);
  scene.addString(700, 400, scene.maxHalf / 2, 0);
  scene.sound = 'bell';
  const [string] = scene.strings, filter = scene.modules.find(m => m.id === 'lowpass');
  Object.assign(filter, { docked: false, x: string.x, y: string.y, a: 0.2 });
  const sent = JSON.parse(JSON.stringify(stateOf(scene, { head: { echo: 0.5, bend: 0, shine: 0 }, mouth: { open: 1, wide: 0.5 }, mix: 1 })));
  const guest = guestScene(scene, sent);
  assert.equal(guest.sound, 'bell');
  assert.deepEqual(guest.linksOf(guest.strings[0]).map(m => m.id), ['lowpass']);
  assert.equal(guest.modules.find(m => m.id === 'lowpass').values(0.2, 0).cutoff, filter.values(0.2, 0).cutoff);
  assert.equal(guest.modules.find(m => m.id === 'drums').docked, true);
  assert.equal(guest.level(guest.strings[0]), Math.round(scene.level(string) * 1000) / 1000);
  assert.deepEqual(guestFace(sent), { head: { echo: 0.5, bend: 0, shine: 0 }, mouth: { open: 1, wide: 0.5 }, mix: 1 });
});

test('the others see my hands and where my things are, on any screen', () => {
  const scene = new Scene();
  scene.resize(1200, 800);
  scene.addString(700, 400, scene.maxHalf / 2, 0.5);
  const hand = { down: true, pts: Array.from({ length: 21 }, (_, i) => ({ x: 600 + i, y: 400 })) };
  const sent = JSON.parse(JSON.stringify(stateOf(scene, { hands: [hand], pointers: [{ x: scene.tray, y: 400, down: false }] })));
  const [seen, mouse] = guestHands(sent);
  assert.equal(seen.pts.length, 21);
  assert.equal(seen.down, true);
  assert.deepEqual(mouse, { down: false, pts: [{ x: 0, y: 0.5 }] });
  assert.equal(guestScene(scene, sent).strings[0].angle, 0.5);
  assert.ok(JSON.stringify(sent).length < MAX_BYTES / 2);
  assert.deepEqual(guestHands({ h: [[1, 2], 'x'] }), []);
});

test('a chat line is one short line, and the server passes it on', () => {
  assert.equal(cleanLine('  ciao\n<b>\u202Etutti  '), 'ciao <b> tutti');
  assert.equal(cleanLine('x'.repeat(500)).length, 200);
  assert.equal(cleanLine({}), '');
  const got = [], players = [1, 2].map(id => ({ id, send: m => got.push(JSON.parse(m)) }));
  relay(players, players[0], '{"t":"chat","text":"ciao"}', 1);
  assert.deepEqual(got, [{ t: 'chat', text: 'ciao', from: 1 }]);
});

test('what arrives from the network is not trusted', () => {
  const guest = guestScene({ bpm: 100, bars: 1 }, { sound: 'toString', v: [[1, 0, 999, 50, 9, -1, 2, 0, 0, 0, 0], ['x']], m: [[5, -3, 1, 0, 0]] });
  assert.equal(guest.sound, 'synth');
  assert.equal(guest.strings.length, 1);
  assert.deepEqual([guest.strings[0].note, guest.strings[0].level, guest.strings[0].morph], [127, 1, 3]);
  assert.deepEqual([guest.modules[0].a, guest.modules[0].b], [1, 0]);
  assert.deepEqual(guestFace({}), { head: undefined, mouth: null, mix: 0 });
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
  relay(players, players[0], JSON.stringify({ t: 'signal', to: 2, data: 'x'.repeat(MAX_BYTES) }), 5);
  assert.deepEqual(got.map(g => g[0]), [2]);
  got.length = 0;
  relay(players, players[0], JSON.stringify({ t: 'state', s: 'x'.repeat(MAX_BYTES) }), 5);
  for (const bad of ['{"t":"welcome"}', 'no', 'x'.repeat(MAX_BYTES + 1)]) relay(players, players[0], bad, 5);
  assert.deepEqual(got, []);
  assert.equal(cleanName('  <b>Remi\u0007 '), 'bRemi');
  assert.equal(cleanName(''), '?');
  assert.equal(hostOf([{ id: 3 }, { id: 2 }]), 2);
});
