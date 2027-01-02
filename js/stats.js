// Anonymous usage statistics. Copy this file into an app; it has no dependencies.
//
//   const stats = createStats({ app: 'filo-filo', version: '1.0', url: 'https://…/session' });
//   stats.start();             the player has started
//
// Three ways to say what was used; the service accepts new names without changes:
//   stats.count('preset:bass');                          now, once (or: stats.count('amount:notes', 12))
//   stats.watch('gesture:mouth', () => mouth.open > .5); each time this becomes true
//   stats.follow('mode', () => scene.mode);              each new value, as "mode:harp"
// Any element with data-stat="name" is counted when clicked.
// Names: small letters, digits and : _ - up to 40 characters.
//
//   stats.during('seconds', () => scene.mode);           time spent on each value, as "seconds:harp"
//
// What leaves the device: app, version, type of system, browser, device and language, the site the
// visitor came from (or the ?fr= tag of the link), seconds of use, the clock's distance from UTC
// (for the local hour, and to tell if the place is believable), the list of features used and
// how many seconds after the start each was first used.
// Who opens the page without starting is counted too, as a visit. The id is made up when the page opens and is never stored, so visits cannot be linked.
// Nothing here can break or slow the app: no reply is awaited and every failure is ignored.
// Sent soon after opening and soon after starting, not only on leaving: phones may close a page without a word.
const EVERY_MS = 5 * 60 * 1000, OPENED_MS = 5000, STARTED_MS = 8000, LOOK_MS = 400;

// An iPad says it is a Mac, but no Mac has a touch screen.
export function platformOf(agent, touches = 0) {
  return /android/i.test(agent) ? 'android' : /iphone|ipad/i.test(agent) || (/mac/i.test(agent) && touches > 1) ? 'ios' : /mac/i.test(agent) ? 'mac'
    : /windows/i.test(agent) ? 'windows' : /linux|x11/i.test(agent) ? 'linux' : 'other';
}

export function deviceOf(agent, touches = 0) {
  const system = platformOf(agent, touches);
  if (system === 'android') return /mobile/i.test(agent) ? 'phone' : 'tablet';
  return system === 'ios' ? (/iphone/i.test(agent) ? 'phone' : 'tablet') : 'computer';
}
export function browserOf(agent) {
  for (const [name, test] of [['desktop-app', /electron/i], ['in-app', /instagram|fban|fbav|tiktok|musical_ly|; wv\)/i], ['edge', /edg/i], ['opera', /opr\//i],
    ['samsung', /samsungbrowser/i], ['firefox', /firefox|fxios/i], ['chrome', /chrome|crios/i], ['safari', /safari/i]]) if (test.test(agent)) return name;
  return 'other';
}
// Only the name of the site, never the full address.
export function sourceOf(search, referrer, here) {
  const params = new URLSearchParams(search);
  // 'da' is the old name: links already shared still carry it.
  const tag = (params.get('fr') || params.get('da') || '').toLowerCase();
  if (/^[a-z0-9][a-z0-9-]{0,29}$/.test(tag)) return tag;
  try { const { hostname } = new URL(referrer); return hostname === here ? '' : hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function createStats({ app, version, url }) {
  const key = `${app}-stats`, used = {}, first = {}, id = globalThis.crypto?.randomUUID?.();
  let on = true, begun = false, active = 0, since = null, sent = '';
  try { on = localStorage.getItem(key) !== 'off'; } catch { /* no storage: use the default */ }
  const refused = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const available = !!url && !!id && !refused;

  const agent = navigator.userAgent, touches = navigator.maxTouchPoints || 0;
  const about = {
    app, version, platform: platformOf(agent, touches), device: deviceOf(agent, touches), browser: browserOf(agent),
    lang: (navigator.language || '').slice(0, 2).toLowerCase(), source: sourceOf(location.search, document.referrer, location.hostname),
  };

  const seconds = () => Math.round((active + (since === null ? 0 : performance.now() - since)) / 1000);
  const watched = [];
  const pause = () => { if (since !== null) { active += performance.now() - since; since = null; } };
  const resume = () => { if (begun && since === null && document.visibilityState === 'visible') since = performance.now(); };

  function send() {
    if (!available || !on || (begun && seconds() < 5)) return;
    const to = begun ? url : url.replace(/session$/, 'visit');
    const body = JSON.stringify({ id, ...about, seconds: seconds(), offset: -new Date().getTimezoneOffset(), used, first });
    if (body === sent) return;
    sent = body;
    try { if (!navigator.sendBeacon(to, body)) fetch(to, { method: 'POST', body, keepalive: true, mode: 'no-cors' }).catch(() => {}); } catch { /* offline: never mind */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { pause(); send(); } else resume();
  });
  addEventListener('pagehide', () => { pause(); send(); });
  setInterval(send, EVERY_MS);
  setTimeout(send, OPENED_MS);

  const count = (feature, times = 1) => {
    if (!available || !on || !(times > 0)) return;
    if (!(feature in used) && begun) first[feature] = seconds();
    used[feature] = Math.min(99999, (used[feature] || 0) + times);
  };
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
    start() { if (!begun) setTimeout(send, STARTED_MS); begun = true; resume(); },
    stop() { pause(); send(); },
    count,
    watch(feature, test) {
      let was = false;
      watched.push(() => { const is = !!test(); if (is && !was) count(feature); was = is; });
    },
    // null: no time counted now.
    during(prefix, read) {
      let was = performance.now(), part = {};
      watched.push(() => {
        const now = performance.now(), raw = read(), value = String(raw).toLowerCase(), d = Math.min(now - was, LOOK_MS * 3);
        was = now;
        if (raw === null) return;
        part[value] = (part[value] || 0) + d;
        if (part[value] >= 1000) { count(`${prefix}:${value}`, Math.floor(part[value] / 1000)); part[value] %= 1000; }
      });
    },
    follow(prefix, read) {
      let was;
      watched.push(() => { const is = read(); if (is !== was && is !== null && is !== undefined) count(`${prefix}:${String(is).toLowerCase()}`); was = is; });
    },
  };
}
