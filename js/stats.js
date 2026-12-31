// Anonymous usage statistics. Copy this file into an app; it has no dependencies.
//
//   const stats = createStats({ app: 'filo-filo', version: '1.0', url: 'https://…/session' });
//   stats.start();             the player has started
//
// Three ways to say what was used; the service accepts new names without changes:
//   stats.count('preset:bass');                          now, once
//   stats.watch('gesture:mouth', () => mouth.open > .5); each time this becomes true
//   stats.follow('mode', () => scene.mode);              each new value, as "mode:harp"
// Any element with data-stat="name" is counted when clicked.
// Names: small letters, digits and : _ - up to 40 characters.
//
// What leaves the device: app, version, type of system, seconds of use, the clock's distance
// from UTC (to tell if the place is believable), and the list of features used. The id is made up when the page opens and is never stored, so visits cannot be linked.
// Nothing here can break or slow the app: no reply is awaited and every failure is ignored.
const EVERY_MS = 5 * 60 * 1000, LOOK_MS = 400;

export function platformOf(agent) {
  return /android/i.test(agent) ? 'android' : /iphone|ipad/i.test(agent) ? 'ios' : /mac/i.test(agent) ? 'mac'
    : /windows/i.test(agent) ? 'windows' : /linux|x11/i.test(agent) ? 'linux' : 'other';
}

export function createStats({ app, version, url }) {
  const key = `${app}-stats`, used = {}, id = globalThis.crypto?.randomUUID?.();
  let on = true, begun = false, active = 0, since = null, sent = '';
  try { on = localStorage.getItem(key) !== 'off'; } catch { /* no storage: use the default */ }
  const refused = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const available = !!url && !!id && !refused;

  const seconds = () => Math.round((active + (since === null ? 0 : performance.now() - since)) / 1000);
  const watched = [];
  const pause = () => { if (since !== null) { active += performance.now() - since; since = null; } };
  const resume = () => { if (begun && since === null && document.visibilityState === 'visible') since = performance.now(); };

  function send() {
    if (!available || !on || !begun || seconds() < 5) return;
    const body = JSON.stringify({ id, app, version, platform: platformOf(navigator.userAgent), seconds: seconds(), offset: -new Date().getTimezoneOffset(), used });
    if (body === sent) return;
    sent = body;
    try { if (!navigator.sendBeacon(url, body)) fetch(url, { method: 'POST', body, keepalive: true, mode: 'no-cors' }).catch(() => {}); } catch { /* offline: never mind */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { pause(); send(); } else resume();
  });
  addEventListener('pagehide', () => { pause(); send(); });
  setInterval(send, EVERY_MS);

  const count = feature => { if (available && on) used[feature] = Math.min(9999, (used[feature] || 0) + 1); };
  // An app's test may fail while it is loading or closing: that is not worth an error.
  const look = () => { if (since !== null && on) for (const w of watched) try { w(); } catch { /* try again later */ } };
  if (available) {
    setInterval(look, LOOK_MS);
    document.addEventListener('click', e => { const el = e.target.closest?.('[data-stat]'); if (el && begun) count(el.dataset.stat); }, true);
  }

  return {
    available,
    get on() { return available && on; },
    set(value) {
      on = value;
      try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* not remembered */ }
    },
    start() { begun = true; resume(); },
    stop() { pause(); send(); },
    count,
    watch(feature, test) {
      let was = false;
      watched.push(() => { const is = !!test(); if (is && !was) count(feature); was = is; });
    },
    follow(prefix, read) {
      let was;
      watched.push(() => { const is = read(); if (is !== was && is !== null && is !== undefined) count(`${prefix}:${String(is).toLowerCase()}`); was = is; });
    },
  };
}
