import { Scene, A4, TURN, MAX_STRINGS, TRAY, CELLS } from './scene.js';
import { Audio } from './audio.js';
import { Tracker } from './tracking.js';
import { Painter } from './draw.js';
import { color as colorOf } from './waves.js';
import { HandUI } from './hand-ui.js';
import { setupMenu } from './menu.js';

const $ = id => document.getElementById(id);
const canvas = $('stage'), video = $('cam');
const scene = new Scene(), painter = new Painter(canvas), top = new Painter($('over'));
const handUI = new HandUI();
const tracker = new Tracker(video, () => ({ w: scene.w, h: scene.h }));
const still = matchMedia('(prefers-reduced-motion:reduce)');
const mouse = { id: 'mouse', x: -999, y: -999, down: false, over: false, turn: 0 };
let audio = null, playing = false, cameraOn = false, mouthOn = false, headOn = false, wahSeen = false, phase = 0, last = 0;

function fit() {
  const bar = $('bar').offsetHeight;
  scene.padBottom = bar ? bar + 52 : 0;
  scene.resize(innerWidth, innerHeight);
}
addEventListener('resize', fit); fit();

function ensureAudio() {
  audio ||= new Audio();
  audio.ctx.resume();
}
function show(on) {
  playing = on;
  $('start').hidden = on; $('bar').hidden = !on; $('hint').hidden = !on; $('tune').hidden = !on;
  $('mouth').hidden = $('head').hidden = !cameraOn;
  if (on && cameraOn) setHead(true);
  fit();
  if (on && !scene.strings.length) menu.examples();
}
const menu = setupMenu(scene, { onLoad() { audio.restart(); setMode(scene.mode); } });

$('goMouse').onclick = () => { ensureAudio(); show(true); };

$('goCam').onclick = async () => {
  const note = $('note');
  ensureAudio();
  $('goCam').disabled = true;
  try {
    note.textContent = 'Chiedo il permesso per la telecamera. Se la pagina si ricarica, premi di nuovo il pulsante.';
    await tracker.start();
    video.hidden = $('tint').hidden = false;
    note.textContent = 'Carico il riconoscimento delle mani (circa 20 MB, solo la prima volta)…';
    await tracker.load();
    cameraOn = true;
    show(true);
    tracker.run(() => { leave(); note.textContent = 'Il riconoscimento delle mani si è fermato. Riprova, oppure usa il mouse.'; });
    note.textContent = '';
  } catch (e) {
    console.error(e);
    tracker.stop();
    video.hidden = $('tint').hidden = true;
    note.textContent = {
      NotAllowedError: 'La telecamera qui non è disponibile o il permesso è stato negato. Apri la pagina in Chrome, oppure prova con il mouse.',
      NotFoundError: 'Non trovo nessuna telecamera. Collegane una, oppure prova con il mouse.',
      NotReadableError: 'La telecamera è usata da un altro programma. Chiudilo e riprova.',
    }[e?.name] || 'Non riesco a caricare il riconoscimento delle mani. Ricarica la pagina, oppure prova con il mouse.';
  }
  $('goCam').disabled = false;
};

function leave() {
  tracker.stop(); cameraOn = false; setMouth(false); setHead(false); audio?.speak(null);
  scene.clear(); audio?.sync(scene); menu.close();
  video.hidden = $('tint').hidden = true;
  show(false);
}
$('stop').onclick = leave;
function setMouth(on) {
  mouthOn = tracker.watchMouth = on;
  $('mouth').setAttribute('aria-pressed', on);
}
$('mouth').onclick = () => setMouth(!mouthOn);
function setHead(on) {
  headOn = tracker.watchHead = on;
  if (on) tracker.restHead();         // wherever you are looking now is "straight ahead"
  $('head').setAttribute('aria-pressed', on);
}
$('head').onclick = () => setHead(!headOn);
$('clear').onclick = () => {
  if (scene.strings.length) scene.clear();
  else { scene.undoClear(); setMode(scene.mode); menu.paint(); }
};

// Transport: the clock, the round, and the four chords.
$('run').onclick = () => { scene.running = !scene.running; audio.restart(); };
$('round').onclick = () => { scene.advance = !scene.advance; audio.restart(); };
const cells = Array.from({ length: CELLS }, (_, i) => {
  const b = document.createElement('button');
  b.id = `cell-${i + 1}`; b.className = 'cell'; b.textContent = i + 1;
  b.setAttribute('aria-label', `Accordo ${i + 1}`);
  // Choosing a chord stops the round there, so its notes can be changed.
  b.onclick = () => { scene.advance = false; scene.setCell(i); };
  $('cells').append(b);
  return b;
});
const put = (el, name, value) => { if (el.getAttribute(name) !== String(value)) el.setAttribute(name, value); };
function paintTransport() {
  put($('run'), 'aria-pressed', scene.running);
  const label = scene.running ? 'Ferma' : 'Vai';
  if ($('run').textContent !== label) $('run').textContent = label;
  put($('round'), 'aria-pressed', scene.advance);
  const done = scene.advance && scene.running ? Math.round(audio.progress(scene) * 50) * 2 : 0;
  cells.forEach((b, i) => {
    put(b, 'aria-pressed', i === scene.cell);
    put(b, 'style', `--done:${i === scene.cell ? done : 0}%`);
  });
}
$('mute').onclick = () => {
  audio.setMuted(!audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted);
  $('mute').textContent = audio.muted ? 'Riattiva il suono' : 'Silenzia';
};
function setMode(mode) {
  scene.setMode(mode);
  $('build').setAttribute('aria-pressed', mode === 'build');
  $('play').setAttribute('aria-pressed', mode === 'play');
}
$('build').onclick = () => setMode('build');
$('play').onclick = () => setMode('play');

