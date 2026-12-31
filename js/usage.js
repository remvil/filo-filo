// What Filo counts, and how to switch it off. The rest is in stats.js, the same for every app.
import { createStats } from './stats.js';

const VERSION = '1.1';
const STATS_URL = 'https://app-stats.remvil-apps.workers.dev/session';   // empty: nothing is sent

const NOTES = ['do', 'do-diesis', 're', 're-diesis', 'mi', 'fa', 'fa-diesis', 'sol', 'sol-diesis', 'la', 'la-diesis', 'si'];

export function setupUsage(scene, tracker, { mix, tempo }) {
  const stats = createStats({ app: 'filo-filo', version: VERSION, url: STATS_URL });
  const $ = id => document.getElementById(id);
  const gesture = (name, test) => stats.watch(`gesture:${name}`, test);

  const chosen = () => scene.strings.length > 0 || scene.mode !== 'build' || null;   // not the settings it opens with
  stats.follow('mode', () => scene.mode);
  stats.during('seconds', () => scene.mode);
  stats.follow('scale', () => (chosen() ? scene.scale.id : null));
  stats.follow('root', () => (chosen() ? NOTES[scene.root] : null));
  stats.follow('tempo', () => chosen() && `${Math.floor(scene.bpm / 20) * 20}-${Math.floor(scene.bpm / 20) * 20 + 19}`);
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
  for (const e of ['error', 'unhandledrejection']) addEventListener(e, () => stats.count('error:code'));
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
    $('statsOff').textContent = stats.on ? 'Disattiva' : 'Riattiva';
    $('statsNote').textContent = stats.on ? 'Contiamo in modo anonimo cosa si usa di Filo.' : 'Le statistiche anonime sono spente.';
  };
  $('stats').hidden = $('statsLine').hidden = !stats.available;
  $('stats').onclick = $('statsOff').onclick = () => { stats.set(!stats.on); paint(); };
  paint();
  return stats;
}
