// Camera -> hands and face, with MediaPipe (globals Hands and FaceMesh).
// Output is in stage pixels, already mirrored like the picture on screen.

import { handPose, turnBetween, fingersOpen, mouthShape, headPose, headGesture } from './body.js';

const PINCH_ON = 0.30, PINCH_OFF = 0.46;   // thumb-index gap over palm size
const KEEP_MS = 280;                        // survive short tracking dropouts

// One Euro filter: steady when the hand is still, quick when it moves.
class OneEuro {
  constructor() { this.x = null; this.dx = 0; }
  next(x, dt) {
    if (this.x === null) return (this.x = x);
    const a = cut => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    this.dx += a(1) * ((x - this.x) / dt - this.dx);
    return (this.x += a(1.6 + 0.012 * Math.abs(this.dx)) * (x - this.x));
  }
}

// Inner edge of the lips, in order around the mouth.
const LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

const STILL_HEAD = { echo: 0, bend: 0, shine: 0 };

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Tracker {
  constructor(video, stageSize) {
    this.video = video;
    this.stageSize = stageSize;    // () => ({ w, h })
    this.tracks = [];              // hands seen so far
    this.face = null;
    this.faceMiss = 0;
    this.mouth = null;             // { open, wide } while a face is seen
    this.watchMouth = false;       // read the face more often
    this.watchHead = false;
    this.pose = null;              // raw head pose, for nodding
    this.head = { ...STILL_HEAD };   // echo, bend, shine
    this.restHead();
    this.running = false;
    this.nextId = 1;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  async load() {
    if (this.hands) return;
    const hands = new window.Hands({ locateFile: f => new URL('lib/hands/' + f, document.baseURI).href });
    hands.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.6, minTrackingConfidence: 0.5 });
    hands.onResults(r => this.onHands(r.multiHandLandmarks || []));
    const face = new window.FaceMesh({ locateFile: f => new URL('lib/mesh/' + f, document.baseURI).href });
    face.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    face.onResults(r => this.onFace(r.multiFaceLandmarks?.[0]));
    await hands.initialize();
    await face.initialize();
    this.hands = hands; this.faceModel = face;
  }

  async run(onError) {
    this.running = true;
    let lastTime = -1, frame = 0;
    while (this.running) {
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== lastTime) {
        lastTime = v.currentTime;
        try {
          await this.hands.send({ image: v });
          if (frame++ % (this.watchMouth ? 2 : this.watchHead ? 3 : 6) === 0) await this.faceModel.send({ image: v });
        } catch (e) { this.running = false; onError(e); return; }
      }
      await new Promise(requestAnimationFrame);
    }
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
    this.tracks = []; this.face = this.mouth = null; this.head = { ...STILL_HEAD }; this.pose = null;
    this.restHead();
  }

  // Learn again which way the player faces: the camera is often off to one side.
  restHead() { this.rest = null; this.restSamples = []; }

  // Same crop as CSS object-fit: cover, then mirrored.
  toStage(p) {
    const { w, h } = this.stageSize(), vw = this.video.videoWidth, vh = this.video.videoHeight;
    const k = Math.max(w / vw, h / vh);
    return { x: w / 2 - (p.x - 0.5) * vw * k, y: h / 2 + (p.y - 0.5) * vh * k, z: -(p.z || 0) * vw * k };
  }

  onHands(list) {
    const now = performance.now();
    const found = list.map(l => {
      const pts = l.map(p => this.toStage(p));
      const palm = Math.max(gap(pts[0], pts[9]), gap(pts[5], pts[17]) * 1.4);
      return { pts, ratio: gap(pts[4], pts[8]) / palm, palm,
        x: (pts[4].x + pts[8].x) / 2, y: (pts[4].y + pts[8].y) / 2 };
    });
    // Match by position, not by left/right label, which can flip when hands meet.
    const pairs = [];
    this.tracks.forEach(t => found.forEach(f => pairs.push([gap(t.raw, f), t, f])));
    pairs.sort((a, b) => a[0] - b[0]);
    const doneT = new Set(), doneF = new Set();
    for (const [d, t, f] of pairs) {
      if (doneT.has(t) || doneF.has(f) || d > f.palm * 3) continue;
      doneT.add(t); doneF.add(f);
      this.apply(t, f, now);
    }
    for (const f of found) {
      if (doneF.has(f)) continue;
      const t = { id: 'hand' + this.nextId++, fx: new OneEuro(), fy: new OneEuro(), down: false, seen: now - 16 };
      this.apply(t, f, now);
      this.tracks.push(t);
    }
    this.tracks = this.tracks.filter(t => now - t.seen < KEEP_MS);
  }

  apply(t, f, now) {
    const dt = Math.max(0.004, (now - t.seen) / 1000);
    t.seen = now;
    t.raw = { x: f.x, y: f.y };
    t.x = t.fx.next(f.x, dt);
    t.y = t.fy.next(f.y, dt);
    // The wrist angle is the sum of small turns, so it never jumps from +180 to -180.
    const pose = handPose(f.pts), k = 1 - Math.exp(-dt / 0.05);
    const step = t.pose ? turnBetween(t.pose, pose) : 0;
    t.pose = pose;
    t.rawTurn = (t.rawTurn || 0) + (Math.abs(step) < 0.9 ? step : 0);   // bigger is a tracking slip
    t.turn = (t.turn || 0) + (t.rawTurn - (t.turn || 0)) * k;
    const spread = fingersOpen(f.pts);
    t.spread = t.spread === undefined ? spread : t.spread + (spread - t.spread) * k;
    t.pts = f.pts;
    t.tipX ??= new OneEuro(); t.tipY ??= new OneEuro();
    t.tip = { x: t.tipX.next(f.pts[8].x, dt), y: t.tipY.next(f.pts[8].y, dt) };   // for the harp
    t.ratio = f.ratio;
    t.down = f.ratio < (t.down ? PINCH_OFF : PINCH_ON);
  }

  onFace(points) {
    if (!points) { if (++this.faceMiss > 4) { this.face = this.mouth = this.pose = null; this.head = { ...STILL_HEAD }; } return; }
    this.faceMiss = 0;
    const p = i => this.toStage(points[i]), top = p(10), chin = p(152);
    const pick = Object.fromEntries([10, 13, 14, 33, 78, 105, 152, 159, 263, 308, 334, 386].map(i => [i, p(i)]));
    const now = mouthShape(pick), was = this.mouth || now;
    this.mouth = { open: was.open + (now.open - was.open) * 0.6, wide: was.wide + (now.wide - was.wide) * 0.4 };
    const pose = this.pose = headPose(pick);
    if (this.rest === null) {
      this.restSamples.push(pose);
      if (this.restSamples.length >= 12) {
        const middle = key => this.restSamples.map(q => q[key]).sort((a, b) => a - b)[6];
        this.rest = { turn: middle('turn'), tilt: middle('tilt'), brow: middle('brow') };
      }
    } else {
      const now = headGesture(pose, this.rest);
      for (const key in now) this.head[key] += (now[key] - this.head[key]) * 0.35;
    }
    this.face = { x: (top.x + chin.x) / 2, y: (top.y + chin.y) / 2, r: gap(top, chin) * 0.66, lips: LIPS.map(p), tilt: pose.tilt };
  }
}
