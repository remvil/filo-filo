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

// Head turned left or right, in radians: 0 when the eyes are level with the camera.
export function headTurn(face) {
  const across = sub(face[263], face[33]);
  return Math.atan2(across[2], Math.hypot(across[0], across[1]));
}

// From the turn to an amount, 0..1. Either side counts; small movements do not.
const HEAD_FREE = 0.17, HEAD_FULL = 0.6;     // about 10 and 35 degrees
export const headAmount = (turn, rest) => clamp01((Math.abs(turn - rest) - HEAD_FREE) / (HEAD_FULL - HEAD_FREE));
