// Audio worklet: keeps the last seconds of what is played, so that the looper can cut a phrase
// out of it afterwards, even one that began a moment before the button was pressed.
const SECONDS = 40;   // longer than the longest phrase (looper.js)

registerProcessor('loop-tap', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ring = new Float32Array(Math.ceil(SECONDS * sampleRate));
    this.asked = [];
    this.port.onmessage = ({ data }) => this.asked.push(data);     // { id, from, length } in frames
  }
  at(frame) { const n = this.ring.length; return ((frame % n) + n) % n; }
  process([input]) {
    const heard = input[0];                                        // none while nothing is connected
    for (let i = 0; i < 128; i++) this.ring[this.at(currentFrame + i)] = heard ? heard[i] : 0;
    this.asked = this.asked.filter(({ id, from, length }) => {
      if (currentFrame + 128 < from + length) return true;         // not all played yet
      const samples = new Float32Array(length);
      for (let i = 0; i < length; i++) samples[i] = this.ring[this.at(from + i)];
      this.port.postMessage({ id, samples }, [samples.buffer]);
      return false;
    });
    return true;
  }
});
