// The others on my stage, each in their own colour: strings, modules and hands. Drawing only.
import { guestScene, guestHands } from './room.js';

const INKS = ['#63c7b8', '#ff8fc7', '#b79bff', '#8ee06a'];
export const inkOf = id => INKS[(id - 1) % INKS.length];

// guests: [{ id, name, state }]. "under" is the stage, "over" the layer where hands go.
export function drawGuests(under, over, scene, guests, phase) {
  const x = share => scene.tray + share * (scene.w - scene.tray);
  for (const { id, name, state } of guests) {
    if (!state) continue;
    const ink = inkOf(id), guest = guestScene(scene, state);
    for (const s of [...guest.strings, ...guest.leads]) {
      if (s.lead && !s.by) continue;
      const at = { x: x(s.x), y: scene.yOf(s.note) }, half = s.lead ? 40 : s.half * scene.unit;
      const dx = Math.cos(s.angle) * half, dy = Math.sin(s.angle) * half;
      const a = { x: at.x - dx, y: at.y - dy }, b = { x: at.x + dx, y: at.y + dy };
      under.wave(a, b, s.morph, 4, 12 * under.k, phase, [[ink, 3]]);
      for (const p of [a, b]) under.disc(p.x, p.y, 6, ink);
      under.text(name, at.x, at.y - 24, 13, ink);
    }
    for (const m of guest.modules) {
      if (m.docked) continue;
      const at = { x: x(m.x), y: m.y * scene.h };
      under.disc(at.x, at.y, 22, ink);
      under.symbol(m.id, at.x, at.y, 13, phase);
      under.text(name, at.x, at.y + 34, 12, ink);
    }
    for (const h of guestHands(state)) {
      const pts = h.pts.map(p => ({ x: x(p.x), y: p.y * scene.h }));
      const tip = pts.length > 1 ? { x: (pts[4].x + pts[8].x) / 2, y: (pts[4].y + pts[8].y) / 2 } : pts[0];
      if (pts.length > 1) over.hand({ ...tip, pts, down: h.down }, false, ink);
      else over.disc(tip.x, tip.y, h.down ? 12 : 8, h.down ? ink : null, ink);
      over.text(name, tip.x, tip.y + 28, 13, ink);
    }
  }
}
