import { Scene, A4, TURN, MAX_STRINGS, CELLS } from './scene.js';
import { Audio } from './audio.js';
import { Tracker } from './tracking.js';
import { Painter } from './draw.js';
import { color as colorOf } from './waves.js';
import { HandUI } from './hand-ui.js';
import { setupMenu } from './menu.js';
import { setupUsage } from './usage.js';
import { setupTutorial } from './tutorial.js';
import { setupShare } from './share-ui.js';
import { setupRecord } from './record.js';
import { setupLooper } from './looper.js';
import { createSaves } from './save.js';
import { setupSave } from './save-ui.js';
import { setupRoom } from './room-ui.js';
import { MouthGate, NodTempo } from './body.js';
import { t, lang, setLang, translatePage } from './i18n.js';
import { VERSION } from './version.js';

const $ = id => document.getElementById(id);
const canvas = $('stage'), video = $('cam');
const scene = new Scene(), painter = new Painter(canvas), top = new Painter($('over'));
const handUI = new HandUI(), mouthGate = new MouthGate();
const tracker = new Tracker(video, () => ({ w: scene.w, h: scene.h }));
const still = matchMedia('(prefers-reduced-motion:reduce)');
const MODES = ['build', 'play', 'harp'];
const fingers = new Map();                       // on a touch screen every finger is a pointer of its own
const byTouch = matchMedia('(pointer:coarse)').matches;
const mouse = { id: 'mouse', x: -999, y: -999, down: false, over: false, turn: 0 };
let audio = null, playing = false, cameraOn = false, mouthOn = false, headOn = false, nods = null, mix = 0, nodded = false, wahSeen = false, phase = 0, last = 0;
let depth = 1;
let held = {};                                   // head and mouth as they were when writing began
let live = false, savedAt = 0, news = '', newsUntil = 0;   // live: the stage holds the player's scene, worth saving

function fit() {
  const bar = $('bar').offsetHeight;
  scene.padBottom = bar ? bar + (Math.min(innerWidth, innerHeight) < 540 ? 34 : 52) : 0;
  scene.resize(innerWidth, innerHeight);
  painter.k = top.k = scene.small ? .78 : 1;
}
addEventListener('resize', () => {
  const fromLink = playing && saves.untouched(scene);
  fit();
  if (fromLink) saves.received(scene);
});
fit();

function ensureAudio() {
  audio ||= new Audio();
  audio.ctx.resume();
}
// Keep the screen awake: with the camera on, nobody touches the phone.
let awake = null;
async function stayAwake(on) {
  try {
    if (on) awake = await navigator.wakeLock?.request('screen');
    else { await awake?.release(); awake = null; }
  } catch { /* not available, or the page is hidden */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { store(); loop.pause(); }
  else if (playing) stayAwake(true);
});
addEventListener('pagehide', () => store());
function store() { if (live) saves.save(scene); }

// Full screen. iPhones do not offer it to pages: there, adding Filo to the Home Screen does the same.
const page = document.documentElement, enterFull = page.requestFullscreen || page.webkitRequestFullscreen;
const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
const asApp = matchMedia('(display-mode:fullscreen),(display-mode:standalone)').matches || navigator.standalone;
const iPhone = /iphone|ipod/i.test(navigator.userAgent);
function leaveFull() { if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
$('full').hidden = !!asApp || !(enterFull || iPhone);
$('full').onclick = async () => {
  if (isFull()) return leaveFull();
  if (iPhone || !enterFull) { $('homeTip').hidden = !$('homeTip').hidden; return; }
  try { await enterFull.call(page, { navigationUI: 'hide' }); } catch { /* refused: stay as we are */ }
};
$('homeTip').onclick = () => { $('homeTip').hidden = true; };
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => {
  $('full').dataset.i18nAria = isFull() ? 'full.leave' : 'full.enter';
  $('full').setAttribute('aria-label', t($('full').dataset.i18nAria));
});

