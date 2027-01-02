// Sound engine. Per string: four oscillators cross-faded by "morph" -> high-pass -> low-pass (24 dB)
// -> band-pass or straight -> level -> gate. Modules set the values of the strings they reach;
// echo is a shared bus. Other sounds (sounds.js) add to the oscillators. One clock drives pulses, envelopes, waves and the round of chords.
import { WAVES, noteToHz } from './waves.js';
import { TICKS } from './modules.js';
import { SOUNDS } from './sounds.js';
import { gridAt } from './room.js';

const TRIM = [1, 1, 0.5, 0.42];   // similar loudness for every waveform
const OPEN = 18000, SHUT = 12;    // filter positions when no filter is linked
const WAH_LOW = 190;              // where a fully turned wrist closes the filter
const AHEAD = 0.12;               // seconds of events scheduled in advance
const SWEEP = 3000;               // cents an envelope opens the filter

export class Audio {
  constructor() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.voices = new Map();
    this.last = new Map();        // AudioParam -> last value sent
    this.muted = false;
    this.origin = null;           // in a room: the audio time of tick 0, the same beat for everyone
    this.click = false;           // a tick on every beat, to hear whether two devices are together
    this.others = new Map();      // the voices of the other players
    this.clock = { tick: 0, next: 0, on: false, index: 0, cells: [] };
    this.pulse = { ids: [], ticks: 6, gate: 0.3 };
    this.env = null;              // { attack, decay } when an envelope is on stage

