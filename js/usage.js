// What Filo counts, and how to switch it off. The rest is in stats.js, the same for every app.
import { WAVES } from './waves.js';
import { t } from './i18n.js';
import { VERSION } from './version.js';

// Some ad blockers stop any file called "stats". That is their owner's choice: nothing is counted, and Filo works all the same.
let createStats;
try { ({ createStats } = await import('./stats.js')); } catch {
  const nothing = () => {};
  createStats = () => ({ available: false, on: false, set: nothing, start: nothing, stop: nothing, count: nothing, watch: nothing, follow: nothing, during: nothing });
}

const STATS_URL = 'https://app-stats.remvil-apps.workers.dev/session';   // empty: nothing is sent

const NOTES = ['do', 'do-diesis', 're', 're-diesis', 'mi', 'fa', 'fa-diesis', 'sol', 'sol-diesis', 'la', 'la-diesis', 'si'];

export function setupUsage(scene, tracker, { mix, tempo, cameraOn }) {
  const stats = createStats({ app: 'filo-filo', version: VERSION, url: location.hostname.startsWith('filo-filo-rooms.') ? '' : STATS_URL });
  const $ = id => document.getElementById(id);
  const gesture = (name, test) => stats.watch(`gesture:${name}`, test);

  const chosen = () => scene.strings.length > 0 || scene.mode !== 'build' || null;   // not the settings it opens with
  stats.follow('mode', () => scene.mode);
  const panel = () => !!document.body.dataset.panel;
  stats.during('seconds', () => (document.body.dataset.panel === 'clip' ? null : panel() ? 'menu' : scene.mode));
  stats.during('hands', () => (cameraOn() ? tracker.tracks.length : null));
  stats.during('people', () => (cameraOn() && tracker.faces.length ? (tracker.duo ? 'two' : 'one') : null));
  stats.follow('scale', () => (chosen() ? scene.scale.id : null));
  stats.follow('root', () => (chosen() ? NOTES[scene.root] : null));
  stats.follow('tempo', () => chosen() && `${Math.floor(scene.bpm / 20) * 20}-${Math.floor(scene.bpm / 20) * 20 + 19}`);
  stats.follow('magnet', () => (chosen() ? scene.magnet.id : null));
  stats.follow('bars', () => (chosen() ? scene.bars : null));
  stats.follow('octave', () => (chosen() ? 4 + scene.octave : null));
  WAVES.forEach((w, i) => stats.watch(`wave:${w.id}`, () => [...scene.strings, ...scene.leads.filter(l => l.by)].some(s => Math.round(s.morph) === i)));
  for (const m of scene.modules) stats.watch(`linked:${m.id}`, () => scene.strings.some(s => scene.linksOf(s).includes(m)));
  stats.watch('amount:chains', () => scene.strings.some(s => scene.linksOf(s).length > 1));
  // Plain totals: notes plucked on the harp, strings made by hand, things taken hold of.
  const total = (name, read) => { let was = 0; stats.watch(`amount:${name}`, () => { const n = read(); if (n > was) stats.count(`amount:${name}`, n - was); was = n; return false; }); };
  for (const name of ['harp-notes', 'strings', 'grabs']) total(name, () => scene.made[name]);
  stats.follow('strings', () => scene.strings.length || null);
  stats.follow('screen', () => `${innerWidth > innerHeight ? 'wide' : 'tall'}${document.fullscreenElement || document.webkitFullscreenElement ? '-full' : ''}`);
  if (matchMedia('(display-mode:fullscreen),(display-mode:standalone)').matches || navigator.standalone) stats.count('screen:home-icon');
  // How smoothly it runs, every ten seconds of use.
  let frames = 0, since = performance.now();
  const tick = () => { frames++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  setInterval(() => {
    const now = performance.now(), fps = frames * 1000 / (now - since), whole = now - since < 11000;
    frames = 0; since = now;
    if (whole && document.visibilityState === 'visible' && $('start').hidden) stats.count(`speed:${fps >= 50 ? 'smooth' : fps >= 28 ? 'fair' : 'slow'}`);
  }, 10000);
  // Which error and where in the code, never what was on the screen.
  const wrong = (e, file = '', line = '') => stats.count(`error:${[e?.name || 'error', file.split('/').pop().replace(/\.js.*/, ''), line].filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9-]/g, '')}`.slice(0, 40));
  addEventListener('error', e => wrong(e.error, e.filename, e.lineno));
  addEventListener('unhandledrejection', e => wrong(e.reason));

  // The device, in broad terms.
  stats.count(`size:${Math.round(innerWidth / 100) * 100}x${Math.round(innerHeight / 100) * 100}`);
  if (navigator.connection?.effectiveType) stats.count(`net:${navigator.connection.effectiveType}`);
  const release = navigator.userAgent.match(/(?:Edg|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/);
  if (release) stats.count(`release:${release[0].split('/')[0].toLowerCase().replace('version', 'safari')}-${release[1]}`);

  const BUTTONS = ['run', 'round', 'rec', 'clear', 'menuBtn', 'full', 'stop', 'mute', 'solo', 'mouth', 'head', 'nod', 'tab-examples', 'tab-tuning', 'tab-body'];
  document.addEventListener('click', e => { const id = e.target.closest?.('button')?.id; if (BUTTONS.includes(id)) stats.count(`button:${id.toLowerCase()}`); }, true);
  for (const m of scene.modules) stats.watch(`module:${m.id}`, () => scene.heldParts(m).length);   // moved by hand
  gesture('string', () => scene.strings.some(s => scene.heldParts(s).length));
  gesture('wrist', () => [...scene.strings, ...scene.leads].some(s => scene.tone(s) < 0.7));
  gesture('theremin', () => scene.leads.some(l => l.by));
  gesture('harp', () => scene.mode === 'harp' && scene.beamHits.size > 0);
  gesture('repeat', () => [...scene.strings, ...scene.modules].some(i => i.loops && Object.keys(i.loops).length));
  gesture('mouth', () => mix() > 0.5);
  gesture('head-turn', () => tracker.head.echo > 0.4);
  gesture('head-tilt', () => Math.abs(tracker.head.bend) > 0.4);
  gesture('eyebrows', () => tracker.head.shine > 0.5);
  gesture('nod', tempo);

  const paint = () => {
    $('stats').setAttribute('aria-pressed', stats.on);
    $('statsOff').textContent = t(stats.on ? 'stats.disable' : 'stats.enable');
    $('statsNote').textContent = t(stats.on ? 'stats.on' : 'stats.off');
  };
  $('stats').hidden = $('statsLine').hidden = !stats.available;
  $('stats').onclick = $('statsOff').onclick = () => { stats.set(!stats.on); paint(); };
  paint();
  stats.repaint = paint;               // when the language changes
  return stats;
}