// The phone's back gesture leaves the stage, not the page.
// A link pasted while playing also fires it: that is not going back.
addEventListener('popstate', () => { if (playing && !location.hash.startsWith('#scene=')) leave(); });
if (byTouch) $('goMouse').dataset.i18n = 'start.fingers';

function show(on) {
  playing = on;
  $('start').hidden = on; $('bar').hidden = !on; $('hint').hidden = !on; $('tune').hidden = $('leave').hidden = !on;
  $('homeTip').hidden = true;
  stayAwake(on);
  if (on && share.waiting) share.forget();
  if (on) {
    if (!history.state?.playing) history.pushState({ playing: 1 }, '');
    depth = Number(history.state.playing);      // how many steps back the start screen is
  }
  setAlone(false);
  for (const id of ['solo', 'mouth', 'head', 'nod']) $(id).disabled = !cameraOn;
  $('needCamera').hidden = cameraOn;
  if (on && cameraOn) { setHead(true); setMouth(true); }
  fit();
  if (on && !waited) { waited = true; stats.count(`wait:${span((performance.now() - openedAt) / 1000, [5, 15, 30, 60, 180])}`); }
  if (on) { stats.count(cameraOn ? 'input:camera' : byTouch ? 'input:fingers' : 'input:mouse'); stats.start(); } else stats.stop();
  if (!on) { tutorial.stop(); saved.paint(); return; }
  // A link wins over the saved scene, which is then put aside.
  let filled = share.waiting;
  if (filled) share.open();
  else if ((filled = saves.resume(scene))) { audio.restart(); setMode(scene.mode); menu.paint(); }
  live = true;
  saved.paint();
  if (!filled && !scene.strings.length && !tutorial.start()) menu.examples();   // the first time, the guide comes before the examples
}
const menu = setupMenu(scene, { onLoad() { audio.restart(); setMode(scene.mode); } });
const stats = setupUsage(scene, tracker, { mix: () => mix, tempo: () => { const was = nodded; nodded = false; return was; }, cameraOn: () => cameraOn });
const tutorial = setupTutorial(scene, { onSkip: () => menu.examples() });
// A scene has just arrived from outside the menu's examples: show it.
function showScene() { tutorial.stop(); menu.close(); audio.restart(); setMode(scene.mode); menu.paint(); }
const saves = createSaves(() => localStorage);
const share = setupShare(scene, {
  playing: () => playing,
  onBefore() {
    store();
    if (saves.keep()) { news = 'save.kept'; newsUntil = performance.now() + 8000; }
  },
  onLoad() { saves.received(scene); showScene(); saved.paint(); },
  onWaiting: () => saved.paint(),
  onPaste() { history.replaceState({ playing: ++depth }, ''); },   // the link added a step of its own
});
const saved = setupSave(saves, { waiting: () => share.waiting, onBack() { store(); if (saves.swap(scene)) showScene(); saved.paint(); } });
const room = setupRoom(scene, {
  audio: () => audio,
  start() { ensureAudio(); if (!playing) show(true); },
  retuned: () => menu.paint(),
  camera: () => (cameraOn ? video.srcObject : null),
});
const openedAt = performance.now();
const clip = setupRecord({ video, layers: [canvas, $('over')], sound: () => audio, beforeOpen: () => menu.close() });
const loop = setupLooper({ audio: () => audio, bpm: () => scene.bpm,
  onPlaying() { news = 'loop.playing'; newsUntil = performance.now() + 5000; },
  onChange: () => fit(),                          // the bar may have grown a row
});
const span = (s, steps) => { const i = steps.findIndex(n => s < n); return i < 0 ? `over-${steps.at(-1)}s` : `${i ? steps[i - 1] : 0}-${steps[i]}s`; };
let waited = false;

// The message under the start buttons is kept as a key, so it follows the language too.
function say(key) {
  const note = $('note');
  note.dataset.i18n = key;
  note.textContent = key ? t(key) : '';
}

$('goMouse').onclick = () => { ensureAudio(); show(true); };

