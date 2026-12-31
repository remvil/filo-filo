// What Filo counts, and how to switch it off. The rest is in stats.js, the same for every app.
import { createStats } from './stats.js';

const VERSION = '1.0';
const STATS_URL = 'https://app-stats.remvil-apps.workers.dev/session';   // empty: nothing is sent

export function setupUsage(scene, tracker, { mix, tempo }) {
  const stats = createStats({ app: 'filo-filo', version: VERSION, url: STATS_URL });
  const gesture = (name, test) => stats.watch(`gesture:${name}`, test);

  stats.follow('mode', () => scene.mode);
  stats.follow('scale', () => scene.scale.id);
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

  const $ = id => document.getElementById(id);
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
