import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS, pickLang, setLang, t, num } from '../js/i18n.js';
import { SCALES, MAGNETS } from '../js/scales.js';
import { WAVES } from '../js/waves.js';
import { MODULES, BEATS, timeName } from '../js/modules.js';
import { TEMPLATES } from '../js/templates.js';
import { VERSION } from '../js/version.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const holes = s => (s.match(/\{\w+\}/g) || []).sort();

test('the two languages have the same keys and the same placeholders', () => {
  assert.deepEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.it).sort());
  for (const [key, text] of Object.entries(STRINGS.it)) {
    assert.ok(text && STRINGS.en[key], key);
    assert.deepEqual(holes(STRINGS.en[key]), holes(text), key);
  }
});

test('every name built from an id has its text', () => {
  const keys = [
    ...SCALES.map(s => `scale.${s.id}`), ...MAGNETS.map(m => `magnet.${m.id}`), ...WAVES.map(w => `wave.${w.id}`),
    ...MODULES.map(m => `module.${m.id}`), ...MODULES.map(m => m.hint), ...BEATS.map(b => `beat.${b.id}`),
    ...[...TEMPLATES.map(p => p.id), 'surprise', 'empty'].flatMap(id => [`patch.${id}`, `patch.${id}.about`]),
  ];
  for (const key of keys) assert.ok(key in STRINGS.it, key);
});

test('every key written in the code exists, and the page starts out in Italian', () => {
  for (const file of ['js/main.js', 'js/menu.js', 'js/draw.js', 'js/usage.js', 'js/modules.js', 'js/tutorial.js', 'js/record.js', 'js/save-ui.js', 'js/looper.js']) {
    for (const [, key] of read(file).matchAll(/'((?:start|note|stats|bar|body|menu|hint|duo|stage|full|time|bars|tutorial|clip|save|loop)\.\w+)'/g)) assert.ok(key in STRINGS.it, `${file}: ${key}`);
  }
  const page = read('index.html');
  const marked = [...page.matchAll(/<(\w+)[^>]*? data-i18n="([\w.]+)"[^>]*>(.*?)<\/\1>/g)];
  assert.equal(marked.length, page.match(/ data-i18n="/g).length);
  for (const [, , key, inside] of marked) assert.equal(inside, STRINGS.it[key], key);
});

test('the browser picks the language, a saved choice wins', () => {
  assert.equal(pickLang(null, ['it-IT', 'en']), 'it');
  assert.equal(pickLang(null, ['en-GB', 'it']), 'en');
  assert.equal(pickLang(null, ['fr']), 'en');
  assert.equal(pickLang(null, []), 'en');
  assert.equal(pickLang('en', ['it']), 'en');
  assert.equal(pickLang('xx', ['it']), 'it');
});

test('numbers and note values follow the language', () => {
  setLang('en');
  assert.equal(num(1.5, 1), '1.5');
  assert.equal(timeName('1/8t'), '1/8 triplet');
  assert.equal(timeName('2b'), '2 bars');
  assert.equal(t('bar.chord', { n: 3 }), 'Chord 3');
  setLang('it');
  assert.equal(num(1.5, 1), '1,5');
  assert.equal(timeName('1/8.'), '1/8 puntato');
});

test('the privacy page says the same things in both languages', () => {
  const page = read('privacy.html');
  const shape = l => page.match(new RegExp(`<main lang="${l}"[^>]*>([\\s\\S]*?)</main>`))[1].match(/<(h1|h2|p|ul|li|a)\b/g);
  assert.deepEqual(shape('en'), shape('it'));
});

test('the news page has the current version and says the same things in both languages', () => {
  const page = read('novita.html');
  const part = l => page.match(new RegExp(`<main lang="${l}"[^>]*>([\\s\\S]*?)</main>`))[1];
  for (const l of ['it', 'en']) assert.ok(part(l).includes(` ${VERSION} ·`), l);
  const shape = l => part(l).match(/<(h1|h2|p|ul|li|a)\b/g);
  assert.deepEqual(shape('en'), shape('it'));
});

test('the guide calls things as the interface does, in both languages', () => {
  const page = read('guida.html');
  const part = l => page.match(new RegExp(`<main lang="${l}"[^>]*>([\\s\\S]*?)</main>`))[1];
  const names = l => [...part(l).matchAll(/<em data-ui="([\w.]+)">(.*?)<\/em>/g)];
  for (const l of ['it', 'en']) {
    for (const [, key, name] of names(l)) assert.equal(name, STRINGS[l][key]?.match(/<b>(.*?)<\/b>/)?.[1] ?? STRINGS[l][key], `${l}: ${key}`);
  }
  assert.deepEqual(names('en').map(n => n[1]), names('it').map(n => n[1]));
  assert.deepEqual(part('en').match(/<(h1|h2|h3|p|ul|ol|li|tr|svg|details|summary)\b/g), part('it').match(/<(h1|h2|h3|p|ul|ol|li|tr|svg|details|summary)\b/g));
});
