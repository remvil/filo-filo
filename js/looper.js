// The looper: record a phrase, then play over it while it repeats. The phrase is a whole number of
// bars, so it stays in time with the round. It is sound kept in memory: closing the page loses it.
import { t } from './i18n.js';

export const MAX_SECONDS = 32;
export const barSeconds = bpm => 4 * 60 / bpm;

// engine: { now(), barLine(bpm), cut(start, seconds) -> Promise, play(phrase, start), stop() }.
// States: empty, recording, closing (waiting for the end of the bar), playing, stopped.
export class Looper {
  constructor(engine) {
    this.engine = engine;
    this.state = 'empty';
    this.start = 0; this.bpm = 0; this.bars = 0; this.phrase = null; this.take = 0;
  }

  // A bar line of the phrase, for the clock to keep to. null when there is no phrase.
  get anchor() { return this.state === 'empty' ? null : this.start; }

  get bar() { return barSeconds(this.bpm); }
  get maxBars() { return Math.max(1, Math.floor(MAX_SECONDS / this.bar)); }

  press(bpm) {
    const now = this.engine.now();
    if (this.state === 'empty') {
      this.bpm = bpm;
      // Start on the nearest bar line; with no clock running, the phrase sets its own.
      const line = this.engine.barLine(bpm);
      this.start = line === null ? now : line + Math.round((now - line) / this.bar) * this.bar;
      this.state = 'recording';
    } else if (this.state === 'recording') {
      this.close(Math.round((now - this.start) / this.bar));
    } else if (this.state === 'playing') {
      this.engine.stop();
      this.state = 'stopped';
    } else if (this.state === 'stopped') {
      this.engine.play(this.phrase, this.start);
      this.state = 'playing';
    }
  }

  close(bars) {
    this.bars = Math.min(this.maxBars, Math.max(1, bars));
    this.state = 'closing';
    const take = ++this.take;
    this.engine.cut(this.start, this.bars * this.bar).then(phrase => {
      if (take !== this.take) return;                 // cleared while waiting
      this.phrase = phrase;
      this.engine.play(phrase, this.start);
      this.state = 'playing';
    });
  }

  // Called every frame: a phrase that has reached the longest length closes by itself.
  tick() {
    if (this.state === 'recording' && this.engine.now() >= this.start + this.maxBars * this.bar) this.close(this.maxBars);
  }

  clear() {
    this.take++;
    if (this.state === 'playing') this.engine.stop();
    this.state = 'empty'; this.phrase = null; this.bpm = 0;
  }

  // Leaving the stage or hiding the page: a finished phrase is kept, silent; an unfinished one is dropped.
  pause() {
    if (this.state === 'playing') this.press();
    else if (this.state === 'recording' || this.state === 'closing') this.clear();
  }
}

const LABELS = { empty: 'loop.rec', recording: 'loop.close', closing: 'loop.closing', playing: 'loop.stop', stopped: 'loop.go' };

// The two buttons in the bar. audio: () => the audio engine, or null before the first start.
export function setupLooper({ audio, bpm, onPlaying, onChange }) {
  const $ = id => document.getElementById(id);
  const main = $('loop'), clear = $('loopClear');
  const looper = new Looper({
    now: () => audio().ctx.currentTime,
    barLine: tempo => audio().barLine(tempo),
    cut: (start, seconds) => audio().cut(start, seconds),
    play: (phrase, start) => audio().playLoop(phrase, start),
    stop: () => audio().stopLoop(),
  });
  let shown = '';
  function paint() {
    if (audio()) audio().anchor = looper.anchor;
    if (looper.state === shown) return;
    if (looper.state === 'playing' && shown === 'closing') onPlaying();
    shown = looper.state;
    main.dataset.state = shown;
    main.textContent = t(LABELS[shown]);
    clear.hidden = shown === 'empty';
    onChange();
  }
  main.onclick = () => { looper.press(bpm()); paint(); };
  clear.onclick = () => { looper.clear(); paint(); };
  paint();
  return {
    looper,
    frame() {
      // In a room the tempo is everyone's: a phrase, which cannot follow it, stays out.
      const engine = audio(), shared = !!engine && engine.origin !== null;
      if (shared) looper.pause();
      const box = main.closest('#looper'), none = !engine?.canLoop || shared;
      if (box.hidden !== none) { box.hidden = none; onChange(); }   // the recorder loads after the stage opens
      looper.tick(); paint();
    },
    pause() { looper.pause(); paint(); },
    relabel() { shown = ''; paint(); },
  };
}
