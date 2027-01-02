// The panel of a room: join, who is there, the delay, chat, video, a click to compare by ear.
import { SEND_MS, roomIn, newCode, stateOf, guestScene, guestFace, bestOffset, sample, median, cleanLine, LINE } from './room.js';
import { Audio } from './audio.js';
import { createVideo } from './room-video.js';
import { drawGuests, inkOf } from './room-draw.js';
import { SCALES } from './scales.js';
import { t } from './i18n.js';

// Where the rooms server is. The test copy of the app is served by the server itself.
const SERVER = location.hostname === 'remvil.github.io' ? 'wss://filo-filo-rooms.remvil-apps.workers.dev' : location.origin.replace(/^http/, 'ws');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function setupRoom(scene, { audio, start, retuned, camera }) {
  let code = roomIn(location.hash), socket = null, me = 0, host = 0, t0 = 0, offset = 0, note = '';
  let sent = '', sentAt = 0, tuned = '', echoAt = 0, pingAt = 0, originAt = 0, click = false;
  const players = new Map(), samples = [];           // id -> { name, delays, state, engine }
  let closed = false;                                // folded away, to leave the stage free
  let sharing = false, showing = false;              // my camera goes to the others only when I say so

  const make = (tag, props = {}, ...inside) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...inside);
    return el;
  };
  const title = make('button', { type: 'button' }), name = make('input', { maxLength: 16, autocomplete: 'nickname' });
  const go = make('button', { type: 'button' }), link = make('button', { type: 'button' }), beat = make('button', { type: 'button' }), out = make('button', { type: 'button' });
  const toast = make('div', { id: 'roomToast', role: 'status', hidden: true });
  const cam = make('button', { type: 'button' }), videos = make('div', { id: 'roomVideos' });
  const list = make('ul', { id: 'roomWho' }), info = make('p', { role: 'status' });
  // The chat lives only on the screens of who is there: nothing is kept.
  const talk = make('ul', { id: 'roomTalk' }), words = make('input', { maxLength: LINE, autocomplete: 'off', enterKeyHint: 'send' }), post = make('button', { type: 'submit' });
  const form = make('form', {}, words, post);
  let unread = 0, postedAt = 0;
  const box = make('section', { id: 'room' }, title, name, go, list, info, talk, form, link, beat, cam, out);
  document.head.append(make('style', { textContent: '#roomVideos{position:fixed;z-index:3;right:8px;bottom:130px;display:flex;flex-direction:column;gap:6px;pointer-events:none}#roomVideos figure{margin:0;width:200px;border:3px solid;border-radius:14px;overflow:hidden;background:#2a1410}#roomVideos video{display:block;width:100%;transform:scaleX(-1)}#roomVideos figcaption{padding:2px 8px;font:700 13px system-ui;color:#fff1d6}@media(max-width:600px){#roomVideos figure{width:108px}}#room{position:fixed;z-index:4;top:84px;right:8px;width:210px;display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:16px;background:#2a1410e8;color:#fff1d6;font-size:14px}#room ul{margin:0;padding:0;list-style:none}#room p{margin:0}#room button,#room input{min-height:38px;font-size:14px;padding:0 10px}#room [hidden]{display:none}#room{max-height:calc(100% - 180px);overflow-y:auto}#roomTalk{max-height:150px;min-height:0;overflow-y:auto;flex:none;overflow-wrap:anywhere;user-select:text}#roomTalk:empty{display:none}#room form{display:flex;gap:4px}#room form input{flex:1;min-width:0;font-size:16px}#room li button{min-height:26px;font-size:12px;padding:0 8px;margin-left:6px}#roomWho span{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}#roomToast{position:fixed;z-index:5;left:50%;top:calc(92px + env(safe-area-inset-top));transform:translateX(-50%);padding:12px 20px;border-radius:24px;background:#fff1d6;color:#2a1410;font-weight:700;width:max-content;max-width:80vw;pointer-events:none}#room.closed{width:auto}#room.closed>:not(:first-child){display:none}' }));
  // Still a trial: on the public site the panel is there only for who asks for it (?stanze, or a room link).
  if (location.hostname !== 'remvil.github.io' || code || new URLSearchParams(location.search).has('stanze')) document.body.append(box, toast, videos);
  try { name.value = localStorage.getItem('filo-nickname') || ''; } catch { /* no storage */ }

  // Who comes and goes, said where it is seen even with the panel folded.
  let toastEnd;
  function flash(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastEnd);
    toastEnd = setTimeout(() => { toast.hidden = true; }, 5000);
  }
  function say(who, ink, text) {
    const head = make('span', { textContent: `${who}: ` });
    head.style.cssText = `font-weight:700;color:${ink}`;
    talk.append(make('li', {}, head, text));
    while (talk.children.length > 50) talk.firstChild.remove();
    talk.scrollTop = talk.scrollHeight;
  }
  function tell(key, who) {
    flash(t(key, { name: who }));
    const engine = audio();
    if (engine?.ctx.state === 'running') engine.thump(engine.ctx.currentTime, { from: 660, to: 880, level: 0.2, decay: 0.08 });
  }

  function paint() {
    const inside = !!socket && !!me;
    const worst = Math.max(...[...players.values()].map(p => median(p.delays) ?? -1), -1);
    title.textContent = `${closed ? '▸' : '▾'} ${t('room.title')}${closed && unread ? ` (${unread})` : ''}${closed && worst >= 0 ? ` · ${Math.round(worst)} ms` : ''}`;
    title.setAttribute('aria-expanded', !closed);
    box.classList.toggle('closed', closed);
    name.placeholder = t('room.nickname'); name.hidden = inside;
    go.textContent = t(code ? 'room.join' : 'room.create'); go.hidden = inside;
    link.textContent = t('room.copy'); link.hidden = beat.hidden = cam.hidden = out.hidden = list.hidden = talk.hidden = form.hidden = !inside;
    words.placeholder = t('room.message'); post.textContent = t('room.send');
    cam.textContent = t(sharing ? 'room.camOn' : 'room.camOff');
    beat.textContent = t(click ? 'room.clickOff' : 'room.clickOn');
    out.textContent = t('room.leave');
    const rows = !inside ? [] : [
      make('li', { textContent: `${name.value} (${t('room.you')})${me === host ? ' @' : ''}` }),
      ...[...players].map(([id, p]) => {
        const ms = median(p.delays);
        const dot = make('span');
        dot.style.background = inkOf(id);                  // the colour they are drawn in
        const mute = make('button', { type: 'button', textContent: t(p.muted ? 'room.unmute' : 'room.mute') });
        mute.setAttribute('aria-pressed', !!p.muted);
        mute.onclick = () => { p.muted = !p.muted; paint(); };      // their messages, on my screen only
        return make('li', {}, dot, `${p.name}${id === host ? ' @' : ''}: ${ms === null ? '…' : `${Math.round(ms)} ms`}`, mute);
      }),
    ];
    list.replaceChildren(...rows);
    info.textContent = note ? t(note) : sharing ? t(camera() ? 'room.camNote' : 'room.camNeeded') : inside && !players.size ? t('room.alone') : inside ? t('room.delay') : '';
  }

  // Play what another player last sent, on an engine of their own.
  function play(p) {
    const mine = audio();
    if (!p.state || !mine) return;
    p.engine ||= new Audio(mine);
    p.engine.origin = mine.origin;
    const { head, mouth, mix } = guestFace(p.state);
    p.engine.sync(guestScene(scene, p.state), head);
    p.engine.speak(mouth, mix);
  }
  const link2 = createVideo({
    me: () => me,
    signal: (to, data) => send({ t: 'signal', to, data }),
    shown(id, stream) {
      const p = players.get(id);
      if (!p) return;
      if (!p.tile) {
        const screen = make('video', { muted: true, autoplay: true, playsInline: true });
        p.tile = make('figure', { hidden: true }, screen, make('figcaption', { textContent: p.name }));
        p.tile.style.borderColor = inkOf(id);
        videos.append(p.tile);
      }
      p.tile.firstChild.srcObject = stream;
      p.tile.firstChild.play().catch(() => {});
      showTile(p);
    },
  });
  const showTile = p => { if (p.tile) p.tile.hidden = !p.state?.cam; };
  const drop = id => { const p = players.get(id); p?.engine?.destroy(); p?.tile?.remove(); link2.drop(id); players.delete(id); };

  const send = data => { if (socket?.readyState === 1) socket.send(JSON.stringify(data)); };
  const ping = () => send({ t: 'ping', c: performance.now() });

  function leave(why = '') {
    const s = socket; socket = null; me = 0; s?.close();
    for (const id of [...players.keys()]) drop(id);
    samples.length = 0; sent = tuned = ''; click = false; sharing = showing = false;
    talk.replaceChildren(); words.value = ''; words.blur(); unread = 0;
    if (audio()) { audio().origin = null; audio().click = false; audio().restart(); }
    note = why; paint();
  }

  function receive(m) {
    const p = players.get(m.from);
    if (m.t === 'welcome') {
      ({ id: me, host, t0 } = m);
      offset = m.now - performance.now();
      for (const peer of m.peers) players.set(peer.id, { name: peer.name, delays: [] });
      if (m.peers.length) tell('room.with', m.peers.map(peer => peer.name).join(', '));
      audio().restart();
      for (let i = 0; i < 5; i++) setTimeout(ping, i * 200);
    } else if (m.t === 'full') return leave('room.full');
    else if (m.t === 'join') { players.set(m.id, { name: m.name, delays: [] }); tuned = sent = ''; tell('room.came', m.name); }
    else if (m.t === 'leave') { if (players.has(m.id)) tell('room.went', players.get(m.id).name); drop(m.id); host = m.host; tuned = ''; }
    else if (m.t === 'pong') {
      samples.push(sample(m.c, performance.now(), m.now));
      if (samples.length > 20) samples.shift();
      offset = bestOffset(samples);
      return;
    } else if (!p) return;
    else if (m.t === 'state' && m.s) { p.state = m.s; showTile(p); return play(p); }
    else if (m.t === 'signal') return link2.receive(m.from, m.data);
    else if (m.t === 'chat') {
      const text = cleanLine(m.text);
      if (!text || p.muted) return;
      say(p.name, inkOf(m.from), text);
      if (closed) { unread++; flash(`${p.name}: ${text}`); }
    }
    else if (m.t === 'pluck') {
      const [pitch, force, bright] = Array.isArray(m.p) ? m.p : [];
      if ([pitch, force, bright].every(Number.isFinite)) (p.engine || audio()).pluck({ note: clamp(pitch, 0, 127), force: clamp(force, 0, 1), bright: clamp(bright, 0, 1), delay: 0 });
      return;
    } else if (m.t === 'tune' && m.from === host) {
      const scale = SCALES.find(s => s.id === m.scale);
      if (!scale || !Number.isInteger(m.root) || !(m.bpm >= 50 && m.bpm <= 180) || ![1, 2, 4].includes(m.bars)) return;
      scene.tune({ scale, root: m.root });
      Object.assign(scene, { bpm: m.bpm, bars: m.bars });
      return retuned();
    } else if (m.t === 'echo') return send({ t: 'echoed', to: m.from, c: m.c });
    else if (m.t === 'echoed') {
      p.delays.push((performance.now() - m.c) / 2);
      if (p.delays.length > 9) p.delays.shift();
    }
    paint();
  }

  go.onclick = () => {
    if (!name.value.trim()) return name.focus();
    try { localStorage.setItem('filo-nickname', name.value.trim()); } catch { /* not remembered */ }
    if (!code) { code = newCode(); history.replaceState(history.state, '', `#room=${code}`); }
    start();                                         // the click also lets the sound begin
    note = 'room.joining';
    const s = socket = new WebSocket(`${SERVER}/rooms/${code}?name=${encodeURIComponent(name.value.trim())}`);
    s.onmessage = e => { if (s !== socket) return; note = ''; try { receive(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    s.onclose = () => { if (s === socket) leave('room.lost'); };
    paint();
  };
  link.onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); link.textContent = t('room.copied'); } catch { prompt(t('room.copy'), location.href); }
  };
  words.onkeydown = e => { if (e.key === 'Escape') words.blur(); };
  title.onclick = () => { closed = !closed; unread = 0; paint(); talk.scrollTop = talk.scrollHeight; };
  form.onsubmit = e => {
    e.preventDefault();
    const text = cleanLine(words.value);
    if (!text || performance.now() - postedAt < 700) return;        // no flooding
    postedAt = performance.now();
    send({ t: 'chat', text });
    say(name.value, '#ffd14d', text);
    words.value = '';
    words.blur();                                                   // sent: the hands play again
  };
  cam.onclick = () => { sharing = !sharing; sent = ''; paint(); };
  beat.onclick = () => { click = !click; audio().click = click; paint(); };
  out.onclick = () => leave();
  paint();

  return {
    // While a message is being written, hands and face are set aside.
    get writing() { return document.activeElement === words; },
    relabel: paint,
    // Called every frame while playing; "face" is what head and mouth are doing.
    frame(now, face) {
      if (!me || !socket) return;
      const engine = audio();
      if (now - pingAt > 5000) { pingAt = now; ping(); }
      if (now - echoAt > 2000) { echoAt = now; for (const id of players.keys()) send({ t: 'echo', to: id, c: performance.now() }); }
      // Where the shared beat falls on this device's audio clock.
      if (now - originAt > 1000 && engine.ctx.state === 'running') {
        originAt = now;
        const origin = engine.ctx.currentTime + (t0 - offset - performance.now()) / 1000 - (engine.ctx.outputLatency || 0);
        if (engine.origin === null || Math.abs(engine.origin - origin) > 0.015) engine.origin = origin;
      }
      if (me === host) {
        const tune = { t: 'tune', scale: scene.scale.id, root: scene.root, bpm: scene.bpm, bars: scene.bars };
        if (JSON.stringify(tune) !== tuned && players.size) { tuned = JSON.stringify(tune); send(tune); }
      }
      for (const p of players.values()) play(p);
      const stream = sharing ? camera() : null;
      link2.send(players.keys(), stream?.getVideoTracks()[0] || null);
      if (!!stream !== showing) { showing = !!stream; paint(); }
      if (now - sentAt >= SEND_MS && players.size) {
        const state = { ...stateOf(scene, face), cam: showing ? 1 : 0 }, text = JSON.stringify(state);
        if (text !== sent) { sent = text; sentAt = now; send({ t: 'state', s: state }); }
      }
    },
    pluck(p) { if (players.size) send({ t: 'pluck', p: [p.note, p.force, p.bright] }); },
    draw(under, over, phase) {
      if (me && socket) drawGuests(under, over, scene, [...players].map(([id, p]) => ({ id, ...p })), phase);
    },
    // The stage was left: so is the room.
    stop() { if (socket) leave(); },
  };
}
