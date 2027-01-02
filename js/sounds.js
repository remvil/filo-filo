// The sounds a scene can play with. The choice is scene-wide and comes with the example.
// "synth" is the plain voice and adds nothing to it. The others add, per string:
//   body:  a low-pass that follows the note (mult × its frequency) and opens by "snap" cents
//          on every strike, closing again with time constant "fall";
//   extra: sine partials at "ratio" × the note; with "decay" they die away on their own;
//   ring:  the string is struck in time even with no module, and rings for "decay" seconds
//          (time constant) whatever the length of the pulse;
//   gain:  evens out the loudness.
export const SOUNDS = {
  synth: { gain: 1 },
  pluck: { gain: 1.9, body: { mult: 1.4, q: 2, snap: 3800, fall: 0.09 }, ring: { attack: 0.003, decay: 0.28 } },
  bell: { gain: 0.8, ring: { attack: 0.002, decay: 1.1 },
    extra: [{ ratio: 2, level: 0.55, decay: 0.8 }, { ratio: 2.76, level: 0.45, decay: 0.45 },
      { ratio: 5.4, level: 0.25, decay: 0.18 }, { ratio: 8.93, level: 0.12, decay: 0.07 }] },
  bass: { gain: 1, body: { mult: 3, q: 7, snap: 2600, fall: 0.07 }, extra: [{ ratio: 0.5, level: 0.8 }] },
};