$('goCam').onclick = async () => {
  ensureAudio();
  $('goCam').disabled = true;
  try {
    say('note.asking');
    await tracker.start();
    tracker.canShare = !scene.small;
    video.hidden = $('tint').hidden = false;
    say('note.loading');
    const asked = performance.now();
    await tracker.load();
    stats.count(`load:${span((performance.now() - asked) / 1000, [2, 5, 10, 20, 40])}`);
    cameraOn = true;
    stats.count('camera:on');
    show(true);
    tracker.run(() => { leave(); say('note.stopped'); });
    say('');
  } catch (e) {
    console.error(e);
    stats.count(`camera:${{ NotAllowedError: 'denied', NotFoundError: 'missing', NotReadableError: 'busy' }[e?.name] || 'failed'}`);
    tracker.stop();
    video.hidden = $('tint').hidden = true;
    say({ NotAllowedError: 'note.denied', NotFoundError: 'note.missing', NotReadableError: 'note.busy' }[e?.name] || 'note.failed');
  }
  $('goCam').disabled = false;
};

function leave() {
  clip.stop(); room.stop();
  loop.pause();
  tracker.stop(); cameraOn = false; setMouth(false); setHead(false); setNods(false); audio?.speak(null);
  store(); live = false; newsUntil = 0;
  scene.clear(); audio?.sync(scene); menu.close();
  video.hidden = $('tint').hidden = true;
  show(false);
  fingers.clear();
  leaveFull();
  if (history.state?.playing) history.go(-Number(history.state.playing));
}
$('stop').onclick = leave;
function setMouth(on) {
  mouthOn = tracker.watchMouth = on;
  $('mouth').setAttribute('aria-pressed', on);
}
$('mouth').onclick = () => setMouth(!mouthOn);
// Two people can play together. "Alone" follows one only: whoever pressed the button, if it was a hand.
function setAlone(on) {
  const { people, all } = tracker;
  if (on) people.keep(all.find(h => h.id === handUI.by)?.owner);
  people.alone = on;
  $('solo').setAttribute('aria-pressed', on);
}
$('solo').onclick = () => setAlone(!tracker.people.alone);
let wasDuo = false;
function watchDuo(now) {
  if (tracker.duo === wasDuo) return;
  wasDuo = tracker.duo;
  scene.maxLeads = wasDuo ? 4 : 2;
  news = wasDuo ? 'duo.on' : 'duo.off';
  newsUntil = now + (wasDuo ? 7000 : 2500);
}
function setNods(on) {
  nods = on ? new NodTempo() : null;
  tracker.watchHead = headOn || on;
  $('nod').setAttribute('aria-pressed', on);
}
$('nod').onclick = () => setNods(!nods);
function setHead(on) {
  headOn = on; tracker.watchHead = on || !!nods;
  if (on) tracker.restHead();         // wherever you are looking now is "straight ahead"
  $('head').setAttribute('aria-pressed', on);
}
$('head').onclick = () => setHead(!headOn);
$('clear').onclick = () => {
  if (scene.strings.length) scene.clear();
  else { scene.undoClear(); setMode(scene.mode); menu.paint(); }
};

$('rec').onclick = () => { scene.recording = !scene.recording; };

