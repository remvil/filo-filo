// The MIDI output in the menu: a switch, off at every visit, then the port and the bend range.
// The browser is asked for permission only when the switch is turned on.
import { MidiOut, BEND_RANGES } from './midi.js';
import { t } from './i18n.js';

const $ = id => document.getElementById(id);

export function setupMidi(scene) {
  const supported = !!navigator.requestMIDIAccess;
  let access = null, port = null, out = null, state = supported ? 'off' : 'unsupported', range = BEND_RANGES[0];

  const button = $('midi'), panel = $('midiPanel');
  const name = document.createElement('b'), about = document.createElement('span');
  button.append(name, about);

  const choice = (box, text, pressed, act) => {
    const b = document.createElement('button');
    b.textContent = text; b.setAttribute('aria-pressed', pressed); b.onclick = act;
    box.append(b);
  };
  function paint() {
    const on = state === 'on';
    name.textContent = t('midi.name');
    about.textContent = t({ unsupported: 'midi.unsupported', denied: 'midi.denied', asking: 'midi.asking' }[state] || 'midi.about');
    button.disabled = !supported;
    button.setAttribute('aria-pressed', on);
    panel.hidden = !on;
    if (!on) return;
    const ports = [...access.outputs.values()];
    $('midiPortsTitle').textContent = t(ports.length ? 'midi.port' : 'midi.noPorts');
    $('midiPorts').replaceChildren();
    for (const p of ports) choice($('midiPorts'), p.name, p.id === port?.id, () => use(p));
    $('midiRangeTitle').textContent = t('midi.range');
    $('midiRanges').replaceChildren();
    for (const n of BEND_RANGES) choice($('midiRanges'), `±${n}`, n === range, () => { range = n; out?.setRange(n); paint(); });
    $('midiHelp').textContent = t('midi.help');
  }

  // A port that has just been unplugged throws on send: there is nothing left to silence.
  const quiet = () => { try { out?.silence(); } catch { /* gone */ } };
  function use(next) {
    if (next?.id === port?.id) return;
    quiet();
    port = next;
    out = port ? new MidiOut(data => port.send(data), range) : null;
    try { out?.setRange(); } catch { port = out = null; }
    paint();
  }
  // Keep the chosen port; if it is gone, or none was chosen yet, take the first.
  function refresh() {
    if (state !== 'on') return;
    const ports = [...access.outputs.values()].filter(p => p.state !== 'disconnected');
    use(ports.find(p => p.id === port?.id) || ports[0] || null);
    paint();
  }

  button.onclick = async () => {
    if (state === 'on') { use(null); state = 'off'; return paint(); }
    if (state === 'asking') return;
    state = 'asking'; paint();
    try {
      access ||= await navigator.requestMIDIAccess();
      access.onstatechange = refresh;
      state = 'on';
      refresh();
    } catch (e) {
      console.error(e);
      state = 'denied';
    }
    paint();
  };

  // A hidden page stops drawing, so its notes would hang: let them go, the next frame brings them back.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') quiet(); });
  addEventListener('pagehide', quiet);

  paint();
  return {
    // After scene.update and audio.sync, once a frame.
    frame(now, { audio, mouth, head, plucked }) {
      if (!out) return;
      try {
        for (const p of plucked) out.pluck(p, now);
        out.update(scene, now, {
          mouth, head,
          glow: id => audio.glow(id),
          strike: id => audio.voices.get(id)?.hits[0]?.[0] || 0,   // when the strike now heard began
        });
      } catch (e) { console.error(e); }
    },
    silence: quiet,
    relabel: paint,
  };
}
