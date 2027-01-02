// Ready-made patches. "voices": one row per string, with its note in each of the four chords,
// then waveform (0 sine .. 3 square) and length. "chain": modules in order; the first one is the
// hub near the strings, the others follow it to the right. Values are the arm's angle and length.
// "drums" puts the drum module on stage, with its angle and length. "sound" is one of sounds.js.
export const TEMPLATES = [
  { id: 'night',
    bpm: 100, bars: 1, scale: 'minor', root: 9, octave: 0,
    voices: [[[57,57,60,59],1,.1], [[64,65,64,62],1,.1], [[69,69,67,67],1.6,.1], [[72,72,72,71],1,.1], [[76,77,79,74],0,.1]],
    chain: [['pulse',.55,.5], ['envelope',.1,.45], ['lowpass',.5,.4], ['wave',.05,.4], ['echo',.7,.5]] },
  { id: 'chase',
    bpm: 138, bars: 1, scale: 'dorian', root: 4, octave: -1,
    voices: [[[52,52,57,50],2,.12], [[59,59,64,57],2,.1], [[64,64,61,62],2,.1], [[62,62,67,66],2,.1]],
    chain: [['pulse',.95,.45], ['envelope',.02,.28], ['lowpass',.38,.5], ['echo',.1,.25]], drums: [.3,.6] },
  { id: 'acid',
    bpm: 126, bars: 1, scale: 'blues', root: 9, octave: -1,
    voices: [[[57,57,57,55],2,.11], [[57,60,62,60],2,.1], [[64,64,62,67],2.4,.1], [[69,67,69,63],2,.1]],
    chain: [['pulse',.95,.4], ['envelope',.02,.4], ['lowpass',.32,.85], ['wave',.2,.5], ['echo',.5,.4]], drums: [.1,.6] },
  { id: 'drift',
    bpm: 66, bars: 2, scale: 'major', root: 0, octave: 0,
    voices: [[[60,59,60,57],1.5,.17], [[64,62,64,64],1,.15], [[69,67,67,69],1,.15], [[72,74,76,72],.4,.15]],
    chain: [['lowpass',.45,.3], ['wave',.2,.55], ['vibrato',.55,.25], ['echo',.95,.6]] },
  { id: 'bossa',
    bpm: 118, bars: 1, scale: 'chromatic', root: 0, octave: 0,
    voices: [[[62,59,60,61],0,.12], [[65,65,64,67],.6,.1], [[72,71,71,70],.6,.1], [[76,76,74,76],0,.1]],
    chain: [['pulse',.55,.35], ['envelope',.12,.5], ['lowpass',.6,.1], ['echo',.7,.25]], drums: [.5,.45] },
  { id: 'radio',
    bpm: 92, bars: 1, scale: 'minor', root: 4, octave: 0,
    voices: [[[59,60,59,57],2.6,.11], [[64,64,62,62],2.6,.1], [[67,67,67,66],3,.1], [[71,72,74,69],2.6,.1]],
    chain: [['pulse',.7,.5], ['bandpass',.55,.5], ['wave',.35,.5], ['highpass',.35,.1], ['echo',.7,.55]] },
  { id: 'samba',
    bpm: 100, bars: 1, scale: 'chromatic', root: 7, octave: 0,
    voices: [[[59,59,60,60],1,.11], [[62,64,64,62],1,.1], [[66,68,69,66],.6,.1], [[71,71,72,72],.6,.1], [[74,74,76,76],0,.1]],
    chain: [['pulse',.95,.3], ['envelope',.04,.35], ['highpass',.2,.1], ['echo',.3,.15]], drums: [.7,.8] },
  { id: 'laser',
    bpm: 84, bars: 2, scale: 'pentaMinor', root: 2, octave: 0, mode: 'harp',
    voices: [[[62,60,65,60],1,.15], [[69,67,69,67],.5,.13]],
    chain: [['lowpass',.35,.2], ['wave',.05,.4], ['echo',.95,.5]], drums: [.9,.3] },
  { id: 'theremin',
    bpm: 72, bars: 2, scale: 'pentaMinor', root: 9, octave: 0, mode: 'play',
    voices: [[[57,57,60,57],1,.17], [[64,64,64,62],.5,.15], [[69,67,72,69],0,.15]],
    chain: [['lowpass',.4,.3], ['wave',.05,.4], ['vibrato',.6,.2], ['echo',.95,.55]] },
  { id: 'pizzicato', sound: 'pluck',
    bpm: 96, bars: 1, scale: 'major', root: 7, octave: 0,
    voices: [[[62,64,64,62],1.6,.11], [[67,67,67,66],1.4,.1], [[71,71,72,69],1.4,.1], [[74,76,76,74],1.2,.1], [[79,79,79,81],1,.1]],
    chain: [['pulse',.55,.4], ['echo',.7,.3]] },
  { id: 'bells', sound: 'bell',
    bpm: 76, bars: 1, scale: 'major', root: 0, octave: 0,
    voices: [[[64,64,65,62],0,.12], [[67,69,69,67],0,.1], [[72,72,72,71],0,.1], [[76,76,77,74],0,.1]],
    chain: [['pulse',.2,.5], ['echo',.7,.45]] },
  { id: 'bass', sound: 'bass',
    bpm: 104, bars: 1, scale: 'minor', root: 9, octave: -2,
    voices: [[[45,41,43,40],2.3,.12], [[57,53,55,52],2.3,.1], [[52,48,50,47],2.3,.1], [[55,52,53,50],2.3,.1]],
    chain: [['pulse',.55,.8], ['lowpass',.62,.2]], drums: [.1,.4] },
];
// On an upright phone the chain goes round instead.
export const TALL_SPOTS = [[.52,.48], [.76,.4], [.88,.52], [.76,.65], [.52,.72]];
export const CHAIN_SPOTS = [[.48,.5], [.61,.42], [.74,.5], [.87,.42], [.87,.66]];

