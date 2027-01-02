// The scene kept on this device, so that it is there again at the next visit.
// Two places: the scene on stage, and the one put aside when a link or "start empty" takes its place.
// No DOM: the storage is handed in, so it can be tested alone.
import { snapshot, restore, isScene } from './share.js';

const NOW = 'filo-scene';          // { d: scene data, link: true while it is still just what a link brought }
const ASIDE = 'filo-scene-kept';   // scene data

const isEmpty = d => !d.s.length && !d.m.length;
// The round moves through the chords by itself: that alone is not a change made by the player.
const shape = d => JSON.stringify({ ...d, k: d.k.map((v, i) => (i === 7 ? 0 : v)) });

export function createSaves(storage) {
  // Storage may be missing, full or holding rubbish: none of it may stop the app.
  const read = key => { try { return JSON.parse(storage().getItem(key)); } catch { return null; } };
  const write = (key, value) => {
    try { if (value) storage().setItem(key, JSON.stringify(value)); else storage().removeItem(key); return true; } catch { return false; }
  };
  const now = () => { const r = read(NOW); return isScene(r?.d) && !isEmpty(r.d) ? r : null; };
  const aside = () => { const d = read(ASIDE); return isScene(d) && !isEmpty(d) ? d : null; };
  const store = (scene, link = false) => {
    const d = snapshot(scene);
    write(NOW, isEmpty(d) ? null : { d, link });
  };
  // Put the scene on stage aside, unless it is only what a link brought: that one still has its link.
  // True only if it really is aside: a full storage refuses.
  const keep = () => {
    const r = now();
    return !!r && !r.link && write(ASIDE, r.d);
  };
  const mine = () => { const r = now(); return !!r && !r.link; };

  return {
    get has() { return !!now(); },
    get kept() { return !!aside(); },
    save(scene) {
      const old = now(), d = snapshot(scene);
      if (old && shape(old.d) === shape(d)) return;
      write(NOW, isEmpty(d) ? null : { d, link: false });
    },
    // True when a saved scene is now on stage.
    resume(scene) {
      const r = now();
      if (!r) return false;
      restore(scene, r.d);
      store(scene, r.link);          // another screen rounds positions differently: compare with these
      return true;
    },
    // A scene from a link has just been put on stage.
    received: scene => store(scene, true),
    // The stage still holds just what a link brought. Asked before the window changes size, which moves
    // things around: that alone must not make the scene the player's own.
    untouched(scene) {
      const r = now();
      return !!r?.link && shape(r.d) === shape(snapshot(scene));
    },
    keep,
    // "Start empty": nothing is thrown away.
    setAside() { if (keep() || !mine()) write(NOW, null); },
    // Bring back the scene put aside; what was on stage takes its place.
    swap(scene) {
      const d = aside();
      if (!d) return false;
      if (!keep()) {
        if (mine()) return false;        // nowhere to put it: better not to swap than to lose it
        write(ASIDE, null);
      }
      restore(scene, d);
      store(scene);
      return true;
    },
  };
}
