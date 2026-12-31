// Reads expression from landmarks: wrist turn, finger spread, mouth shape.
// Points are in stage pixels, mirrored, with z growing towards the camera.
const clamp01 = v => Math.min(1, Math.max(0, v));
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const flat = (v, axis) => { const d = dot(v, axis); return unit(v.map((c, i) => c - d * axis[i])); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Direction of the hand (wrist to middle knuckle) and of its knuckle line.
export function handPose(pts) {
  const axis = unit(sub(pts[9], pts[0]));
  return { axis, across: flat(sub(pts[17], pts[5]), axis) };
}

// How much the wrist turned between two poses, in radians. Clockwise, as the player sees
// their own hand, is positive. Rolling the forearm and tilting the hand both count.
export function turnBetween(a, b) {
  const from = flat(a.across, b.axis);
  const roll = Math.atan2(dot(b.axis, cross(from, b.across)), dot(from, b.across));
  const up = Math.min(Math.hypot(a.axis[0], a.axis[1]), Math.hypot(b.axis[0], b.axis[1]));
  const tilt = wrap(Math.atan2(b.axis[1], b.axis[0]) - Math.atan2(a.axis[1], a.axis[0]));
  return roll + tilt * up;
}

// 0 = middle, ring and little finger closed, 1 = stretched.
export function fingersOpen(pts) {
  const reach = [[12, 9], [16, 13], [20, 17]].map(([tip, base]) => gap(pts[tip], pts[0]) / (gap(pts[base], pts[0]) || 1));
  return clamp01((reach.reduce((t, v) => t + v, 0) / 3 - 1.1) / 0.65);
}

// Mouth on the 468-point face: how open (0..1) and how wide (0 = round "u", 1 = wide "i").
export function mouthShape(face) {
  const open = gap(face[13], face[14]) / (gap(face[10], face[152]) || 1);
  const width = gap(face[78], face[308]) / (gap(face[33], face[263]) || 1);
  return { open: clamp01((open - 0.015) / 0.17), wide: clamp01((width - 0.4) / 0.3) };
}

// The four things the head can do, as raw numbers. They mean something only against the
// player's own resting pose (see headGesture).
export function headPose(face) {
  const eyes = sub(face[33], face[263]);                       // mirrored: 33 is on the right of the screen
  const brow = (gap(face[105], face[159]) + gap(face[334], face[386])) / 2 / (Math.hypot(...eyes) || 1);
  return {
    turn: Math.atan2(-eyes[2], Math.hypot(eyes[0], eyes[1])),  // left or right
    tilt: Math.atan2(eyes[1], eyes[0]),                        // ear to shoulder, right is positive
    nod: Math.atan2(face[10].z - face[152].z, face[152].y - face[10].y),   // chin down is positive
    brow,                                                      // how far the eyebrows are from the eyes
  };
}

const past = (v, free, full) => clamp01((Math.abs(v) - free) / (full - free));
// echo 0..1 from turning, bend -1..1 from tilting, shine 0..1 from raising the eyebrows.
export function headGesture(pose, rest) {
  const tilt = wrap(pose.tilt - rest.tilt);
  return {
    echo: past(pose.turn - rest.turn, 0.17, 0.6),
    bend: Math.sign(tilt) * past(tilt, 0.16, 0.5),
    shine: clamp01((pose.brow / (rest.brow || 1) - 1.14) / 0.3),
  };
}

// The talk box lets itself in when the mouth opens, and out when it has been closed for a while,
// so a closed mouth never leaves the player in silence.
export class MouthGate {
  constructor() { this.mix = 0; this.on = false; this.last = 0; }
  next(mouth, now, dt) {
    if (!mouth) this.on = false;
    else {
      if (mouth.open > 0.3) this.on = true;
      if (mouth.open > 0.12) this.last = now;
      if (now - this.last > 1300) this.on = false;
    }
    this.mix += ((this.on ? 1 : 0) - this.mix) * (1 - Math.exp(-dt / (this.on ? 0.04 : 0.25)));
    if (this.mix < 0.004) this.mix = 0;
    return this.mix;
  }
}

// Nod along and get the tempo: four nods at an even pace.
export class NodTempo {
  constructor() { this.slow = null; this.wasUp = false; this.top = 0; this.times = []; this.beat = -1e9; }
  next(nod, now) {
    if (this.slow === null) this.slow = nod;
    this.slow += (nod - this.slow) * 0.06;
    const v = nod - this.slow;
    if (v > 0.05) { this.wasUp = true; if (v > this.top) { this.top = v; this.at = now; } return null; }
    if (!this.wasUp || v > this.top * 0.4) return null;
    this.wasUp = false; this.top = 0;                          // the chin has come back up: that was a nod
    const t = this.at, gapMs = t - (this.times.at(-1) ?? -1e9);
    if (gapMs < 280) return null;
    if (gapMs > 1500) this.times = [];
    this.times.push(t); this.beat = now;
    if (this.times.length < 4) return null;
    this.times = this.times.slice(-5);
    const steps = this.times.slice(1).map((x, i) => x - this.times[i]), mean = steps.reduce((a, b) => a + b, 0) / steps.length;
    if (steps.some(d => Math.abs(d - mean) > mean * 0.2)) return null;
    let bpm = 60000 / mean;
    while (bpm < 60) bpm *= 2;
    return Math.round(Math.min(180, bpm));
  }
}
