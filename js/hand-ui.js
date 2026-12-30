// Lets a pinching hand press ordinary HTML buttons. Buttons with data-no-hand are skipped.
const REACH = 28;       // a hand is less precise than a mouse
const REPEAT_MS = 180;  // one pinch, one click, even if tracking flickers
const AIM_MS = 130;     // closing the fingers moves the point: use where it was just before

export class HandUI {
  constructor() { this.state = new Map(); this.lastClick = 0; }

  target(p, panel) {
    let best = null;
    // With a panel open, only that panel can be pressed.
    for (const el of document.querySelectorAll(panel ? `#${panel} button, #${panel}Btn` : 'button:not([data-no-hand])')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const d = Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom));
      if (d < REACH && (!best || d < best.d)) best = { el, d };
    }
    return best?.el;
  }

  // Returns the hands left for the stage. "busy" hands are already holding something.
  update(hands, busy, now = performance.now()) {
    const panel = document.body.dataset.panel;
    const next = new Map(), hovered = new Set(), free = [];
    for (const p of hands) {
      const was = this.state.get(p.id) || { open: false, captured: false, aims: [] };
      const st = { open: was.open || !p.down, captured: was.captured && p.down, down: p.down, aims: was.aims };
      next.set(p.id, st);
      if (busy(p.id)) { st.aims = []; free.push(p); continue; }
      const here = this.target(p, panel);
      if (!st.captured && here) hovered.add(here);
      const pressed = p.down && !was.down;
      if (pressed) {
        const before = st.aims.findLast(a => a.t <= now - AIM_MS);
        const el = before?.el && document.contains(before.el) && before.el.getBoundingClientRect().width ? before.el : here;
        if (el || panel) {
          st.captured = true;
          // A hand must have been seen open first, so a tracking dropout never clicks twice.
          if (el && was.open && now - this.lastClick > REPEAT_MS) {
            this.lastClick = now;
            el.click();
            el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 220);
          }
        }
      }
      st.aims.push({ t: now, el: here });
      while (st.aims.length > 2 && now - st.aims[1].t > 400) st.aims.shift();
      if (!st.captured && !panel) free.push(p);
    }
    document.querySelectorAll('.over').forEach(el => hovered.has(el) || el.classList.remove('over'));
    hovered.forEach(el => el.classList.add('over'));
    this.state = next;
    return free;
  }
}