    this.master = new GainNode(ctx, { gain: 0.6 });
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 8, attack: 0.004 });
    // Talk box: everything goes through a filter and two vowel resonances shaped by the mouth.
    const box = this.box = {
      dry: new GainNode(ctx, { gain: 1 }), wet: new GainNode(ctx, { gain: 0 }),
      low: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 400, Q: 6 }),
      low2: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 400, Q: 0 }),
      f1: new BiquadFilterNode(ctx, { type: 'peaking', frequency: 400, Q: 4, gain: 11 }),
      f2: new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1200, Q: 6, gain: 12 }),
    };
    // What the player plays, as the looper records it: without the drums and without the loop itself.
    const live = new GainNode(ctx);
    this.master.connect(box.dry).connect(live);
    this.master.connect(box.f1).connect(box.f2).connect(box.low).connect(box.low2).connect(box.wet).connect(live);
    live.connect(limiter);
    this.loopOut = new GainNode(ctx);
    this.loopOut.connect(limiter);
    this.loop = null;             // the source playing the phrase
    this.anchor = null;           // a bar line of the phrase, which the clock keeps to
    this.cuts = new Map();
    this.cutId = 0;
    this.canLoop = false;
    this.listen(live);
    limiter.connect(ctx.destination);
    this.out = limiter;
    // Drums skip the talk box and the echo: the beat stays put whatever the face does.
    this.drums = new GainNode(ctx, { gain: 0.8 });
    this.drums.connect(limiter);
    this.noise = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate });
    const hiss = this.noise.getChannelData(0);
    for (let i = 0; i < hiss.length; i++) hiss[i] = Math.random() * 2 - 1;
    this.kit = null;              // { kit, level, layers } when the drums are on stage
    this.kicks = [];
    this.bend = new ConstantSourceNode(ctx, { offset: 0 });    // cents, from the tilt of the head
    this.bend.start();
    this.plucks = 0;

    this.echoIn = new GainNode(ctx, { gain: 0.5 });
    // All strings pass here before the echo comes back, so the head can send them to it safely.
    this.strings = new GainNode(ctx);
    this.headSend = new GainNode(ctx, { gain: 0 });
    this.strings.connect(this.master);
    this.strings.connect(this.headSend).connect(this.echoIn);
    this.delay = new DelayNode(ctx, { maxDelayTime: 2, delayTime: 0.3 });
    this.feedback = new GainNode(ctx, { gain: 0.3 });
    const dull = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2600 });
    const thin = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 160 });
    this.echoIn.connect(this.delay).connect(dull).connect(thin).connect(this.master);
    thin.connect(this.feedback).connect(this.delay);

    this.vibrato = new OscillatorNode(ctx, { frequency: 5 });
    this.wave = new OscillatorNode(ctx, { frequency: 0.2 });
    this.vibrato.start(); this.wave.start();
    this.meter = new AnalyserNode(ctx, { fftSize: 32 });   // to draw the wave as it is heard
    this.wave.connect(this.meter);
    this.meterData = new Float32Array(32);
    this.timer = setInterval(() => this.schedule(), 25);
  }

  // ---- the looper

  async listen(from) {
    const { ctx } = this;
    try {
      await ctx.audioWorklet.addModule(new URL('./loop-tap.js', import.meta.url));
      this.recorder = new AudioWorkletNode(ctx, 'loop-tap', { channelCount: 1, channelCountMode: 'explicit' });
    } catch (e) { console.warn('no looper here', e); return; }
    this.recorder.port.onmessage = ({ data }) => { this.cuts.get(data.id)?.(data.samples); this.cuts.delete(data.id); };
    // A silent way to the output, so that the browser keeps the recorder running.
    from.connect(this.recorder).connect(new GainNode(ctx, { gain: 0 })).connect(ctx.destination);
    this.canLoop = true;
  }

  // The phrase from "start", "seconds" long, as soon as all of it has been played.
  cut(start, seconds) {
    const { sampleRate } = this.ctx, id = ++this.cutId;
    this.recorder.port.postMessage({ id, from: Math.round(start * sampleRate), length: Math.round(seconds * sampleRate) });
    return new Promise(done => this.cuts.set(id, samples => {
      const fade = Math.round(0.004 * sampleRate);                 // no click where the ends meet
      for (let i = 0; i < fade; i++) { samples[i] *= i / fade; samples[samples.length - 1 - i] *= i / fade; }
      const phrase = new AudioBuffer({ length: samples.length, sampleRate });
      phrase.copyToChannel(samples, 0);
      done(phrase);
    }));
  }

  // Repeat the phrase, in step with "start": pressed late, it comes in at the right point.
  playLoop(phrase, start) {
    this.stopLoop();
    const when = this.ctx.currentTime + 0.02, long = phrase.duration;
    this.loop = new AudioBufferSourceNode(this.ctx, { buffer: phrase, loop: true });
    this.loop.connect(this.loopOut);
    this.loop.start(when, (((when - start) % long) + long) % long);
  }
  stopLoop() { this.loop?.stop(); this.loop = null; }

  // The last bar line of the clock, or null when it is not running.
  barLine(bpm) {
    const c = this.clock;
    return c.on ? c.next - (c.tick % (TICKS * 4)) * 60 / bpm / TICKS : this.anchor;
  }

  waveValue() {
    this.meter.getFloatTimeDomainData(this.meterData);
    return this.meterData[31];
  }

  // A copy of what is heard, as a stream: the sound of a recorded video.
  tap() {
    const to = this.ctx.createMediaStreamDestination();
    this.out.connect(to);
    return to;
  }
  untap(to) { this.out.disconnect(to); }

  setMuted(m) {
    this.muted = m;
    this.master.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.02);
    this.drums.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
    this.loopOut.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  // Send a value only when it changed, so automation lists stay short.
  set(param, value, time) {
    const old = this.last.get(param);
    if (old !== undefined && Math.abs(old - value) <= Math.abs(value) * 1e-5) return;
    this.last.set(param, value);
    param.setTargetAtTime(value, this.ctx.currentTime, time);
  }

  start(s, sound) {
    const { ctx } = this, now = ctx.currentTime, def = SOUNDS[sound];
    const high = new BiquadFilterNode(ctx, { type: 'highpass', frequency: SHUT, Q: 0 });
    const low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0 });
    const low2 = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0 });
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1000, Q: 1 });
    const dry = new GainNode(ctx, { gain: 1 }), wet = new GainNode(ctx, { gain: 0 });
    const amp = new GainNode(ctx, { gain: 0 }), gate = new GainNode(ctx), send = new GainNode(ctx, { gain: 0 });
    const wobble = new GainNode(ctx, { gain: 0 }), sway = new GainNode(ctx, { gain: 0 });
    const sweep = new ConstantSourceNode(ctx, { offset: 0 });   // the envelope, as filter cents
    this.vibrato.connect(wobble);
    this.wave.connect(sway);
    for (const f of [high, low, low2, band]) sway.connect(f.detune);
    for (const f of [low, low2, band]) sweep.connect(f.detune);
    high.connect(low).connect(low2);
    // The wrist filter comes after the modules, so it works with or without them.
    const wah = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0 });
    const wah2 = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0 });
    low2.connect(dry).connect(wah);
    low2.connect(band).connect(wet).connect(wah);
    wah.connect(wah2).connect(amp);
    amp.connect(gate).connect(this.strings);
    gate.connect(send).connect(this.echoIn);
    sweep.start(now);
    let body = null, snap = null;
    if (def.body) {
      body = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: def.body.mult * noteToHz(s.note), Q: def.body.q });
      snap = new ConstantSourceNode(ctx, { offset: 0 });
      snap.connect(body.detune);
      snap.start(now);
      body.connect(high);
    }
    const extra = (def.extra || []).map(part => {
      const osc = new OscillatorNode(ctx, { frequency: part.ratio * noteToHz(s.note) });
      const gain = new GainNode(ctx, { gain: part.level });
      wobble.connect(osc.detune);
      this.bend.connect(osc.detune);
      osc.connect(gain).connect(high);
      osc.start(now + 0.01);
      return { osc, gain, part };
    });
    const oscs = WAVES.map(w => {
      const osc = new OscillatorNode(ctx, { type: w.id, frequency: noteToHz(s.note) });
      const gain = new GainNode(ctx, { gain: 0 });
      wobble.connect(osc.detune);
      this.bend.connect(osc.detune);
      osc.connect(gain).connect(body || high);
      osc.start(now + 0.01);
      return { osc, gain };
    });
    // A clear octave above, heard when the eyebrows go up. It skips the filters, to cut through.
    const shine = { osc: new OscillatorNode(ctx, { frequency: 2 * noteToHz(s.note) }), gain: new GainNode(ctx, { gain: 0 }) };
    wobble.connect(shine.osc.detune); this.bend.connect(shine.osc.detune);
    shine.osc.connect(shine.gain).connect(amp);
    shine.osc.start(now + 0.01);
    const v = { high, low, low2, band, wah, wah2, dry, wet, amp, gate, send, wobble, sway, sweep, oscs, shine, sound, body, snap, extra, struck: false, hits: [] };
    this.voices.set(s.id, v);
    return v;
  }

  stop(id, v) {
    const now = this.ctx.currentTime;
    this.voices.delete(id);
    v.amp.gain.cancelScheduledValues(now);
    v.amp.gain.setTargetAtTime(0, now, 0.05);
    v.oscs.forEach(({ osc }) => osc.stop(now + 0.5));
    v.sweep.stop(now + 0.5); v.shine.osc.stop(now + 0.5);
    v.snap?.stop(now + 0.5); v.extra.forEach(({ osc }) => osc.stop(now + 0.5));
    setTimeout(() => {
      this.vibrato.disconnect(v.wobble); this.wave.disconnect(v.sway);
      v.gate.disconnect(); v.send.disconnect();
      const gains = [v.dry, v.wet, v.amp, v.send, v.wobble, v.sway, v.shine.gain, ...v.oscs.map(o => o.gain)].map(n => n.gain);
      const filters = [v.high, v.low, v.low2, v.band, v.wah, v.wah2, ...(v.body ? [v.body] : [])].flatMap(f => [f.frequency, f.Q]);
      for (const p of [...gains, ...filters, v.shine.osc.frequency, ...[...v.oscs, ...v.extra].map(o => o.osc.frequency)]) this.last.delete(p);
    }, 800);
  }

  // Called every frame: make the sound match the stage.
  // The head adds echo to everything, bends all pitches up to two semitones, and adds a high octave.
  sync(scene, { echo: head, bend, shine } = { echo: 0, bend: 0, shine: 0 }) {
    this.scene = scene;
    this.turnRound(scene);
    const all = [...scene.strings, ...scene.leads], seen = new Set();
    const share = 0.5 / Math.sqrt(Math.max(1, scene.strings.length)), beat = 60 / scene.bpm;
    const sound = scene.sound, def = SOUNDS[sound], value = {};
    for (const m of scene.modules) value[m.id] = m.values(m.a, m.b);
    this.set(this.vibrato.frequency, value.vibrato.rate, 0.03);
    this.set(this.wave.frequency, TICKS / value.wave.ticks / beat, 0.03);
    this.set(this.delay.delayTime, Math.min(1.9, value.echo.ticks / TICKS * beat), 0.1);
    this.set(this.feedback.gain, Math.min(0.86, value.echo.feedback + 0.35 * head), 0.05);
    this.set(this.headSend.gain, 1.3 * head, 0.05);
    this.set(this.bend.offset, 200 * bend, 0.03);
    this.kit = scene.modules.find(m => m.id === 'drums').docked ? null : value.drums;
    this.env = value.envelope;
    this.pulse.ticks = value.pulse.ticks; this.pulse.gate = value.pulse.gate;

    const inPulse = [];
    for (const s of all) {
      seen.add(s.id);
      let v = this.voices.get(s.id);
      if (v && v.sound !== sound) { this.stop(s.id, v); v = null; }
      v ||= this.start(s, sound);
      const on = new Set(scene.linksOf(s).map(m => m.id));
      const level = s.lead ? (s.by ? 0.42 : 0) : scene.closing(s) ? 0 : scene.level(s) * share;
      // A theremin voice lives as long as the pinch, so it never rings and dies.
      const struck = scene.running && (on.has('pulse') || on.has('envelope') || !!def.ring && !s.lead);
      this.set(v.amp.gain, level * (struck ? 2.1 : 0.8) * def.gain, s.lead ? (s.by ? 0.015 : 0.16) : 0.04);
      // A wave with no filter to move brings its own.
      const alone = on.has('wave') && !on.has('lowpass') && !on.has('highpass') && !on.has('bandpass');
      const cut = on.has('lowpass') ? value.lowpass.cutoff : alone ? 900 : OPEN;
      this.set(v.low.frequency, cut, 0.03); this.set(v.low2.frequency, cut, 0.03);
      this.set(v.low.Q, on.has('lowpass') ? value.lowpass.q : 0, 0.03);
      this.set(v.high.frequency, on.has('highpass') ? value.highpass.cutoff : SHUT, 0.03);
      this.set(v.high.Q, on.has('highpass') ? value.highpass.q : 0, 0.03);
      this.set(v.band.frequency, value.bandpass.cutoff, 0.03);
      this.set(v.band.Q, value.bandpass.q, 0.03);
      this.set(v.wet.gain, on.has('bandpass') ? 1.8 + value.bandpass.q * 0.35 : 0, 0.04);
      this.set(v.dry.gain, on.has('bandpass') ? 0 : 1, 0.04);
      const tone = scene.tone(s), sing = WAH_LOW * (OPEN / WAH_LOW) ** tone;
      this.set(v.wah.frequency, sing, 0.015); this.set(v.wah2.frequency, sing, 0.015);
      this.set(v.wah.Q, Math.min(1, (1 - tone) * 6) * (3 + 15 * s.spread), 0.03);
      this.set(v.sway.gain, on.has('wave') && scene.running ? value.wave.cents : 0, 0.05);
      this.set(v.wobble.gain, on.has('vibrato') ? value.vibrato.cents : 0, 0.05);
      this.set(v.send.gain, on.has('echo') ? 1 : 0, 0.04);
      v.oscs.forEach(({ osc, gain }, i) => {
        this.set(osc.frequency, noteToHz(s.note), 0.01);
        this.set(gain.gain, Math.max(0, 1 - Math.abs(s.morph - i)) * TRIM[i], 0.02);
      });
      for (const { osc, part } of v.extra) this.set(osc.frequency, part.ratio * noteToHz(s.note), 0.01);
      if (v.body) this.set(v.body.frequency, Math.min(16000, def.body.mult * noteToHz(s.note)), 0.01);
      this.set(v.shine.osc.frequency, 2 * noteToHz(s.note), 0.01);
      this.set(v.shine.gain.gain, 0.45 * shine, 0.04);
      v.pulsed = on.has('pulse'); v.shaped = on.has('envelope');
      if (struck !== v.struck) {
        v.struck = struck; v.hits = [];
        const now = this.ctx.currentTime;
        const rests = [[v.gate.gain, struck ? 0 : 1], [v.sweep.offset, 0]];
        if (v.snap) rests.push([v.snap.offset, 0]);
        // Partials that die away on their own are quieter when the note is simply held.
        for (const { gain, part } of v.extra) if (part.decay) rests.push([gain.gain, struck ? 0 : 0.4 * part.level]);
        for (const [p, rest] of rests) { p.cancelScheduledValues(now); p.setTargetAtTime(rest, now, 0.02); }
      }
      if (v.pulsed && !s.lead) inPulse.push(s);
    }
    this.pulse.ids = inPulse.sort((a, b) => a.x - b.x || a.id - b.id).map(s => s.id);
    for (const [id, v] of this.voices) if (!seen.has(id)) this.stop(id, v);
  }

  // mouth: { open, wide }, or null; mix: how much of the talk box is heard.
  speak(mouth, mix = 1) {
    if (!mouth) mix = 0;
    const { box } = this;
    this.set(box.dry.gain, 1 - mix, 0.02);
    this.set(box.wet.gain, 0.65 * mix, 0.02);
    if (!mouth) return;
    const { open, wide } = mouth, cut = 260 * (9000 / 260) ** open;
    this.set(box.low.frequency, cut, 0.02); this.set(box.low2.frequency, cut, 0.02);
    this.set(box.f1.frequency, 280 + 560 * open, 0.02);
    this.set(box.f2.frequency, 750 * 3.2 ** wide, 0.02);
  }

  // ---- the other players of a room: plain voices, [id, note, level, wave, wrist filter]
  remote(player, voices) {
    const now = this.ctx.currentTime, seen = new Set();
    for (const [id, note, level, morph, tone] of voices) {
      const key = `${player}:${id}`;
      seen.add(key);
      let v = this.others.get(key);
      if (!v) {
        const low = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: OPEN }), amp = new GainNode(this.ctx, { gain: 0 });
        const oscs = WAVES.map(w => {
          const osc = new OscillatorNode(this.ctx, { type: w.id, frequency: noteToHz(note) }), gain = new GainNode(this.ctx, { gain: 0 });
          osc.connect(gain).connect(low); osc.start();
          return { osc, gain };
        });
        low.connect(amp).connect(this.strings);
        this.others.set(key, v = { low, amp, oscs });
      }
      v.amp.gain.setTargetAtTime(level * 0.8, now, 0.03);
      v.low.frequency.setTargetAtTime(WAH_LOW * (OPEN / WAH_LOW) ** tone, now, 0.02);
      v.oscs.forEach(({ osc, gain }, i) => {
        osc.frequency.setTargetAtTime(noteToHz(note), now, 0.01);
        gain.gain.setTargetAtTime(Math.max(0, 1 - Math.abs(morph - i)) * TRIM[i], now, 0.02);
      });
    }
    for (const [key, v] of this.others) {
      if (!key.startsWith(`${player}:`) || seen.has(key)) continue;
      this.others.delete(key);
      v.amp.gain.setTargetAtTime(0, now, 0.05);
      v.oscs.forEach(({ osc }) => osc.stop(now + 0.5));
      setTimeout(() => v.amp.disconnect(), 800);
    }
  }

  // ---- harp

  pluck({ note, force, bright, delay }) {
    if (this.plucks > 28) return;
    const { ctx } = this, t = ctx.currentTime + delay, f = noteToHz(note), long = 0.5 + 0.5 * (81 - note) / 24;
    const sound = this.scene?.sound;
    if (sound === 'bell' || sound === 'bass') return this.chime(SOUNDS[sound], { f, t, force, bright, long });
    const out = new GainNode(ctx, { gain: 0 }), tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 600 + 7000 * bright ** 2, Q: 2 });
    const air = new GainNode(ctx, { gain: 0.35 });
    const oscs = [['triangle', 0, 1], ['sawtooth', 5, 0.4]].map(([type, detune, gain]) => {
      const osc = new OscillatorNode(ctx, { type, frequency: f, detune });
      this.bend.connect(osc.detune);
      osc.connect(new GainNode(ctx, { gain })).connect(tone);
      osc.start(t); osc.stop(t + long * 5);
      return osc;
    });
    tone.connect(out).connect(this.strings);
    out.connect(air).connect(this.echoIn);
    tone.frequency.setTargetAtTime(f * 1.2, t, long * 0.4);
    out.gain.setTargetAtTime(0.34 * force, t, 0.003);
    out.gain.setTargetAtTime(0, t + 0.02, long);
    this.plucks++;
    oscs[0].onended = () => { this.plucks--; out.disconnect(); air.disconnect(); oscs.forEach(o => this.bend.disconnect(o.detune)); };
  }

  // A harp beam in the sound of the scene, for the sounds that are more than a plucked string.
  chime(def, { f, t, force, bright, long }) {
    const { ctx } = this, out = new GainNode(ctx, { gain: 0 }), air = new GainNode(ctx, { gain: 0.35 }), ring = long * (def.ring?.decay || 0.5);
    const into = def.body ? new BiquadFilterNode(ctx, { type: 'lowpass', frequency: f * def.body.mult * (1 + 3 * bright), Q: def.body.q }) : out;
    if (def.body) { into.connect(out); into.frequency.setTargetAtTime(f * def.body.mult, t, def.body.fall * 2); }
    const oscs = [{ ratio: 1, level: 1, type: def.body ? 'sawtooth' : 'sine' }, ...def.extra].map(({ ratio, level, decay, type = 'sine' }) => {
      const osc = new OscillatorNode(ctx, { type, frequency: f * ratio }), gain = new GainNode(ctx, { gain: level });
      if (decay) gain.gain.setTargetAtTime(0, t, decay * long);
      this.bend.connect(osc.detune);
      osc.connect(gain).connect(into);
      osc.start(t); osc.stop(t + ring * 6);
      return osc;
    });
    out.connect(this.strings);
    out.connect(air).connect(this.echoIn);
    out.gain.setTargetAtTime(0.3 * force * def.gain, t, 0.002);
    out.gain.setTargetAtTime(0, t + 0.02, ring);
    this.plucks++;
    oscs[0].onended = () => { this.plucks--; out.disconnect(); air.disconnect(); oscs.forEach(o => this.bend.disconnect(o.detune)); };
  }

  // ---- drums

  hiss(t, { type, frequency, Q = 1, level, decay }) {
    const { ctx } = this, src = new AudioBufferSourceNode(ctx, { buffer: this.noise });
    const f = new BiquadFilterNode(ctx, { type, frequency, Q }), g = new GainNode(ctx, { gain: 0 });
    src.connect(f).connect(g).connect(this.drums);
    g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t + 0.002, decay);
    src.start(t, Math.random() * 0.5, decay * 8);
  }
  thump(t, { from, to, level, decay, type = 'sine', fall = 0.03 }) {
    const { ctx } = this, osc = new OscillatorNode(ctx, { type, frequency: from }), g = new GainNode(ctx, { gain: 0 });
    osc.connect(g).connect(this.drums);
    osc.frequency.setValueAtTime(from, t); osc.frequency.setTargetAtTime(to, t, fall);
    g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t + 0.01, decay);
    osc.start(t); osc.stop(t + decay * 8);
  }
  drum(step, t) {
    const { kit, level, layers } = this.kit;
    const force = line => ({ X: 1, x: 0.7, o: 0.35 }[line?.[step]] || 0) * level;
    const k = force(kit.kick), s = layers > 1 && force(kit.snare), r = layers > 1 && force(kit.rim), h = layers > 2 && force(kit.hat);
    if (k) { this.thump(t, { from: 150, to: 48, level: 0.9 * k, decay: 0.13 }); this.kicks.push(t); }
    if (s) { this.hiss(t, { type: 'bandpass', frequency: 2100, Q: 0.7, level: 0.55 * s, decay: 0.06 }); this.thump(t, { from: 230, to: 170, level: 0.3 * s, decay: 0.05 }); }
    if (r) this.thump(t, { from: 1150, to: 1000, level: 0.32 * r, decay: 0.018, type: 'triangle' });
    if (h) this.hiss(t, { type: 'highpass', frequency: 7500, level: 0.22 * h, decay: 0.022 });
  }
  // 1 right on a kick, fading: used to draw the drums.
  thud() {
    const now = this.ctx.currentTime;
    while (this.kicks.length > 1 && this.kicks[1] <= now) this.kicks.shift();
    return this.kicks[0] <= now ? Math.exp(-(now - this.kicks[0]) / 0.12) : 0;
  }

  // ---- the clock

  // Beats since the clock started.
  beat(scene) {
    const c = this.clock;
    return c.on ? (c.tick - (c.next - this.ctx.currentTime) / (60 / scene.bpm / TICKS)) / TICKS : 0;
  }

  restart() { this.clock.on = false; this.clock.cells = []; }

  // Apply chord changes when their moment comes, a hair early to be in place for the first note.
  turnRound(scene) {
    const { cells } = this.clock, now = this.ctx.currentTime;
    while (cells.length && cells[0].time - 0.02 <= now) {
      const { cell } = cells.shift();
      if (scene.advance && scene.running) scene.setCell(cell);
    }
  }

  // 0..1, how far we are in the current chord.
  progress(scene) {
    const c = this.clock, span = TICKS * 4 * scene.bars, tick = 60 / scene.bpm / TICKS;
    if (!c.on) return 0;
    const at = c.tick - (c.next - this.ctx.currentTime) / tick;
    return (((at % span) + span) % span) / span;
  }

  schedule() {
    const { clock: c, ctx, scene } = this, now = ctx.currentTime;
    if (!scene?.running || ctx.state !== 'running' || !(scene.strings.length || scene.leads.length || this.kit || this.click)) { this.restart(); return; }
    const length = 60 / scene.bpm / TICKS, shared = this.origin !== null;
    // The shared beat moved, or the tempo changed: get back on it.
    if (shared && c.on && Math.abs(c.next - this.origin - c.tick * length) > 0.005) this.restart();
    const anchor = shared ? null : this.anchor;             // in a room everyone's beat wins over a phrase
    if (anchor !== null && c.next < now - 0.2) c.on = false;   // fell behind: find the phrase again
    if (!c.on) {
      Object.assign(c, { on: true, tick: 0, index: 0, next: now + 0.05, cells: [] }, shared ? gridAt(now, this.origin, length) : {});
      if (shared && scene.advance) c.cells.push({ time: c.next, cell: Math.floor(c.tick / (TICKS * 4 * scene.bars)) % 4 });
      if (anchor !== null) {                                // start in step with the phrase
        const n = Math.ceil((c.next - anchor) / length), whole = TICKS * 4 * scene.bars * 4;
        c.next = anchor + n * length;
        c.tick = ((n % whole) + whole) % whole;
      }
    }
    if (c.next < now - 0.2) c.next = now + 0.02;          // the tab was asleep
    for (; c.next < now + AHEAD; c.tick++, c.next += length) {
      const span = TICKS * 4 * scene.bars;
      if (c.tick && c.tick % span === 0) {
        c.index = 0;                                       // every chord starts from its first string
        if (scene.advance) c.cells.push({ time: c.next, cell: (shared ? c.tick / span : scene.cell + 1) % 4 });
      }
      if (this.click && c.tick % TICKS === 0) this.thump(c.next, { from: c.tick % (TICKS * 4) ? 1000 : 1500, to: 900, level: 0.25, decay: 0.02 });
      if (this.kit && c.tick % 3 === 0) this.drum(c.tick / 3 % 16, c.next);
      const { ids, ticks, gate } = this.pulse;
      if (ids.length && c.tick % ticks === 0) this.strike(ids[c.index++ % ids.length], c.next, ticks * length * gate);
      if (c.tick % TICKS === 0) {                          // an envelope without a pulse beats the quarters
        for (const [id, v] of this.voices) if (v.struck && !v.pulsed) this.strike(id, c.next, TICKS * length * 0.3);
      }
    }
  }

  strike(id, time, length) {
    const v = this.voices.get(id);
    if (!v?.struck) return;
    const def = SOUNDS[v.sound], ring = !v.shaped && def.ring;        // an envelope disc has the last word
    const { attack, decay } = v.shaped ? this.env : ring ? { attack: ring.attack, decay: 3 * ring.decay } : { attack: 0.004, decay: 0.09 };
    const end = time + (ring ? 2 * attack : Math.max(length, v.shaped ? attack : 0));
    v.gate.gain.setTargetAtTime(1, time, attack / 3);
    v.gate.gain.setTargetAtTime(0, end, decay / 3);
    if (v.snap) {
      v.snap.offset.setTargetAtTime(def.body.snap, time, 0.001);
      v.snap.offset.setTargetAtTime(0, time + 0.008, def.body.fall);
    }
    for (const { gain, part } of v.extra) if (part.decay) {
      gain.gain.setTargetAtTime(part.level, time, 0.001);
      gain.gain.setTargetAtTime(0, time + 0.004, part.decay);
    }
    if (v.shaped) {
      v.sweep.offset.setTargetAtTime(SWEEP, time, attack / 3);
      v.sweep.offset.setTargetAtTime(0, time + attack, decay / 4);
    }
    v.hits.push([time, end, decay / 3]);
  }

  // 0..1, how much a string is sounding right now: used to draw it.
  glow(id) {
    const v = this.voices.get(id);
    if (!v?.struck) return 1;
    const now = this.ctx.currentTime;
    while (v.hits.length > 1 && v.hits[1][0] <= now) v.hits.shift();
    const h = v.hits[0];
    if (!h || h[0] > now) return 0;
    return now < h[1] ? 1 : Math.exp(-(now - h[1]) / h[2]);
  }
}
