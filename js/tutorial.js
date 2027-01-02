// The first minute: pinch, move, let go. Each step moves on when the gesture works on stage.
// Tutorial only reads the scene, so it can be tested alone; setupTutorial draws the card.
import { t } from './i18n.js';

export const STEPS = ['pinch', 'move', 'release'];
const SEEN = 'filo-tutorial';
const MOVED = 60;          // pixels a held string travels before it counts as moved
const GOODBYE_MS = 4500;   // how long the last message stays

export class Tutorial {
  constructor(scene) {
    this.step = 0;                       // index in STEPS; STEPS.length when done
    this.made = scene.made.strings;      // strings made before the guide started do not count
    this.from = null;                    // where the string now in hand was taken
  }
  get done() { return this.step >= STEPS.length; }

  update(scene) {
    const held = [...scene.holds.values()].find(h => h.part === 'mid' && !('slot' in h.item))?.item;
    this.holding = !!held || !!scene.draft;   // pulling a new string out is not letting go
    if (!held) this.from = null;
    else if (this.from?.item !== held) this.from = { item: held, x: held.x, y: held.y };
    if (this.step === 0 && (held || scene.made.strings > this.made)) this.step = 1;
    if (this.step === 1 && held && Math.hypot(held.x - this.from.x, held.y - this.from.y) > MOVED) this.step = 2;
    else if (this.step === 2 && !held) this.step = 3;
  }

  // The sentence for this moment. "input" is 'camera', 'mouse' or 'fingers'.
  key(input) {
    if (this.done) return 'tutorial.done';
    const again = this.step === 1 && !this.holding ? '.again' : '';   // let go too early
    return `tutorial.${STEPS[this.step]}.${input}${again}`;
  }
}

const read = () => { try { return localStorage.getItem(SEEN); } catch { return null; } };
const save = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* private window: it will come back */ } };

export function setupTutorial(scene, { onSkip }) {
  const $ = id => document.getElementById(id);
  const card = $('tutorial');
  let run = null, until = 0, written = '';
  function stop() { run = null; until = 0; written = ''; card.hidden = true; }
  $('skip').onclick = () => { save(); stop(); onSkip(); };

  return {
    stop,
    // False when it was already finished or skipped once.
    start() {
      if (read()) return false;
      stop();
      run = new Tutorial(scene);
      return true;
    },
    // Called at every frame. True while the card stands where the hints usually are.
    frame(now, { input, showHands }) {
      if (!run) return false;
      if (!run.done) {
        run.update(scene);
        if (run.done) { save(); until = now + GOODBYE_MS; }
      } else if (now > until) { stop(); return false; }
      card.hidden = !!document.body.dataset.panel || (!run.done && scene.mode !== 'build');
      const key = showHands && !run.done && !run.holding ? 'hint.showHands' : run.key(input);
      const state = `${run.step} ${key} ${t(key)}`;
      if (state !== written) {
        written = state;
        $('tutorialText').textContent = t(key);
        [...$('steps').children].forEach((li, i) => {
          li.className = i < run.step ? 'past' : '';
          li.toggleAttribute('aria-current', i === run.step);
        });
        $('skip').hidden = run.done;
      }
      return !card.hidden;
    },
  };
}
