// Everything painted over the camera picture.
import { sample, color, WAVES, noteName } from './waves.js';
import { TURN, HOLD_MS } from './scene.js';
import { inScale } from './scales.js';
import { t, num } from './i18n.js';
import { ARC, ARC_START, BODY, FILTER_CENTS } from './modules.js';

const CREAM = '#fff1d6', DARK = '#2a1410', TEAL = '#63c7b8';
const FONT = '"Familjen Grotesk",system-ui,sans-serif';
const BONES = [[0,1,2,3,4],[0,5,6,7,8],[5,9,13,17,0],[9,10,11,12],[13,14,15,16],[17,18,19,20]];

export class Painter {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.k = 1; }   // k: size of texts and strings

  begin(w, h) {
    const r = Math.min(2, devicePixelRatio || 1);
    if (this.c.width !== Math.round(w * r) || this.c.height !== Math.round(h * r)) {
      this.c.width = Math.round(w * r); this.c.height = Math.round(h * r);
    }
    this.g.setTransform(r, 0, 0, r, 0, 0);
    this.g.clearRect(0, 0, w, h);
    this.g.lineCap = this.g.lineJoin = 'round';
  }

  disc(x, y, r, fill, stroke, lw = 3) {
    const g = this.g;
    g.beginPath(); g.arc(x, y, r, 0, 7);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }

  line(a, b, stroke, lw) {
    const g = this.g;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
    g.strokeStyle = stroke; g.lineWidth = lw; g.stroke();
  }

  text(str, x, y, size, fill = CREAM, align = 'center', weight = 700) {
    const g = this.g;
    size = Math.max(11, size * this.k);
    g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    g.lineWidth = Math.max(4, size / 6); g.strokeStyle = DARK; g.strokeText(str, x, y);
    g.fillStyle = fill; g.fillText(str, x, y);
  }

  // The vibrating line itself: the picture is the waveform you hear.
  wave(a, b, morph, cycles, amp, phase, layers) {
    const g = this.g, len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, n = Math.max(40, Math.round(len / 1.5));
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n, env = Math.min(1, Math.sin(Math.PI * t) * 1.8);
      const d = -sample(morph, t * cycles - phase) * amp * env;
      g.lineTo(a.x + (b.x - a.x) * t + nx * d, a.y + (b.y - a.y) * t + ny * d);
    }
    for (const [stroke, width] of layers) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
  }

  icon(x, y, r, i, on) {
    this.disc(x, y, r, on ? color(i) : DARK, on ? null : color(i), 2);
    const g = this.g; g.beginPath();
    for (let k = 0; k <= 30; k++) g.lineTo(x + (k / 30 - .5) * r * 1.2, y - sample(i, k / 30 * .999) * r * .38);
    g.strokeStyle = on ? DARK : CREAM; g.lineWidth = 2.5; g.stroke();
  }

  // ---- the staff: one line per note of the scale, the same height for everyone

  staff(scene, lit) {
    const g = this.g, all = scene.scale.steps.length === 12;
    const left = scene.mode === 'play' ? 0 : scene.tray, small = scene.step < 17;
    for (let n = scene.low; n <= scene.high; n++) {
      if (!inScale(n, scene.scale, scene.root)) continue;
      const y = scene.yOf(n), root = ((n % 12) + 12) % 12 === scene.root;
      const sharp = all && noteName(n).includes('♯'), on = lit.get(n);
      g.beginPath(); g.moveTo(left, y); g.lineTo(scene.w - 52, y);
      g.strokeStyle = on || `rgba(255,241,214,${root ? .55 : sharp ? .1 : .24})`;
      g.lineWidth = on ? 3 : root ? 2.5 : 1.5; g.stroke();
      if (on || !sharp || !small) this.text(noteName(n), scene.w - 14, y, on || root ? 18 : 14, on || (sharp ? '#c9a48f' : CREAM), 'right', root || on ? 700 : 500);
    }
  }

  // ---- output

  // Lips that sing: drawn only while the talk box is on.
  lips(f, mouth, mix) {
    const g = this.g, col = color(3 - 3 * mouth.open);
    g.save(); g.globalAlpha = mix;
    g.beginPath(); f.lips.forEach(p => g.lineTo(p.x, p.y)); g.closePath();
    g.fillStyle = col; g.globalAlpha = mix * (.35 + .5 * mouth.open); g.fill(); g.globalAlpha = mix;
    g.strokeStyle = col; g.lineWidth = 5; g.stroke();
    const at = -Math.PI / 2;
    g.beginPath(); g.arc(f.x, f.y, f.r, at - Math.PI * mouth.open, at + Math.PI * mouth.open);
    g.strokeStyle = col; g.lineWidth = 7; g.stroke();
    g.restore();
  }

  // What the head is doing: rings for echo, a slanted mark for the bend, rays for the high octave.
  headSigns(f, { echo, bend, shine }, phase) {
    const g = this.g;
    for (let i = 1; i <= 4; i++) {
      const seen = Math.min(1, Math.max(0, echo * 4 - i + 1));
      if (!seen) break;
      g.globalAlpha = seen * (1 - i * .17);
      this.disc(f.x, f.y, f.r + i * 20, null, TEAL, 5);
    }
    if (Math.abs(bend) > .02) {
      const up = -Math.PI / 2, to = up + bend * .9, r = f.r + 10;
      g.globalAlpha = 1;
      g.beginPath(); g.arc(f.x, f.y, r, Math.min(up, to), Math.max(up, to)); g.strokeStyle = '#ffd14d'; g.lineWidth = 9; g.stroke();
      const semis = num(bend * 2, 1).replace('-', '−');
      this.text(`${bend > 0 ? '+' : ''}${semis}`, f.x + Math.cos(to) * (r + 34), f.y + Math.sin(to) * (r + 34), 22, '#ffd14d');
    }
    if (shine > .02) {
      g.globalAlpha = shine;
      for (let i = -3; i <= 3; i++) {
        const at = -Math.PI / 2 + i * .2, from = f.r + 14, to = from + 18 + 16 * shine * (1 + Math.sin(phase * 14 + i * 2));
        this.line({ x: f.x + Math.cos(at) * from, y: f.y + Math.sin(at) * from }, { x: f.x + Math.cos(at) * to, y: f.y + Math.sin(at) * to }, CREAM, 5);
      }
    }
    g.globalAlpha = 1;
  }

  nodded(f, ago) {
    if (ago > 350) return;
    this.g.globalAlpha = 1 - ago / 350;
    this.disc(f.x, f.y, f.r + 4 + ago * .08, null, '#ff5a36', 8);
    this.g.globalAlpha = 1;
  }

  // ---- harp

  beams(scene, now) {
    const g = this.g, top = scene.beamTop, bottom = scene.beamBottom, all = scene.beams(), tight = scene.w / all.length < 44;
    for (const { note, x } of all) {
      const ago = now - (scene.beamHits.get(note) ?? -1e9), hit = Math.exp(-Math.max(0, ago) / 420), root = ((note % 12) + 12) % 12 === scene.root;
      const amp = ago < 2600 ? 15 * hit * Math.sin(ago * .075) : 0, col = color(3 * (note - scene.low) / (scene.high - scene.low));
      const stroke = lw => { g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + amp * 2, (top + bottom) / 2, x, bottom); g.lineWidth = lw; g.stroke(); };
      g.strokeStyle = col;
      g.globalAlpha = .14 + .3 * hit; stroke(16);
      g.globalAlpha = .6 + .4 * hit; stroke(root ? 5 : 3);
      g.globalAlpha = 1;
      if (!tight || !noteName(note).includes('♯')) this.text(noteName(note), x, bottom + 16, hit > .3 || root ? 17 : 14, hit > .3 ? col : CREAM, 'center', root ? 700 : 500);
    }
  }

  // A dot going round: this gesture repeats, and here is where it is.
  repeat(x, y, r, phase) {
    if (phase === null) return;
    const at = phase * 2 * Math.PI - Math.PI / 2;
    this.disc(x, y, r, null, '#ff5a3688', 3);
    this.disc(x + Math.cos(at) * r, y + Math.sin(at) * r, 6, '#ff5a36', CREAM, 2);
  }

  face(f) {
    this.g.setLineDash([2, 12]);
    this.disc(f.x, f.y, f.r, null, CREAM, 4);
    this.g.setLineDash([]);
  }

  cable(from, f, phase, stroke, alpha = 1) {
    const g = this.g, a = Math.atan2(from.y - f.y, from.x - f.x);
    if (Math.hypot(from.x - f.x, from.y - f.y) < f.r) return;
    const end = { x: f.x + Math.cos(a) * f.r, y: f.y + Math.sin(a) * f.r };
    g.globalAlpha = .25 + .6 * alpha;
    g.beginPath(); g.moveTo(from.x, from.y);
    g.quadraticCurveTo((from.x + end.x) / 2, (from.y + end.y) / 2 + 40, end.x, end.y);
    g.strokeStyle = stroke; g.lineWidth = 3;
    g.setLineDash([10, 10]); g.lineDashOffset = -phase * 40; g.stroke(); g.setLineDash([]);
    this.disc(end.x, end.y, 6, stroke);
    g.globalAlpha = 1;
  }

  wire(a, b) {
    this.line(a, b, DARK, 9); this.line(a, b, TEAL, 4);
  }

  link(s, m, glow, phase) {
    const g = this.g;
    g.globalAlpha = .35 + .65 * glow;
    g.setLineDash([3, 9]); g.lineDashOffset = -phase * 30;
    this.line(s, m, color(s.morph), 4);
    g.setLineDash([]); g.globalAlpha = 1;
  }

  // ---- strings

  string(scene, s, phase, { held = [], glow = 1, hot = false, label = 1, loop = null } = {}) {
    const [a, b] = scene.ends(s), closing = scene.closing(s), col = color(s.morph, closing ? .4 : 1);
    const cycles = Math.max(1.5, s.half / 38 * 2 ** ((s.note - scene.centre) / 24));
    const amp = (8 + 20 * scene.level(s)) * (.12 + .88 * glow), mid = held.includes('mid');

    if (held.includes(0) || held.includes(1)) this.dial(s, held.includes(1) ? 0 : Math.PI);
    this.wave(a, b, s.morph, cycles, amp, phase, [[DARK + '99', 11], [col, glow > .5 ? 5 : 3.5]]);
    [a, b].forEach((p, i) => this.disc(p.x, p.y, (held.includes(i) ? 16 : 11) * this.k, held.includes(i) ? CREAM : col, DARK));
    this.disc(s.x, s.y, (mid ? 24 : 18) * this.k, mid ? CREAM : col, hot ? CREAM : DARK, 4);
    this.disc(s.x, s.y, 5, DARK);
    this.repeat(s.x, s.y, 38, loop);
    const tone = scene.tone(s);
    if (tone < .995) {                            // the wrist filter: a ring that empties as it closes
      const g = this.g, r = mid ? 33 : 27, at = -Math.PI / 2;
      g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.strokeStyle = DARK; g.lineWidth = 8; g.stroke();
      g.beginPath(); g.arc(s.x, s.y, r, at, at + Math.sign(s.twist || 1) * -2 * Math.PI * Math.max(.02, tone), s.twist >= 0);
      g.strokeStyle = CREAM; g.lineWidth = 2 + 4 * s.spread; g.stroke();
    }
    if (!label) return;

    // When the string stands up, the label moves beside its centre.
    const steep = Math.abs(Math.sin(s.angle)) > .35, big = mid || hot || held.length || label === 2;
    const tx = steep ? s.x + (s.x > 280 ? -1 : 1) * (big ? 130 : 48) : s.x;
    const up = s.y > 150, gap = 30 + (big ? 48 : 12);
    const ty = steep ? s.y - (big ? 14 : 0) : up ? s.y - gap : s.y + gap - (big ? 22 : 0);
    if (mid && s.x < scene.tray * .8) return this.text(t('stage.remove'), scene.tray + 8, s.y - 48, 20, CREAM, 'left');
    if (closing) return this.text(t('stage.remove'), tx, ty, 20);
    if (!big) return this.text(noteName(s.target), tx, ty, 20, col);
    const cents = Math.round((s.note - s.target) * 100), wah = tone < .995 ? `, ${t('stage.filter', { n: Math.round(tone * 100) })}` : '';
    this.text(noteName(s.target) + (Math.abs(cents) > 2 ? ` ${cents > 0 ? '+' : '−'}${Math.abs(cents)}` : ''), tx, ty, 42, col);
    this.text(`${num(scene.hz(s), 1)} Hz, ${t(`wave.${WAVES[Math.round(s.morph)].id}`).toLowerCase()}${wah}`, tx, ty + 32, 16, CREAM, 'center', 500);
  }

  // The four waveforms sit where the held end must point to select them.
  dial(s, side) {
    const g = this.g, r = Math.max(110, s.half + 50), from = s.baseAngle + side;
    g.beginPath(); g.arc(s.x, s.y, r, from, from + 3 * TURN);
    g.strokeStyle = CREAM + '88'; g.lineWidth = 3; g.stroke();
    WAVES.forEach((_, i) => {
      const a = from + i * TURN;
      this.icon(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 25, i, Math.round(s.morph) === i);
    });
  }

  // A theremin voice: a short string at the fingers and the path it has just sung.
  lead(scene, l, phase, now) {
    const g = this.g, fade = l.by ? 1 : Math.max(0, 1 - (now - l.gone) / 700);
    for (let i = 1; i < l.trail.length; i++) {
      g.globalAlpha = fade * (1 - (now - l.trail[i].t) / 900) * .8;
      this.line(l.trail[i - 1], l.trail[i], color(l.morph), 6);
    }
    g.globalAlpha = fade;
    this.string(scene, l, phase, { held: l.by ? ['mid'] : [], label: 2 });
    g.globalAlpha = 1;
  }

  // The share of an arm's turn covered by a wave of this many cents.
  static swayShare(cents) { return cents / FILTER_CENTS; }

  // ---- modules

  symbol(id, x, y, r, phase) {
    const g = this.g; g.beginPath();
    if (id === 'highpass') { g.moveTo(x + r, y - r * .3); g.lineTo(x, y - r * .3); g.quadraticCurveTo(x - r * .3, y - r, x - r * .45, y); g.lineTo(x - r * .8, y + r * .7); }
    if (id === 'bandpass') { g.moveTo(x - r, y + r * .6); g.quadraticCurveTo(x - r * .2, y + r * .4, x, y - r * .8); g.quadraticCurveTo(x + r * .2, y + r * .4, x + r, y + r * .6); }
    if (id === 'envelope') { g.moveTo(x - r, y + r * .6); g.lineTo(x - r * .5, y - r * .7); g.quadraticCurveTo(x - r * .1, y + r * .5, x + r, y + r * .6); }
    if (id === 'wave') { g.moveTo(x - r, y); g.quadraticCurveTo(x - r * .5, y - r * 1.5, x, y); g.quadraticCurveTo(x + r * .5, y + r * 1.5, x + r, y); }
    if (id === 'lowpass') { g.moveTo(x - r, y - r * .3); g.lineTo(x, y - r * .3); g.quadraticCurveTo(x + r * .3, y - r, x + r * .45, y); g.lineTo(x + r * .8, y + r * .7); }
    if (id === 'vibrato') for (let k = 0; k <= 30; k++) g.lineTo(x + (k / 15 - 1) * r, y + Math.sin(k / 30 * 6.28 * 2) * r * .45);
    if (id === 'pulse') for (const [u, h] of [[-.8, .5], [-.27, .9], [.27, .5], [.8, .9]]) { g.moveTo(x + u * r, y + r * .6); g.lineTo(x + u * r, y + r * (.6 - h * 1.3)); }
    if (id === 'drums') { g.ellipse(x, y - r * .35, r * .9, r * .38, 0, 0, 7); g.moveTo(x - r * .9, y - r * .35); g.lineTo(x - r * .9, y + r * .45); g.ellipse(x, y + r * .45, r * .9, r * .38, 0, Math.PI, 0, true); g.lineTo(x + r * .9, y - r * .35); }
    if (id === 'echo') for (const k of [.35, .75, 1.15]) { g.moveTo(x - r * .6 + Math.cos(-.8) * r * k, y + Math.sin(-.8) * r * k); g.arc(x - r * .6, y, r * k, -.8, .8); }
    g.strokeStyle = DARK; g.lineWidth = 3.5; g.stroke();
  }

  // "sway" is how far a wave is moving this filter now, as a share of its arm's turn.
  module(scene, m, { held = [], hot = false, links = 0, sway = null, loop = null, thud = 0 }) {
    const body = BODY * scene.size;
    const g = this.g, on = held.length > 0, r = m.docked ? Math.min(scene.small ? 19 : 28, scene.slotGap * (scene.small ? .42 : .33)) : body;
    if (!m.docked) {
      if (on && !m.solo) {                        // what it can reach, while it is moved
        g.setLineDash([4, 14]); this.disc(m.x, m.y, scene.reach, TEAL + '14', TEAL + '99', 2.5); g.setLineDash([]);
      }
      const tip = scene.armTip(m), start = ARC_START;
      g.beginPath(); g.arc(m.x, m.y, body + 9, start, start + ARC); g.strokeStyle = DARK + 'aa'; g.lineWidth = 7; g.stroke();
      g.beginPath(); g.arc(m.x, m.y, body + 9, start, start + Math.max(.02, m.a) * ARC); g.strokeStyle = TEAL; g.lineWidth = 5; g.stroke();
      this.line(m, tip, DARK, 9); this.line(m, tip, TEAL, 5);
      if (sway !== null) {
        const at = start + Math.min(1, Math.max(0, m.a + sway)) * ARC;
        this.line({ x: m.x + Math.cos(at) * (body + 2), y: m.y + Math.sin(at) * (body + 2) }, { x: m.x + Math.cos(at) * (body + 24), y: m.y + Math.sin(at) * (body + 24) }, '#ffd14d', 7);
      }
      this.disc(tip.x, tip.y, held.includes('arm') ? 16 : 12, held.includes('arm') ? CREAM : TEAL, DARK);
    }
    if (thud > .03) { g.globalAlpha = thud; this.disc(m.x, m.y, body + 12 + 16 * (1 - thud), null, '#ffd14d', 7); g.globalAlpha = 1; }
    this.repeat(m.x, m.y, body + 18, loop);
    this.disc(m.x, m.y, r, held.includes('mid') ? CREAM : TEAL, hot ? CREAM : DARK, 4);
    this.symbol(m.id, m.x, m.y, r * .5);
    if (m.docked) return scene.small || this.text(t(`module.${m.id}`), m.x, m.y + r + 11, 13, CREAM, 'center', 500);
    const v = m.label(m.values(m.a, m.b));
    const name = t(`module.${m.id}`), label = on || hot ? `${name}, ${v}` : name;
    g.font = `700 ${Math.max(11, 16 * this.k)}px "Familjen Grotesk", system-ui, sans-serif`;
    const half = g.measureText(label).width / 2 + 6;     // keep the name on the screen
    this.text(label, Math.max(half, Math.min(scene.w - half, m.x)), m.y + body + 27, 16, links || on ? CREAM : '#d9b8a4');
    if (on && !links && !m.solo) this.text(t('stage.closer'), m.x, m.y + body + 48, 15, CREAM, 'center', 500);
  }

  tray(scene, dropping) {
    const g = this.g;
    g.fillStyle = dropping ? '#ff5a36aa' : '#2a141099';
    g.beginPath(); const y0 = scene.slotY(scene.modules[0]), y1 = scene.slotY(scene.modules.at(-1));
    if (scene.small) g.roundRect(3, y0 - scene.slotGap / 2 - 2, scene.tray - 6, scene.slotGap * scene.rows + 4, 18);
    else g.roundRect(10, y0 - 40, scene.tray - 20, y1 - y0 + 90, 26); g.fill();
  }

  // ---- hands

  draft(d) {
    if (d.string) return;
    this.g.setLineDash([3, 11]); this.line(d.a, d.b, CREAM, 5); this.g.setLineDash([]);
  }

  waiting(p, now) {
    const g = this.g, t = Math.min(1, (now - p.t) / HOLD_MS);
    if (t < .15) return;
    g.beginPath(); g.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + t * 2 * Math.PI);
    g.strokeStyle = color(0); g.lineWidth = 6; g.stroke();
  }

  hand(t, hot, ink = CREAM) {
    const g = this.g;
    g.strokeStyle = ink + (ink === CREAM ? '70' : 'c0'); g.lineWidth = 2;
    for (const line of BONES) {
      g.beginPath(); line.forEach(i => g.lineTo(t.pts[i].x, t.pts[i].y)); g.stroke();
    }
    if (t.down) this.disc(t.x, t.y, 13, '#ff5a36', CREAM);
    else {
      this.disc(t.pts[4].x, t.pts[4].y, 6, ink); this.disc(t.pts[8].x, t.pts[8].y, 6, ink);
      this.disc(t.x, t.y, hot ? 28 : 5, hot ? null : '#ff5a36', CREAM, hot ? 3 : 2);
    }
  }
}