// Transport: the clock, the round, and the four chords.
$('run').onclick = () => { scene.running = !scene.running; audio.restart(); };
$('round').onclick = () => { scene.advance = !scene.advance; audio.restart(); };
const cells = Array.from({ length: CELLS }, (_, i) => {
  const b = document.createElement('button');
  b.id = `cell-${i + 1}`; b.className = 'cell'; b.dataset.hold = 380; b.textContent = i + 1;
  b.setAttribute('aria-label', t('bar.chord', { n: i + 1 }));
  // Choosing a chord stops the round there, so its notes can be changed.
  b.onclick = () => { scene.advance = false; scene.setCell(i); };
  $('cells').append(b);
  return b;
});
const put = (el, name, value) => { if (el.getAttribute(name) !== String(value)) el.setAttribute(name, value); };
function paintTransport() {
  put($('run'), 'aria-pressed', scene.running);
  const label = t(scene.running ? 'bar.stop' : 'bar.go');
  if ($('run').textContent !== label) $('run').textContent = label;
  put($('round'), 'aria-pressed', scene.advance);
  put($('rec'), 'aria-pressed', scene.recording);
  const done = scene.advance && scene.running ? Math.round(audio.progress(scene) * 50) * 2 : 0;
  cells.forEach((b, i) => {
    put(b, 'aria-pressed', i === scene.cell);
    put(b, 'style', `--done:${i === scene.cell ? done : 0}%`);
  });
}
$('mute').onclick = () => {
  audio.setMuted(!audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted);
  $('mute').dataset.i18n = audio.muted ? 'body.unmute' : 'body.mute';
  $('mute').textContent = t($('mute').dataset.i18n);
};
function setMode(mode) {
  scene.setMode(mode);
  for (const id of MODES) $(id).setAttribute('aria-pressed', mode === id);
}
for (const id of MODES) $(id).onclick = () => setMode(id);

// The mouse (or a finger) acts as one more pinching hand.
const place = e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; };
const touchOf = e => { const p = { x: e.clientX, y: e.clientY }; return { id: `touch${e.pointerId}`, ...p, down: true, tip: p, tap: true }; };
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId);
  if (e.pointerType === 'touch') return void fingers.set(e.pointerId, touchOf(e));
  place(e); mouse.down = true;
};
canvas.onpointermove = e => {
  if (e.pointerType !== 'touch') return place(e);
  if (fingers.get(e.pointerId)?.down) fingers.set(e.pointerId, touchOf(e));
};
canvas.onpointerup = canvas.onpointercancel = e => {
  if (e.pointerType !== 'touch') { place(e); mouse.down = false; return; }
  const f = fingers.get(e.pointerId);
  if (f) { f.down = false; f.tip = null; }        // seen lifted once by the scene, then forgotten
};
// With the mouse, the wheel stands in for the wrist.
canvas.addEventListener('wheel', e => { e.preventDefault(); mouse.turn += e.deltaY / 400; }, { passive: false });
canvas.onpointerleave = e => { if (!mouse.down) mouse.over = false; };

const t0Harp = () => scene.beamHits.size > 6;   // by now the player knows how the harp works
function hint() {
  if (document.body.dataset.panel) return '';
  if (performance.now() < newsUntil) return t(news);
  const hands = tracker.tracks;
  if (cameraOn && room.writing) return t('room.paused');
  if (loop.looper.state === 'recording') return t('hint.phrase');
  if (scene.mode === 'play') {
    if (scene.leads.some(l => l.by)) return wahSeen || (byTouch && !cameraOn) ? '' : t(cameraOn ? 'hint.wahCamera' : 'hint.wahMouse');
    if (cameraOn && !hands.length) return t('hint.showHands');
    return t(cameraOn ? 'hint.playCamera' : 'hint.playMouse');
  }
  if (scene.mode === 'harp') {
    if (cameraOn && !hands.length) return t('hint.showHands');
    return t0Harp() ? '' : t(cameraOn ? 'hint.harpCamera' : byTouch ? 'hint.harpFingers' : 'hint.harpMouse');
  }
  const holds = [...scene.holds.values()];
  if (scene.recording && scene.running) {
    if (holds.some(h => h.rec)) return t('hint.recording');
    if (!holds.length) return t('hint.record');
  }
  const module = holds.find(h => 'slot' in h.item);
  if (module) return module.part === 'arm' ? t(module.item.hint) : t('hint.module');
  const inHand = holds.find(h => h.part === 'mid');
  if (inHand && scene.tone(inHand.item) < .995) return t('hint.resonance');
  if (inHand && !wahSeen && (cameraOn || !byTouch)) return t(cameraOn ? 'hint.holdCamera' : 'hint.holdMouse');
  if (inHand) return scene.advance ? t('hint.release') : t('hint.chord', { n: scene.cell + 1 });
  if (holds.length) return t('hint.shape');
  if (scene.draft) return t('hint.apart');
  if (scene.pending.size) return scene.strings.length >= MAX_STRINGS ? '' : t('hint.still');
  if (scene.strings.length >= MAX_STRINGS) return t('hint.full');
  if (scene.strings.length) return '';
  if (cameraOn && !hands.length) return t('hint.showHands');
  return t(cameraOn ? 'hint.newCamera' : 'hint.newMouse');
}

