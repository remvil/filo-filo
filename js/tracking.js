// Camera -> hands and face, with MediaPipe (globals Hands and FaceMesh).
// Output is in stage pixels, already mirrored like the picture on screen.

import { handPose, turnBetween, fingersOpen, mouthShape, headPose, headGesture } from './body.js';
import { People } from './people.js';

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

// A hand right in the middle is seen in both halves.
// Points go from 0 to 1 both ways, so the width has to be stretched back before measuring.
export function sameHand(a, b, aspect) {
  const far = (p, q) => Math.hypot((p.x - q.x) * aspect, p.y - q.y);
  return far(a[9], b[9]) < far(a[0], a[9]) * 0.5;
}

export class Tracker {
  constructor(video, stageSize) {
    this.video = video;
    this.stageSize = stageSize;    // () => ({ w, h })
    this.people = new People();    // one player, or two
    this.all = [];                 // every hand in the picture
    this.tracks = [];              // hands of who is playing
    this.watchMouth = false;       // read the faces more often
    this.watchHead = false;
    this.canShare = true;          // two players allowed: not on a phone, where they would not fit
    this.looked = [0, 1];
    this.halves = null;            // with two players, one model for each half of the picture
    this.running = false;
    this.nextId = 1;
  }

  get duo() { return this.people.duo; }
  get mouth() { return this.people.mouth?.mouth || null; }          // { open, wide } while that face is seen
  get head() { return this.people.head?.head || STILL_HEAD; }       // echo, bend, shine
  get pose() { return this.people.head?.pose || null; }             // raw head pose, for nodding
  get rest() { return this.people.head?.rest || null; }
  get face() { return this.people.mouth?.face || null; }
  get headFace() { return this.people.head?.face || null; }
  get faces() { return this.people.playing.map(p => p.face).filter(Boolean); }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  async load() {
    if (this.hands) return;
    const hands = await this.handModel(2);
    const face = new window.FaceMesh({ locateFile: f => new URL('lib/mesh/' + f, document.baseURI).href });
    face.setOptions({ maxNumFaces: 2, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    face.onResults(r => this.onFaces((r.multiFaceLandmarks || []).slice(0, this.canShare ? 2 : 1)));
    await face.initialize();
    this.hands = hands; this.faceModel = face;
  }

  // Returns a function: picture -> hands found in it.
  async handModel(count, sure = 0.6) {
    const m = new window.Hands({ locateFile: f => new URL('lib/hands/' + f, document.baseURI).href });
    m.setOptions({ maxNumHands: count, modelComplexity: 1, minDetectionConfidence: sure, minTrackingConfidence: 0.5 });
    let found = [];
    m.onResults(r => { found = r.multiHandLandmarks || []; });
    await m.initialize();
    return async image => { await m.send({ image }); return found; };
  }

  // Two players sit further back, and the model does not see small hands in a wide picture. So each half is
  // looked at on its own, by its own model: there a hand is almost twice as big. The models are made when a second
  // face shows up, and the first one goes on until they are ready, so that no hand is ever lost.
  async makeHalves() {
    const halves = [];
    for (const side of [0, 1]) {
      const canvas = document.createElement('canvas'), look = await this.handModel(4, 0.5);
      halves.push({ side, look, canvas, g: canvas.getContext('2d') });
      await this.lookAt(halves[side]);                 // the first time is slow: better now than while playing
      await new Promise(requestAnimationFrame);
    }
    this.halves = halves;
  }

  async lookAt({ side, look, canvas, g }) {
    const { videoWidth: vw, videoHeight: vh } = this.video, w = Math.round(vw * 0.65), x = side ? vw - w : 0;
    if (canvas.width !== w || canvas.height !== vh) { canvas.width = w; canvas.height = vh; }
    g.drawImage(this.video, x, 0, w, vh, 0, 0, w, vh);
    const hands = (await look(canvas)).map(hand => hand.map(p => ({ x: (x + p.x * w) / vw, y: p.y, z: p.z * w / vw })));
    // A hand cut by the edge hides the one next to it. So the halves overlap a lot, which keeps the cut far from
    // the middle, and each one answers only for the hands on its side.
    return hands.filter(hand => (side ? hand[9].x > 0.485 : hand[9].x < 0.515));
  }

  async findHands(frame) {
    const share = this.people.hands > 2;
    if (this.people.list.length > 1 && this.canShare) this.making ||= this.makeHalves().catch(e => console.error(e));
    this.looked = [0, 1];          // the halves of the picture looked at in this turn
    if (!share || !this.halves) return this.hands(this.video);
    const found = [], aspect = this.video.videoWidth / this.video.videoHeight, turn = this.cost > 30 ? [this.halves[frame % 2]] : this.halves;
    this.looked = turn.map(half => half.side);
    // On a slow computer the two halves take turns.
    for (const half of turn) {
      const began = performance.now();
      for (const hand of await this.lookAt(half)) if (!found.some(h => sameHand(h, hand, aspect))) found.push(hand);
      this.cost = (this.cost ?? 15) * 0.9 + (performance.now() - began) * 0.1;
    }
    return found;
  }

  async run(onError) {
    this.running = true;
    // A camera unplugged or taken away just stops sending pictures, with no error.
    const lost = () => { if (this.running) { this.running = false; onError(new Error('camera ended')); } };
    for (const track of this.stream?.getVideoTracks() || []) track.onended = lost;
    let lastTime = -1, frame = 0;
    while (this.running) {
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== lastTime) {
        lastTime = v.currentTime;
        try {
          const found = await this.findHands(frame);
          if (this.running) this.onHands(found);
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
    this.tracks = []; this.all = []; this.people.clear(); this.people.alone = false;
  }

  // Learn again which way the players face: the camera is often off to one side.
  restHead() { for (const p of this.people.list) { p.rest = null; p.restSamples = []; } }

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
    this.all.forEach(t => found.forEach(f => pairs.push([gap(t.raw, f), t, f])));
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
      this.all.push(t);
    }
    // A hand is gone when its half was looked at and it was not there.
    const half = t => (t.raw.x < this.stageSize().w / 2 ? 1 : 0);      // the stage is mirrored
    this.all = this.all.filter(t => now - t.seen < KEEP_MS || (!this.looked.includes(half(t)) && now - t.seen < Math.max(400, this.cost * 6)));
    this.tracks = this.all.filter(t => this.people.follows(t));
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
    this.people.own(t, { wrist: f.pts[0], knuckle: f.pts[9] }, now);
    t.down = f.ratio < (t.down ? PINCH_OFF : PINCH_ON);
  }

  onFaces(list) {
    const now = performance.now();
    const faces = list.map(points => {
      const top = this.toStage(points[10]), chin = this.toStage(points[152]);
      return { points, x: (top.x + chin.x) / 2, y: (top.y + chin.y) / 2, r: gap(top, chin) * 0.66 };
    });
    this.people.see(faces, now).forEach((person, i) => this.read(person, faces[i]));
    for (const p of this.people.list) if (!this.people.visible(p, now)) { p.face = p.mouth = p.pose = null; p.head = { ...STILL_HEAD }; }
  }

  // Mouth and head of one person.
  read(who, { points, x, y, r }) {
    const p = i => this.toStage(points[i]);
    const pick = Object.fromEntries([10, 13, 14, 33, 78, 105, 152, 159, 263, 308, 334, 386].map(i => [i, p(i)]));
    const now = mouthShape(pick), was = who.mouth || now;
    who.mouth = { open: was.open + (now.open - was.open) * 0.6, wide: was.wide + (now.wide - was.wide) * 0.4 };
    who.head ||= { ...STILL_HEAD };
    const pose = who.pose = headPose(pick);
    if (!who.rest) {
      (who.restSamples ||= []).push(pose);
      if (who.restSamples.length >= 12) {
        const middle = key => who.restSamples.map(q => q[key]).sort((a, b) => a - b)[6];
        who.rest = { turn: middle('turn'), tilt: middle('tilt'), brow: middle('brow') };
      }
    } else {
      const moved = headGesture(pose, who.rest);
      for (const key in moved) who.head[key] += (moved[key] - who.head[key]) * 0.35;
    }
    who.face = { x, y, r, lips: LIPS.map(p), tilt: pose.tilt };
  }
}
