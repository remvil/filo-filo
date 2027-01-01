// Lets a pinching hand press ordinary HTML buttons. Buttons with data-no-hand are skipped.
const REACH = 28;       // a hand is less precise than a mouse
const BAR_REACH = 8;    // but outside the menu, only a pinch right on a button counts
const HOLD_MS = 550;    // and it has to be held, still, so passing hands press nothing
const STILL = 40;
const REPEAT_MS = 180;  // one pinch, one click, even if tracking flickers
const AIM_MS = 130;     // closing the fingers moves the point: use where it was just before

function flash(el) { el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 220); }

export class HandUI {
  constructor() { this.state = new Map(); this.lastClick = 0; this.by = null; }   // by: the hand pressing a button right now

  press(el, id) { this.by = id; el.click(); this.by = null; }

  target(p, panel) {
    let best = null;
    // With a panel open, only that panel can be pressed.
    for (const el of document.querySelectorAll(panel ? `#${panel} button:not([data-no-hand]), #${panel}Btn` : 'button:not([data-no-hand])')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const d = Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom));
      if (d < (panel ? REACH : BAR_REACH) && (!best || d < best.d)) best = { el, d };
    }
    return best?.el;
  }

  // Returns the hands left for the stage. "busy" hands are already holding something.
  update(hands, busy, now = performance.now()) {
    const panel = document.body.dataset.panel;
    const next = new Map(), hovered = new Set(), waiting = new Set(), free = [];
    for (const p of hands) {
      const was = this.state.get(p.id) || { open: false, captured: false, aims: [], wait: null };
      const st = { open: was.open || !p.down, captured: was.captured && p.down, down: p.down, aims: was.aims, wait: p.down ? was.wait : null };
      next.set(p.id, st);
      if (busy(p.id)) { st.aims = []; free.push(p); continue; }
      const here = this.target(p, panel);
      if (!st.captured && here) hovered.add(here);
      const pressed = p.down && !was.down;
      if (pressed) {
        const before = st.aims.findLast(a => a.t <= now - AIM_MS);
        const el = before?.el && document.contains(before.el) && before.el.getBoundingClientRect().width ? before.el : here;
        if (el && !panel) {
          if (was.open) st.wait = { el, t: now, x: p.x, y: p.y };
          st.captured = true;
        } else if (el || panel) {
          st.captured = true;
          // A hand must have been seen open first, so a tracking dropout never clicks twice.
          if (el && was.open && now - this.lastClick > REPEAT_MS) {
            this.lastClick = now;
            this.press(el, p.id);
            flash(el);
          }
        }
      }
      if (st.wait) {
        const { el: button, t, x, y } = st.wait, done = (now - t) / (Number(button.dataset.hold) || HOLD_MS);
        if (Math.hypot(p.x - x, p.y - y) > STILL) {           // it was a gesture, not a press: give the hand back
          st.wait = null; st.captured = false;
          free.push(p);
        } else if (done >= 1) { st.wait = null; this.press(button, p.id); flash(button); }
        else { button.style.setProperty('--hold', `${Math.round(done * 100)}%`); waiting.add(button); }
      }
      st.aims.push({ t: now, el: here });
      while (st.aims.length > 2 && now - st.aims[1].t > 400) st.aims.shift();
      if (!st.captured && !panel && !free.includes(p)) free.push(p);
    }
    document.querySelectorAll('.over').forEach(el => hovered.has(el) || el.classList.remove('over'));
    hovered.forEach(el => el.classList.add('over'));
    document.querySelectorAll('.waiting').forEach(el => waiting.has(el) || el.classList.remove('waiting'));
    waiting.forEach(el => el.classList.add('waiting'));
    this.state = next;
    return free;
  }
}