// The language is chosen on the start screen; everything already written is written again.
function relabel() {
  translatePage();
  $('version').textContent = t('start.version', { v: VERSION });
  cells.forEach((b, i) => b.setAttribute('aria-label', t('bar.chord', { n: i + 1 })));
  delete $('clear').dataset.undo;
  for (const b of $('langs').children) b.setAttribute('aria-pressed', b.lang === lang());
  menu.relabel();
  share.relabel();
  clip.relabel();
  loop.relabel();
  room.relabel();
  saved.relabel();
  stats.repaint?.();
}
for (const b of $('langs').children) b.onclick = () => { setLang(b.lang, { save: true }); relabel(); };
relabel();
document.documentElement.classList.remove('translating');

// Start screen: a string that slowly turns through the four waveforms.
function demo(t) {
  const m = still.matches ? 0 : 1.5 - 1.5 * Math.cos(t / 3200);
  const y = Math.max(40, document.querySelector('h1').getBoundingClientRect().top / 2);
  if (y < 75) return;   // no room on small screens
  const half = Math.min(innerWidth * .3, y * .8, 230), base = -TURN * 1.5;
  painter.string(scene, { x: innerWidth / 2, y, note: A4, target: A4, morph: m, half, baseAngle: base, angle: base + m * TURN }, phase, { label: 2 });
}

function paintStage(t) {
  const { strings, leads, modules, mode } = scene, build = mode === 'build', lit = new Map();
  for (const s of strings) lit.set(s.target, colorOf(s.morph, .75));
  for (const l of leads) if (l.by) lit.set(l.target, colorOf(l.morph));
  if (mode === 'harp') painter.beams(scene, t);
  else painter.staff(scene, lit);

  const heldString = [...scene.holds.values()].find(h => h.part === 'mid' && !('slot' in h.item));
  if (build) painter.tray(scene, heldString && heldString.item.x < scene.tray * .8);
  else painter.g.globalAlpha = mode === 'harp' ? .4 : .55;

  const hover = build && [...tracker.tracks.filter(h => !h.down), ...(mouse.over && !mouse.down ? [mouse] : [])].map(p => scene.pick(p));
  const isHot = item => build && hover.some(h => h?.item === item);
  const { headFace, faces } = tracker, face = tracker.face || headFace, count = new Map();
  faces.forEach(f => painter.face(f));
  if (headFace && headOn) painter.headSigns(headFace, tracker.head, phase);
  if (headFace && nods) painter.nodded(headFace, t - nods.beat);
  if (tracker.face && mix && tracker.mouth) painter.lips(tracker.face, tracker.mouth, mix);
  for (const s of [...strings, ...leads]) {
    const glow = audio.glow(s.id), { first, modules: chain, wires } = scene.routeOf(s);
    for (const [a, b] of wires) painter.wire(a, b);
    if (first) painter.link(s, first, glow, phase);
    for (const m of chain) count.set(m, (count.get(m) || 0) + 1);
    if (face && !first && (!s.lead || s.by)) painter.cable(s, face, phase, colorOf(s.morph), glow);
  }
  // The end of the chain goes to the output.
  if (face && count.size) painter.cable([...count.keys()].at(-1), face, phase, '#63c7b8');
  const wave = modules.find(m => m.id === 'wave');
  const sway = count.has(wave) && scene.running ? audio.waveValue() * Painter.swayShare(wave.values(wave.a, wave.b).cents) : null;
  for (const s of strings) painter.string(scene, s, phase + s.id * .3, { held: scene.heldParts(s), glow: audio.glow(s.id), hot: isHot(s), loop: scene.loopPhase(s) });
  for (const m of modules) if (build || !m.docked) painter.module(scene, m, { held: scene.heldParts(m), hot: isHot(m), links: m.solo ? 1 : count.get(m),
    loop: scene.loopPhase(m), thud: m.solo && !m.docked && scene.running ? audio.thud() : 0,
    sway: count.has(m) && /pass$/.test(m.id) ? sway : null });
  painter.g.globalAlpha = 1;
  for (const l of leads) painter.lead(scene, l, phase, t);
  if (scene.draft) painter.draft(scene.draft);
  for (const p of scene.pending.values()) painter.waiting(p, t);
}

