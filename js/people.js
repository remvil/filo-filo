// Who is in front of the camera: one player, or two when somebody joins. No camera and no drawing here.
// Sizes and places are in stage pixels, mirrored like the picture, so "left" is left on the screen.

const JOIN_MS = 1200;    // somebody passing by does not join
const HIDE_MS = 300;     // a face missed for a moment is still there
const LEAVE_MS = 2500;
const NEAR = 0.5;        // a much smaller face is somebody in the background
const OWN_MS = 350;      // how long a hand must look like the other player's before it changes owner

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class People {
  constructor() { this.alone = false; this.clear(); }

  clear() { this.list = []; this.main = this.partner = null; this.left = this.right = null; this.nextId = 1; }

  // Two players at once.
  get duo() { return !!this.partner && !this.alone; }
  // Hands to look for: two are quicker to follow, so four only when they may be there.
  get hands() { return this.partner ? 4 : 2; }
  // With two players, the one on the left has the mouth and the one on the right the head.
  get mouth() { return this.duo ? this.left : this.main; }
  get head() { return this.duo ? this.right : this.main; }
  get playing() { return this.duo ? [this.main, this.partner] : this.main ? [this.main] : []; }

  // faces: [{ x, y, r }]. Returns the person each face belongs to.
  see(faces, now) {
    const pairs = [], who = new Array(faces.length).fill(null);
    faces.forEach((f, i) => this.list.forEach(p => pairs.push([gap(f, p) / Math.max(f.r, p.r), i, p])));
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [d, i, p] of pairs) if (d < 1.6 && !who[i] && !who.includes(p)) who[i] = p;
    faces.forEach((f, i) => {
      if (!who[i]) this.list.push(who[i] = { id: this.nextId++, since: now });
      Object.assign(who[i], { x: f.x, y: f.y, r: f.r, seen: now });
    });
    this.list = this.list.filter(p => now - p.seen < LEAVE_MS);
    this.choose(now);
    return who;
  }

  visible(p, now) { return !!p && now - p.seen < HIDE_MS; }

  choose(now) {
    const here = p => this.list.includes(p);
    if (!here(this.main)) { this.main = here(this.partner) ? this.partner : this.list.reduce((a, p) => (!a || p.r > a.r ? p : a), null); this.partner = null; }
    if (!here(this.partner)) this.partner = null;
    this.partner ||= this.list.find(p => p !== this.main && p.r > this.main.r * NEAR && p.seen === now && now - p.since > JOIN_MS) || null;
    if (!this.partner) { this.left = this.right = null; return; }
    // Once sides are given, leaning towards each other does not swap them: only really changing places does.
    const [a, b] = this.main.x < this.partner.x ? [this.main, this.partner] : [this.partner, this.main];
    const known = [this.left, this.right].includes(this.main) && [this.left, this.right].includes(this.partner);
    if (!known || b.x - a.x > Math.max(a.r, b.r)) [this.left, this.right] = [a, b];
  }

  // From now on this is the only player followed.
  keep(person) {
    if (!person || person === this.main || person !== this.partner) return;
    [this.main, this.partner] = [this.partner, this.main];
  }

  // Whose hand is it? The forearm points back to the body it comes from.
  nearest({ wrist, knuckle }) {
    const elbow = { x: wrist.x + (wrist.x - knuckle.x) * 2.2, y: wrist.y + (wrist.y - knuckle.y) * 2.2 };
    const far = p => gap(elbow, { x: p.x, y: p.y + p.r * 2 }) / p.r;
    return this.partner && far(this.partner) < far(this.main) ? this.partner : this.main;
  }

  // hand: { owner, doubt, down }. A hand that is holding something never changes owner.
  own(hand, where, now) {
    const near = this.nearest(where);
    if (!hand.owner || !this.list.includes(hand.owner)) { hand.owner = near; hand.doubt = null; }
    else if (near === hand.owner || hand.down) hand.doubt = null;
    else if (now - (hand.doubt ??= now) > OWN_MS) { hand.owner = near; hand.doubt = null; }
    return hand.owner;
  }

  follows(hand) { return !this.partner || this.duo || hand.owner === this.main; }
}
