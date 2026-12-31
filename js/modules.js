// Sound modules: discs that act on the strings close to them, alone or in a chain.
// Each has an arm: its angle sets value "a" (0..1), its length sets value "b" (0..1).
const exp = (lo, hi, v) => lo * (hi / lo) ** v;
const num = (v, d = 0) => v.toFixed(d).replace('.', ',');
const hz = v => (v >= 1000 ? `${num(v / 1000, 1)} kHz` : `${num(v)} Hz`);
const pick = (list, v) => list[Math.min(list.length - 1, Math.floor(v * list.length))];

export const TICKS = 12;                     // clock ticks in a beat: divides into 1/16 and triplets
const STEPS = [[24, '1/2'], [12, '1/4'], [8, '1/4 terzina'], [6, '1/8'], [4, '1/8 terzina'], [3, '1/16']];
const ECHOES = [[3, '1/16'], [4, '1/8 terzina'], [6, '1/8'], [9, '1/8 puntato'], [12, '1/4']];
const WAVES = [[192, '4 battute'], [96, '2 battute'], [48, '1 battuta'], [24, '1/2'], [12, '1/4'], [6, '1/8'], [3, '1/16']];

// Sixteen steps to a bar: X strong, x normal, o soft.
export const BEATS = [
  { name: 'Quattro quarti', kick: 'X...X...X...X...', snare: '....x.......x...', hat: '..x...x...x...xo' },
  { name: 'Poliziesco',     kick: 'X..x..x...x.....', snare: '....X.......X..o', hat: 'x.xox.xox.xox.xo' },
  { name: 'Bossa',          kick: 'x..ox..xx..ox..x', rim:   'x..x..x...x..x..', hat: 'xoxoxoxoxoxoxoxo' },
  { name: 'Samba',          kick: 'o...X...o...X..o', rim:   'x.x.xx.x.x.xx.x.', hat: 'XooxXooxXooxXoox' },
  { name: 'Mezzo tempo',    kick: 'X......x..x.....', snare: '........X.......', hat: 'x.o.x.o.x.o.x.oo' },
];

export const FILTER_CENTS = 1200 * Math.log2(100);   // the span of a filter arm, in cents
const cutoff = a => exp(90, 9000, a);
const CUT = 'Gira il braccio per il taglio, allungalo per la risonanza';

export const MODULES = [
  { id: 'lowpass', name: 'Passa basso', a: 0.45, b: 0.35, hint: CUT,
    values: (a, b) => ({ cutoff: cutoff(a), q: 24 * b }), label: v => hz(v.cutoff) },
  { id: 'highpass', name: 'Passa alto', a: 0.35, b: 0.2, hint: CUT,
    values: (a, b) => ({ cutoff: cutoff(a), q: 20 * b }), label: v => hz(v.cutoff) },
  { id: 'bandpass', name: 'Passa banda', a: 0.5, b: 0.35, hint: CUT,
    values: (a, b) => ({ cutoff: cutoff(a), q: exp(0.8, 22, b) }), label: v => hz(v.cutoff) },
  { id: 'envelope', name: 'Inviluppo', a: 0.1, b: 0.4, hint: 'Gira il braccio per l\'attacco, allungalo per la coda',
    values: (a, b) => ({ attack: exp(0.003, 0.8, a), decay: exp(0.06, 2.5, b) }),
    label: v => `${num(v.attack * 1000)} / ${num(v.decay * 1000)} ms` },
  { id: 'wave', name: 'Onda', a: 0.4, b: 0.4, hint: 'Muove i filtri a tempo: gira per la velocità, allunga per l\'ampiezza',
    values: (a, b) => { const [ticks, name] = pick(WAVES, a); return { ticks, name, cents: 400 + 3200 * b }; }, label: v => v.name },
  { id: 'vibrato', name: 'Vibrato', a: 0.6, b: 0.3, hint: 'Gira il braccio per la velocità, allungalo per l\'ampiezza',
    values: (a, b) => ({ rate: exp(0.4, 11, a), cents: 100 * b * b + 4 }), label: v => `${num(v.rate, 1)} Hz` },
  { id: 'pulse', name: 'Impulso', a: 0.55, b: 0.4, hint: 'Suona i fili uno alla volta: gira per il passo, allunga per la durata',
    values: (a, b) => { const [ticks, name] = pick(STEPS, a); return { ticks, name, gate: 0.08 + 0.87 * b }; }, label: v => v.name },
  { id: 'echo', name: 'Eco', a: 0.7, b: 0.45, hint: 'Gira il braccio per il tempo, allungalo per le ripetizioni',
    values: (a, b) => { const [ticks, name] = pick(ECHOES, a); return { ticks, name, feedback: 0.12 + 0.68 * b }; }, label: v => v.name },
  { id: 'drums', name: 'Batteria', a: 0.1, b: 0.6, solo: true, hint: 'Gira il braccio per cambiare ritmo, allungalo per aggiungere strumenti',
    values: (a, b) => ({ kit: pick(BEATS, a), level: 0.35 + 0.65 * b, layers: b < 0.2 ? 1 : b < 0.45 ? 2 : 3 }), label: v => v.kit.name },
];

export const ARC = Math.PI * 1.5;            // the arm turns like a knob, gap at the bottom
export const ARC_START = Math.PI * 0.75;
export const BODY = 32, ARM_MIN = 58, ARM_MAX = 130;