function frame() {
  const now = performance.now(), dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (!still.matches) phase += dt * .9;
  painter.begin(scene.w, scene.h); top.begin(scene.w, scene.h);
  if (playing) {
    watchDuo(now);
    if (now - savedAt > 1000) { savedAt = now; store(); }
    // Writing in the room's chat moves the phone and the face: the camera stops playing until it is over.
    const writing = room.writing;
    if (!writing) held = { head: headOn ? tracker.head && { ...tracker.head } : undefined, mouth: tracker.mouth && { ...tracker.mouth } };
    const hands = tracker.tracks;
    const free = handUI.update((writing ? [] : hands).map(({ id, x, y, down, turn, spread, tip }) => ({ id, x, y, down, turn, spread, tip })), id => scene.busy(id), now);
    loop.frame();
    // The phrase is sound: its tempo cannot follow, so the stage keeps to it.
    if (loop.looper.bpm && audio.origin === null && scene.bpm !== loop.looper.bpm) {
      scene.bpm = loop.looper.bpm; audio.restart(); menu.paint();
      news = 'loop.tempo'; newsUntil = now + 4000;
    }
    scene.beat = audio.beat(scene);
    scene.update([...free, { id: 'mouse', x: mouse.x, y: mouse.y, down: mouse.down, turn: mouse.turn, tip: mouse.over ? { x: mouse.x, y: mouse.y } : null }, ...fingers.values()], now);
    for (const [id, f] of fingers) if (!f.down) fingers.delete(id);
    audio.sync(scene, held.head);
    for (const p of scene.plucked.splice(0)) { audio.pluck(p); room.pluck(p); }
    if (!writing) mix = mouthGate.next(mouthOn ? tracker.mouth : null, now, dt);
    audio.speak(held.mouth, mix);
    room.frame(now, { head: held.head, mouth: held.mouth, mix,
      hands: writing ? [] : hands, pointers: [...(mouse.over ? [mouse] : []), ...fingers.values()] });
    const bpm = nods && !writing && !clip.open && !(loop.looper.bpm && audio.origin === null) && tracker.pose && nods.next(tracker.pose.nod, now);
    if (bpm && bpm !== scene.bpm) { scene.bpm = bpm; nodded = true; menu.paint(); }
    paintStage(now);
    room.draw(painter, top, phase);
    paintTransport();
    wahSeen ||= [...scene.strings, ...scene.leads].some(s => scene.tone(s) < .8);
    for (const h of hands) top.hand(h, !writing && !h.down && !document.body.dataset.panel && scene.pick(h), tracker.duo && h.owner === tracker.people.right ? '#63c7b8' : undefined);
    canvas.style.cursor = mouse.down ? 'grabbing' : scene.pick({ ...mouse, id: 'mouse' }) ? 'grab' : 'crosshair';
    const undo = !scene.strings.length && !!scene.saved;
    if ($('clear').dataset.undo !== String(undo)) {
      $('clear').dataset.undo = undo;
      $('clear').textContent = t(undo ? 'bar.undo' : 'bar.clear');
    }
    const guided = tutorial.frame(now, { input: cameraOn ? 'camera' : byTouch ? 'fingers' : 'mouse', showHands: cameraOn && !hands.length });
    const text = guided ? '' : hint();
    if ($('hint').textContent !== text) $('hint').textContent = text;
    $('hint').hidden = !text;
    clip.frame(now);
  } else demo(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.filo = { scene, tracker, get audio() { return audio; } };   // for tests and the console