// The mouse (or a finger) acts as one more pinching hand.
const place = e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; };
canvas.onpointerdown = e => { place(e); mouse.down = true; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = place;
canvas.onpointerup = canvas.onpointercancel = e => { place(e); mouse.down = false; };
// With the mouse, the wheel stands in for the wrist.
canvas.addEventListener('wheel', e => { e.preventDefault(); mouse.turn += e.deltaY / 400; }, { passive: false });
canvas.onpointerleave = () => { if (!mouse.down) mouse.over = false; };

function hint() {
  if (document.body.dataset.panel) return '';
  const hands = tracker.tracks;
  if (mouthOn && !tracker.mouth) return 'Fatti inquadrare il viso per usare la bocca';
  if (scene.mode === 'play') {
    if (scene.leads.some(l => l.by)) return wahSeen ? '' : `${cameraOn ? 'Gira il polso' : 'Usa la rotella'} mentre suoni: si muove il filtro`;
    if (cameraOn && !hands.length) return 'Mostra le mani alla telecamera';
    return `${cameraOn ? 'Pizzica' : 'Premi e trascina'}: in alto e in basso la nota, ai lati il timbro`;
  }
  const holds = [...scene.holds.values()];
  const module = holds.find(h => 'slot' in h.item);
  if (module) return module.part === 'arm' ? module.item.hint : 'Avvicina il modulo a un filo; i moduli vicini si collegano tra loro';
  const inHand = holds.find(h => h.part === 'mid');
  if (inHand && scene.tone(inHand.item) < .995) return 'Il polso apre e chiude il filtro, le altre dita danno la risonanza';
  if (inHand && !wahSeen) return `${cameraOn ? 'Gira il polso' : 'Usa la rotella'} mentre tieni il filo: si muove il filtro`;
  if (inHand) return scene.advance ? 'Quando lasci, si posa sulla nota giusta di questo accordo' : `Stai cambiando l'accordo ${scene.cell + 1}`;
  if (holds.length) return 'Gira per la forma d\'onda, allunga per il volume';
  if (scene.draft) return 'Allontana le mani';
  if (scene.pending.size) return scene.strings.length >= MAX_STRINGS ? '' : 'Tieni fermo…';
  if (scene.strings.length >= MAX_STRINGS) return 'Otto fili sono il massimo: trascinane uno a sinistra per toglierlo';
  if (scene.strings.length) return '';
  if (cameraOn && !hands.length) return 'Mostra le mani alla telecamera';
  return cameraOn ? 'Pizzica in un punto vuoto e tieni fermo: nasce una nota' : 'Premi in un punto vuoto e tieni fermo: nasce una nota';
}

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
  painter.staff(scene, lit);

  const heldString = [...scene.holds.values()].find(h => h.part === 'mid' && !('slot' in h.item));
  if (build) painter.tray(scene, heldString && heldString.item.x < TRAY * .8);
  else painter.g.globalAlpha = .55;

  const hover = build && [...tracker.tracks.filter(h => !h.down), ...(mouse.over && !mouse.down ? [mouse] : [])].map(p => scene.pick(p));
  const isHot = item => build && hover.some(h => h?.item === item);
  const face = tracker.face, count = new Map();
  if (face) painter.face(face);
  if (face && headOn) painter.echoes(face, tracker.head);
  if (face && mouthOn && tracker.mouth) painter.lips(face, tracker.mouth, phase);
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
  for (const s of strings) painter.string(scene, s, phase + s.id * .3, { held: scene.heldParts(s), glow: audio.glow(s.id), hot: isHot(s) });
  for (const m of modules) if (build || !m.docked) painter.module(scene, m, { held: scene.heldParts(m), hot: isHot(m), links: count.get(m),
    sway: count.has(m) && /pass$/.test(m.id) ? sway : null });
  painter.g.globalAlpha = 1;
  for (const l of leads) painter.lead(scene, l, phase, t);
  if (scene.draft) painter.draft(scene.draft);
  for (const p of scene.pending.values()) painter.waiting(p, t);
}

function frame() {
  const t = performance.now(), dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  if (!still.matches) phase += dt * .9;
  painter.begin(scene.w, scene.h); top.begin(scene.w, scene.h);
  if (playing) {
    const hands = tracker.tracks;
    const free = handUI.update(hands.map(({ id, x, y, down, turn, spread }) => ({ id, x, y, down, turn, spread })), id => scene.busy(id), t);
    scene.update([...free, { id: 'mouse', x: mouse.x, y: mouse.y, down: mouse.down, turn: mouse.turn }], t);
    audio.sync(scene, headOn ? tracker.head : 0);
    audio.speak(mouthOn ? tracker.mouth : null);   // no face in view: leave the sound alone
    paintStage(t);
    paintTransport();
    wahSeen ||= [...scene.strings, ...scene.leads].some(s => scene.tone(s) < .8);
    for (const h of hands) top.hand(h, !h.down && !document.body.dataset.panel && scene.pick(h));
    canvas.style.cursor = mouse.down ? 'grabbing' : scene.pick({ ...mouse, id: 'mouse' }) ? 'grab' : 'crosshair';
    const undo = !scene.strings.length && !!scene.saved;
    if ($('clear').dataset.undo !== String(undo)) {
      $('clear').dataset.undo = undo;
      $('clear').textContent = undo ? 'Rimetti i fili' : 'Togli tutti';
    }
    const text = hint();
    if ($('hint').textContent !== text) $('hint').textContent = text;
    $('hint').hidden = !text;
  } else demo(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.filo = { scene, tracker, get audio() { return audio; } };   // for tests and the console
