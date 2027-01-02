// A short video of the stage with its sound. It is made in the browser and stays on the device:
// Filo never uploads it. The player saves it, or hands it to another app.
import { t } from './i18n.js';

export const MAX_SECONDS = 30;
const LONG_SIDE = 1280;
// MP4 with AAC first: WhatsApp, Instagram and iPhones accept it. Then whatever the browser can do.
const TYPES = ['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', 'video/mp4;codecs="avc1,mp4a.40.2"', 'video/mp4',
  'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export const pickType = supported => TYPES.find(type => supported(type)) || '';

// The shape of the screen, at most 1280 on the long side. Video encoders want even numbers.
export function clipSize(w, h, ratio = 1) {
  const k = Math.min(Math.min(2, ratio), LONG_SIDE / Math.max(w, h));
  const even = n => Math.max(2, Math.round(n * k / 2) * 2);
  return { w: even(w), h: even(h) };
}

export function clipName(date, type) {
  const two = n => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `filo-filo-${day}-${two(date.getHours())}${two(date.getMinutes())}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
}

export const clock = seconds => `0:${String(Math.floor(seconds)).padStart(2, '0')}`;

// Where a picture of one size goes inside another without being stretched: a phone turned while recording.
export function fitInto(sw, sh, w, h) {
  const k = Math.min(w / sw, h / sh), near = (a, b) => (Math.abs(a - b) < 4 ? b : a);   // rounding, not a turn
  const dw = near(sw * k, w), dh = near(sh * k, h);
  return { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh };
}

// video: the camera; layers: the canvases over it; sound: () => the audio engine.
export function setupRecord({ video, layers, sound, beforeOpen }) {
  const $ = id => document.getElementById(id);
  const button = $('clipBtn'), panel = $('clip'), preview = $('clipVideo');
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  let recorder = null, startedAt = 0, file = null, url = '';
  const able = !!(window.MediaRecorder && canvas.captureStream);
  button.hidden = !able;

  // The page shows the camera and the drawings as separate layers: here they are painted into one picture,
  // with the same look. Blend modes instead of canvas filters, which Safari lacks.
  function paint() {
    const { width: w, height: h } = canvas;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#2a1410'; g.fillRect(0, 0, w, h);
    const at = fitInto(layers[0].width, layers[0].height, w, h);
    g.save(); g.beginPath(); g.rect(at.x, at.y, at.w, at.h); g.clip();
    if (!video.hidden && video.videoWidth) {
      const k = Math.max(at.w / video.videoWidth, at.h / video.videoHeight), vw = video.videoWidth * k, vh = video.videoHeight * k;
      g.save(); g.translate(w, 0); g.scale(-1, 1);                     // mirrored, as on screen
      g.drawImage(video, (w - vw) / 2, at.y + (at.h - vh) / 2, vw, vh);
      g.restore();
      g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#cccccc'; g.fillRect(0, 0, w, h);                 // brightness
      g.fillStyle = '#a8573f'; g.fillRect(0, 0, w, h);                 // the tint
      g.globalCompositeOperation = 'source-over';
    }
    for (const layer of layers) g.drawImage(layer, at.x, at.y, at.w, at.h);
    g.restore();
    const size = Math.round(Math.min(w, h) / 24);                      // signature, so a shared video says where to go
    g.font = `700 ${size}px "Familjen Grotesk",system-ui,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top';
    g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#2a1410'; g.fillStyle = '#fff1d6';
    g.strokeText('remvil.github.io/filo-filo', size, size); g.fillText('remvil.github.io/filo-filo', size, size);
  }

  function label() {
    const on = !!recorder;
    button.setAttribute('aria-pressed', on);
    button.setAttribute('aria-label', t(on ? 'clip.stop' : 'clip.start'));
    const text = on ? clock((performance.now() - startedAt) / 1000) : t('clip.video');
    const span = button.querySelector('span');
    if (span.textContent !== text) span.textContent = text;
  }

  function start() {
    let tap = null;
    const audio = sound(), size = clipSize(innerWidth, innerHeight, devicePixelRatio);
    canvas.width = size.w; canvas.height = size.h;
    paint();
    const type = pickType(x => MediaRecorder.isTypeSupported(x)), chunks = [];
    let stream;
    // A browser may offer recording and still refuse it: the button must not stay stuck on.
    const giveUp = e => {
      console.error(e);
      if (tap) audio.untap(tap);
      stream?.getTracks().forEach(track => track.stop());
      tap = recorder = null;
      label();
    };
    try {
      stream = canvas.captureStream(30);
      tap = audio.tap();
      for (const track of tap.stream.getAudioTracks()) stream.addTrack(track);
      recorder = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: 5e6 });
    } catch (e) { return giveUp(e); }
    const made = recorder, heard = tap;
    made.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    made.onstop = () => {
      audio.untap(heard);
      stream.getVideoTracks().forEach(track => track.stop());
      if (recorder === made) recorder = null;
      label();
      const kind = made.mimeType || type || chunks[0]?.type || 'video/webm';
      if (chunks.length) show(new File(chunks, clipName(new Date(), kind), { type: kind.split(';')[0] }));
    };
    startedAt = performance.now();
    try { made.start(1000); } catch (e) { return giveUp(e); }
    label();
  }
  function stop() { if (recorder?.state === 'recording') recorder.stop(); }

  function show(made) {
    beforeOpen();
    file = made; url = URL.createObjectURL(file);
    preview.src = url;
    $('clipShare').hidden = !navigator.canShare?.({ files: [file] });
    panel.hidden = false;
    document.body.classList.add('clip-open');
    document.body.dataset.panel = 'clip';
    sound().ctx.suspend();                       // only the video is heard while it is watched
  }
  function close() {
    if (panel.hidden) return;
    preview.pause(); preview.removeAttribute('src'); preview.load();
    URL.revokeObjectURL(url); file = null;
    panel.hidden = true;
    document.body.classList.remove('clip-open');
    document.body.dataset.panel = '';
    sound().ctx.resume();
  }

  button.onclick = () => (recorder ? stop() : start());
  $('clipClose').onclick = close;
  $('clipSave').onclick = () => {
    const a = document.createElement('a');
    a.href = url; a.download = file.name;
    a.click();
  };
  $('clipShare').onclick = async () => {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') console.error(e); }
  };
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // A hidden page draws nothing: end the video there rather than freeze it.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') stop(); });

  return {
    get open() { return !panel.hidden; },
    stop,
    relabel: label,
    // Called after the stage is painted.
    frame(now) {
      if (recorder?.state !== 'recording') return;
      if (now - startedAt >= MAX_SECONDS * 1000) return stop();
      paint(); label();
    },
  };
}
