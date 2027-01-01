// Sound modules: discs that act on the strings close to them, alone or in a chain.
// Each has an arm: its angle sets value "a" (0..1), its length sets value "b" (0..1).
import { t, num } from './i18n.js';

const exp = (lo, hi, v) => lo * (hi / lo) ** v;
const hz = v => (v >= 1000 ? `${num(v / 1000, 1)} kHz` : `${num(v)} Hz`);
const pick = (list, v) => list[Math.min(list.length - 1, Math.floor(v * list.length))];

export const TICKS = 12;                     // clock ticks in a beat: divides into 1/16 and triplets
// Note values are written as codes: "t" is a triplet, "." a dotted note, "b" a count of bars.
export const timeName = code => (code.endsWith('t') ? t('time.triplet', { n: code.slice(0, -1) })
  : code.endsWith('.') ? t('time.dotted', { n: code.slice(0, -1) })
  : code.endsWith('b') ? t(`bars.${code.slice(0, -1)}`) : code);
const STEPS = [[24, '1/2'], [12, '1/4'], [8, '1/4t'], [6, '1/8'], [4, '1/8t'], [3, '1/16']];
const ECHOES = [[3, '1/16'], [4, '1/8t'], [6, '1/8'], [9, '1/8.'], [12, '1/4']];
const WAVES = [[192, '4b'], [96, '2b'], [48, '1b'], [24, '1/2'], [12, '1/4'], [6, '1/8'], [3, '1/16']];

// Sixteen steps to a bar: X strong, x normal, o soft.
export const BEATS = [
  { id: 'straight',   kick: 'X...X...X...X...', snare: '....x.......x...', hat: '..x...x...x...xo' },
  { id: 'police',     kick: 'X..x..x...x.....', snare: '....X.......X..o', hat: 'x.xox.xox.xox.xo' },
  { id: 'bossa',      kick: 'x..ox..xx..ox..x', rim:   'x..x..x...x..x..', hat: 'xoxoxoxoxoxoxoxo' },
  { id: 'samba',      kick: 'o...X...o...X..o', rim:   'x.x.xx.x.x.xx.x.', hat: 'XooxXooxXooxXoox' },
  { id: 'half',       kick: 'X......x..x.....', snare: '........X.......', hat: 'x.o.x.o.x.o.x.oo' },
];

export const FILTER_CENTS = 1200 * Math.log2(100);   // the span of a filter arm, in cents
const cutoff = a => exp(90, 9000, a);
const CUT = 'tune.cut';

export const MODULES = [
  { id: 'lowpass', a: 0.45, b: 0.35, hint: CUT,
    values: (a, b) => ({ cutoff: cutoff(a), q: 24 * b }), label: v => hz(v.cutoff) },
  { id: 'highpass', a: 0.35, b: 0.2, hint: CUT,
    values: (a, b) => ({ cutoff: cutoff(a), q: 20 * b }), label: v => hz(v.cutoff) },
  { id: 'bandpass', a: 0.5, b: 0.35, hint: CUT,
    values: (a, b) => ({ cutoff: cutoff(a), q: exp(0.8, 22, b) }), label: v => hz(v.cutoff) },
  { id: 'envelope', a: 0.1, b: 0.4, hint: 'tune.envelope',
    values: (a, b) => ({ attack: exp(0.003, 0.8, a), decay: exp(0.06, 2.5, b) }),
    label: v => `${num(v.attack * 1000)} / ${num(v.decay * 1000)} ms` },
  { id: 'wave', a: 0.4, b: 0.4, hint: 'tune.wave',
    values: (a, b) => { const [ticks, name] = pick(WAVES, a); return { ticks, name, cents: 400 + 3200 * b }; }, label: v => timeName(v.name) },
  { id: 'vibrato', a: 0.6, b: 0.3, hint: 'tune.vibrato',
    values: (a, b) => ({ rate: exp(0.4, 11, a), cents: 100 * b * b + 4 }), label: v => `${num(v.rate, 1)} Hz` },
  { id: 'pulse', a: 0.55, b: 0.4, hint: 'tune.pulse',
    values: (a, b) => { const [ticks, name] = pick(STEPS, a); return { ticks, name, gate: 0.08 + 0.87 * b }; }, label: v => timeName(v.name) },
  { id: 'echo', a: 0.7, b: 0.45, hint: 'tune.echo',
    values: (a, b) => { const [ticks, name] = pick(ECHOES, a); return { ticks, name, feedback: 0.12 + 0.68 * b }; }, label: v => timeName(v.name) },
  { id: 'drums', a: 0.1, b: 0.6, solo: true, hint: 'tune.drums',
    values: (a, b) => ({ kit: pick(BEATS, a), level: 0.35 + 0.65 * b, layers: b < 0.2 ? 1 : b < 0.45 ? 2 : 3 }), label: v => t(`beat.${v.kit.id}`) },
];

export const ARC = Math.PI * 1.5;            // the arm turns like a knob, gap at the bottom
export const ARC_START = Math.PI * 0.75;
export const BODY = 32, ARM_MIN = 58, ARM_MAX = 130;
