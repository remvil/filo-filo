// The menu: one full-screen panel with large targets for hands, in three pages.
import { SCALES, MAGNETS } from './scales.js';
import { TEMPLATES, surprise } from './templates.js';
import { noteName } from './waves.js';
import { t } from './i18n.js';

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

  const labels = [];                             // rewritten when the language changes
  const label = (el, text) => { const write = () => { el.textContent = text(); }; labels.push(write); write(); };
  const list = (box, items, key) => items.map(([id, name, value]) => {
    const b = document.createElement('button');
    b.id = `${key}-${id}`; label(b, name);
    b.onclick = () => change({ [key]: value });
    $(box).append(b);
    return () => b.setAttribute('aria-pressed', scene[key] === value);
  });
  const roots = Array.from({ length: 12 }, (_, i) => [i, () => pitch(i), i]);
  const marks = [
    ...list('scales', SCALES.map(s => [s.id, () => t(`scale.${s.id}`), s]), 'scale'),
    ...list('roots', roots, 'root'),
    ...list('magnets', MAGNETS.map(m => [m.id, () => t(`magnet.${m.id}`), m]), 'magnet'),
    ...list('bars', [1, 2, 4].map(n => [n, () => t(`bars.${n}`), n]), 'bars'),
  ];

  const card = (id, extra, act) => {
    const b = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
    b.id = `load-${id}`; b.dataset.stat = `example:${id}`;
    label(name, () => t(`patch.${id}`)); label(about, () => t(`patch.${id}.about`) + extra);
    b.append(name, about);
    b.onclick = () => { act(); toggle(false); onLoad(); };
    $('patches').append(b);
  };
  for (const p of TEMPLATES) card(p.id, `. ${p.bpm} BPM`, () => scene.load(p));
  card('surprise', '', () => scene.load(surprise()));
  card('empty', '', () => scene.clear());

  function paint() {
    const open = !$('menu').hidden;
    marks.forEach(f => f());
    $('octave').textContent = t('menu.centre', { n: 4 + scene.octave });
    $('bpm').textContent = `${scene.bpm} BPM`;
    $('status').textContent = `${pitch(scene.root)} ${t(`scale.${scene.scale.id}`).toLowerCase()}, ${scene.bpm} BPM`;
    $('menuBtn').textContent = t(open ? 'menu.close' : 'menu.open');
    $('menuBtn').setAttribute('aria-expanded', open);
    document.body.classList.toggle('panel-open', open);
    if (open || document.body.dataset.panel === 'menu') document.body.dataset.panel = open ? 'menu' : '';   // another panel may be open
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
  const relabel = () => { labels.forEach(write => write()); paint(); };
  return { close: () => toggle(false), examples: () => toggle(true, 'examples'), paint, relabel };
}
