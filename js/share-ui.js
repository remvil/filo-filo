// The share button in the menu, and the scene that arrives with a link.
import { sceneLink, sceneIn, restore } from './share.js';
import { t } from './i18n.js';

const $ = id => document.getElementById(id);
const byTouch = matchMedia('(pointer:coarse)').matches;

export function setupShare(scene, { playing, onBefore, onLoad, onWaiting, onPaste }) {
  const button = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
  button.id = 'share';
  button.append(name, about);
  $('patches').append(button);

  let state = '', link = '', timer = 0, waiting = sceneIn(location.hash);
  function paint() {
    name.textContent = t('share.name');
    about.textContent = state === 'link' ? link : t(state ? `share.${state}` : 'share.about');
    $('sharedNote').textContent = t('share.waiting');
    $('sharedNote').hidden = !waiting;
  }
  function tell(next, lasts = 3000) {
    state = next; clearTimeout(timer);
    if (lasts) timer = setTimeout(() => { state = ''; paint(); }, lasts);
    paint();
  }

  button.onclick = async () => {
    if (!scene.strings.length && scene.modules.every(m => m.docked)) return tell('empty');
    link = sceneLink(scene, location.origin + location.pathname);
    try {
      if (byTouch && navigator.share) { await navigator.share({ title: 'Filo Filo', url: link }); return tell(''); }
      await navigator.clipboard.writeText(link);
      tell('copied');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      // A pinch in the air is not a click for the browser: it asks for a real one.
      if (navigator.clipboard) tell('tap', 12000);
      else tell('link', 0);
    }
  };

  // Take the scene out of the address, so that reloading does not bring it back over later changes.
  function open() {
    if (!waiting) return;
    onBefore();
    restore(scene, waiting);
    waiting = null;
    onLoad();
    paint();
  }
  const forget = () => { if (sceneIn(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); };
  // A link pasted in the tab where Filo is already open.
  addEventListener('hashchange', () => {
    const next = sceneIn(location.hash);
    if (!next) return;
    waiting = next;
    if (playing()) { forget(); onPaste(); open(); } else { paint(); onWaiting(); }
  });

  paint();
  return { get waiting() { return !!waiting; }, forget, open, relabel: paint };
}
