// Scales, and the "magnet" that keeps pitch continuous but drawn to scale notes.
export const SCALES = [
  { id: 'chromatic', name: 'Cromatica', steps: [0,1,2,3,4,5,6,7,8,9,10,11] },
  { id: 'major', name: 'Maggiore', steps: [0,2,4,5,7,9,11] },
  { id: 'minor', name: 'Minore', steps: [0,2,3,5,7,8,10] },
  { id: 'dorian', name: 'Dorica', steps: [0,2,3,5,7,9,10] },
  { id: 'harmonic', name: 'Minore armonica', steps: [0,2,3,5,7,8,11] },
  { id: 'blues', name: 'Blues', steps: [0,3,5,6,7,10] },
  { id: 'pentaMajor', name: 'Pentatonica maggiore', steps: [0,2,4,7,9] },
  { id: 'pentaMinor', name: 'Pentatonica minore', steps: [0,3,5,7,10] },
];

// "mix" blends a straight slide (0) with a curve that rests on the notes (1).
// It never reaches 1, so vibrato is audible even right on a note.
export const MAGNETS = [
  { id: 'off', name: 'Libero', mix: 0 },
  { id: 'soft', name: 'Morbido', mix: 0.45 },
  { id: 'strong', name: 'Forte', mix: 0.85 },
];
const PULL = 4;

export const inScale = (note, scale, root) => scale.steps.includes((((note - root) % 12) + 12) % 12);

function neighbours(note, scale, root) {
  let lo = Math.floor(note), hi = lo + 1;
  while (!inScale(lo, scale, root)) lo--;
  while (!inScale(hi, scale, root)) hi++;
  return [lo, hi];
}

export function nearest(note, scale, root) {
  const [lo, hi] = neighbours(note, scale, root);
  return note - lo <= hi - note ? lo : hi;
}

// Always continuous and always rising: the hand never makes the pitch jump.
export function attract(note, scale, root, mix) {
  const [lo, hi] = neighbours(note, scale, root);
  const t = (note - lo) / (hi - lo), a = t ** PULL, b = (1 - t) ** PULL;
  return lo + (hi - lo) * (t * (1 - mix) + mix * a / (a + b));
}