// A new patch every time: a common chord progression in a random key, and a random chain.
export function surprise(rnd = Math.random) {
  const any = list => list[Math.floor(rnd() * list.length)], span = (lo, hi) => lo + rnd() * (hi - lo);
  const [scale, steps] = any([['minor', [0,2,3,5,7,8,10]], ['dorian', [0,2,3,5,7,9,10]], ['major', [0,2,4,5,7,9,11]]]);
  const root = Math.floor(rnd() * 12), octave = any([-1, 0, 0]), centre = 69 + 12 * octave;
  const degrees = any([[0,5,2,6], [0,3,4,0], [0,5,3,4], [0,6,5,6], [0,2,3,5], [0,4,5,3]]);
  const pitch = d => (root + steps[d % 7]) % 12;
  // Every voice moves to the closest note of the next chord.
  const near = (cls, to) => {
    const fits = [];
    for (let n = centre - 9; n <= centre + 11; n++) if (((n - cls) % 12 + 12) % 12 === 0) fits.push(n);
    return fits.reduce((best, n) => (Math.abs(n - to) < Math.abs(best - to) ? n : best));
  };
  const count = any([3, 4, 4, 5]), wave = any([0, .6, 1, 1.6, 2, 2.6]);
  const voices = Array.from({ length: count }, (_, i) => {
    let at = centre - 6 + Math.round(13 * i / (count - 1));
    const notes = degrees.map(d => (at = near(pitch(d + [0, 4, 2, 6, 0][i]), at)));
    return [notes, Math.max(0, Math.min(3, wave + span(-.3, .3))), .1];
  });
  const filter = any([['lowpass', span(.3, .55), span(.2, .8)], ['lowpass', span(.3, .55), span(.2, .8)], ['bandpass', span(.4, .6), span(.2, .5)]]);
  const calm = rnd() < .3;
  const chain = calm ? [filter, ['wave', span(.05, .4), span(.3, .7)], ['vibrato', span(.4, .6), .2], ['echo', any([.7, .95]), span(.4, .65)]]
    : [['pulse', any([.55, .7, .95]), span(.25, .6)], ['envelope', span(.02, .15), span(.25, .6)], filter, ['wave', span(.05, .5), span(.2, .6)], ['echo', any([.3, .5, .7]), span(.2, .55)]];
  return { id: 'surprise', bpm: Math.round(calm ? span(60, 84) : span(88, 140)), bars: calm ? 2 : 1, scale, root, octave, voices, chain,
    drums: calm && rnd() < .5 ? null : [any([.1, .3, .5, .7, .9]), span(.3, .8)] };
}
