// The two full-screen panels, with large targets for hands: ready-made patches, and scale and tempo.
import { SCALES, MAGNETS } from './scales.js';
import { TEMPLATES } from './templates.js';
import { noteName } from './waves.js';

const KEY = 'filo-tuning', PANELS = ['menu', 'examples'];
const $ = id => document.getElementById(id);
const pitch = n => noteName(n + 60).replace(/\d/, '');

export function setupMenu(scene, { onLoad }) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    scene.scale = SCALES.find(s => s.id === saved.scale) || scene.scale;
    scene.magnet = MAGNETS.find(m => m.id === saved.magnet) || scene.magnet;
    if (Number.isInteger(saved.root) && saved.root >= 0 && saved.root < 12) scene.root = saved.root;
  } catch { /* storage may be missing: keep the defaults */ }

  const list = (box, items, key) => items.map(([id, name, value]) => {
    const b = document.createElement('button');
    b.id = `${key}-${id}`; b.textContent = name;
    b.onclick = () => change({ [key]: value });
    $(box).append(b);
    return () => b.setAttribute('aria-pressed', scene[key] === value);
  });
  const roots = Array.from({ length: 12 }, (_, i) => [i, pitch(i), i]);
  const marks = [
    ...list('scales', SCALES.map(s => [s.id, s.name, s]), 'scale'),
    ...list('roots', roots, 'root'),
    ...list('magnets', MAGNETS.map(m => [m.id, m.name, m]), 'magnet'),
    ...list('bars', [1, 2, 4].map(n => [n, n === 1 ? '1 battuta' : `${n} battute`, n]), 'bars'),
  ];

  for (const t of [...TEMPLATES, null]) {
    const b = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
    b.id = `load-${t?.id || 'empty'}`;
    name.textContent = t?.name || 'Palco vuoto';
    about.textContent = t ? `${t.about}. ${t.bpm} BPM` : 'Parti da zero e crea i tuoi fili';
    b.append(name, about);
    b.onclick = () => { t ? scene.load(t) : scene.clear(); toggle(null); onLoad(); };
    $('patches').append(b);
  }

  const openPanel = () => PANELS.find(id => !$(id).hidden) || null;
  function paint() {
    const open = openPanel();
    marks.forEach(f => f());
    $('octave').textContent = `A${4 + scene.octave} al centro`;
    $('bpm').textContent = `${scene.bpm} BPM`;
    $('menuBtn').textContent = open === 'menu' ? 'Chiudi' : `${pitch(scene.root)} ${scene.scale.name.toLowerCase()}, ${scene.bpm} BPM`;
    $('examplesBtn').textContent = open === 'examples' ? 'Chiudi' : 'Esempi';
    for (const id of PANELS) $(id + 'Btn').setAttribute('aria-expanded', open === id);
    document.body.classList.toggle('panel-open', !!open);
    document.body.dataset.panel = open || '';
  }
  function toggle(id) { for (const p of PANELS) $(p).hidden = p !== id; paint(); }
  function change(settings) {
    scene.tune(settings);
    try { localStorage.setItem(KEY, JSON.stringify({ scale: scene.scale.id, root: scene.root, magnet: scene.magnet.id })); } catch { /* not saved */ }
    paint();
  }
  for (const id of PANELS) {
    $(id + 'Btn').onclick = () => toggle($(id).hidden ? id : null);
    $(id).onclick = e => { if (e.target === $(id)) toggle(null); };
  }
  addEventListener('keydown', e => { if (e.key === 'Escape') toggle(null); });
  $('octDown').onclick = () => { scene.setOctave(scene.octave - 1); paint(); };
  $('octUp').onclick = () => { scene.setOctave(scene.octave + 1); paint(); };
  const tempo = d => { scene.bpm = Math.min(180, Math.max(50, scene.bpm + d)); paint(); };
  $('bpmDown').onclick = () => tempo(-4);
  $('bpmUp').onclick = () => tempo(4);
  paint();
  return { close: () => toggle(null), examples: () => toggle('examples'), paint };
}
