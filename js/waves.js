// Waveform shapes shared by the drawing code. "morph" runs 0..3:
// 0 sine, 1 triangle, 2 sawtooth, 3 square, with everything in between.
export const WAVES = [
  { id: 'sine', name: 'Sinusoide', color: [255, 209, 77] },
  { id: 'triangle', name: 'Triangolare', color: [255, 150, 66] },
  { id: 'sawtooth', name: 'Dente di sega', color: [255, 90, 54] },
  { id: 'square', name: 'Quadra', color: [255, 158, 170] },
];

const shapes = [
  p => Math.sin(p * 2 * Math.PI),
  p => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5),
  p => (p < 0.5 ? 2 * p : 2 * p - 2),
  p => (p < 0.5 ? 0.8 : -0.8),
];

const split = morph => {
  const i = Math.min(2, Math.floor(morph));
  return [i, morph - i];
};

export function sample(morph, phase) {
  const p = ((phase % 1) + 1) % 1;
  const [i, t] = split(morph);
  return shapes[i](p) * (1 - t) + shapes[i + 1](p) * t;
}

export function color(morph, alpha = 1) {
  const [i, t] = split(morph);
  const c = WAVES[i].color.map((v, k) => Math.round(v + (WAVES[i + 1].color[k] - v) * t));
  return `rgba(${c},${alpha})`;
}

export const noteToHz = note => 440 * 2 ** ((note - 69) / 12);
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export function noteName(note) {
  const n = Math.round(note);
  return NAMES[n % 12] + (Math.floor(n / 12) - 1);
}
