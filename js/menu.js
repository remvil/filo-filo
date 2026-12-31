// The menu: one full-screen panel with large targets for hands, in three pages.
import { SCALES, MAGNETS } from './scales.js';
import { TEMPLATES, surprise } from './templates.js';
import { noteName } from './waves.js';

const KEY = 'filo-tuning', PAGES = ['examples', 'tuning', 'body'];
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

  const card = (id, title, text, act) => {
    const b = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
    b.id = `load-${id}`; b.dataset.stat = `example:${id}`; name.textContent = title; about.textContent = text;
    b.append(name, about);
    b.onclick = () => { act(); toggle(false); onLoad(); };
    $('patches').append(b);
  };
  for (const t of TEMPLATES) card(t.id, t.name, `${t.about}. ${t.bpm} BPM`, () => scene.load(t));
  card('surprise', 'Sorprendimi', 'Accordi, suoni e ritmo a caso, ogni volta diversi', () => scene.load(surprise()));
  card('empty', 'Palco vuoto', 'Parti da zero e crea i tuoi fili', () => scene.clear());

  function paint() {
    const open = !$('menu').hidden;
    marks.forEach(f => f());
    $('octave').textContent = `A${4 + scene.octave} al centro`;
    $('bpm').textContent = `${scene.bpm} BPM`;
    $('status').textContent = `${pitch(scene.root)} ${scene.scale.name.toLowerCase()}, ${scene.bpm} BPM`;
    $('menuBtn').textContent = open ? 'Chiudi' : 'Menu';
    $('menuBtn').setAttribute('aria-expanded', open);
    document.body.classList.toggle('panel-open', open);
    document.body.dataset.panel = open ? 'menu' : '';
  }
  function turnTo(page) {
    for (const id of PAGES) { $(id).hidden = id !== page; $('tab-' + id).setAttribute('aria-pressed', id === page); }
  }
  function toggle(open, page) { if (page) turnTo(page); $('menu').hidden = !open; paint(); }
  function change(settings) {
    scene.tune(settings);
    try { localStorage.setItem(KEY, JSON.stringify({ scale: scene.scale.id, root: scene.root, magnet: scene.magnet.id })); } catch { /* not saved */ }
    paint();
  }
  for (const id of PAGES) $('tab-' + id).onclick = () => turnTo(id);
  $('menuBtn').onclick = () => toggle($('menu').hidden);
  $('menu').onclick = e => { if (e.target === $('menu')) toggle(false); };
  turnTo('examples');
  addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
  $('octDown').onclick = () => { scene.setOctave(scene.octave - 1); paint(); };
  $('octUp').onclick = () => { scene.setOctave(scene.octave + 1); paint(); };
  const tempo = d => { scene.bpm = Math.min(180, Math.max(50, scene.bpm + d)); paint(); };
  $('bpmDown').onclick = () => tempo(-4);
  $('bpmUp').onclick = () => tempo(4);
  paint();
  return { close: () => toggle(false), examples: () => toggle(true, 'examples'), paint };
}
