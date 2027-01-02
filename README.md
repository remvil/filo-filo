# Filo Filo

[Italiano](README.it.md)

A gesture synthesizer in augmented reality: the camera recognises your hands and face, and the oscillators are strings stretched between your fingers. A prototype.

**Try it:** https://remvil.github.io/filo-filo/ (best in Chrome on a computer). It also works with the mouse.

**How to play:** [the guide](https://remvil.github.io/filo-filo/guida.html).

The interface is in English or Italian: it follows your browser and can be changed on the start screen.

The video never leaves your computer: hands and face are recognised in the browser.

## Gestures

| Gesture | Effect |
|---|---|
| Pinch an empty spot and hold still | A note is born; height decides which |
| Pinch the middle of a string and move it | Changes note; when you let go it settles on the scale |
| Turn your wrist while holding the string | Wah; your other fingers add resonance |
| Turn or stretch one end | Waveform and volume |
| Take a string to the left | Removes it |
| Drag a module close to the strings | Filters, envelope, wave, vibrato, pulse, echo |
| Turn your head, either way | More echo |
| Tilt your head towards a shoulder | Bends all notes, up to two semitones |
| Raise your eyebrows | Adds an octave above |
| Nod four times in rhythm | Changes the tempo (turn it on in the menu) |
| “Repeat moves”, then move an arm or your wrist | The movement repeats in time; grab it again to stop it |
| “Harp”, then run your index fingers through the beams | Plucks the notes of the scale |
| Without a camera: mouse, or fingers on the screen | Same gestures; each finger counts on its own |
| Someone else joins | Two play together, with four hands: the one on the left gets the mouth, the one on the right the head. “Just me”, in Menu > Face and audio, follows one person only |
| Pinch a button and hold half a second | Presses it; a quick pass does nothing |
| Open your mouth | Opens the filter, like a talk box |
| First visit | A short guide: pinch, move, let go |
| “Video” | Records up to 30 seconds of you playing, to save or share; it stays on your device |
| Menu > Examples > “Share this scene” | A link that reopens your strings, modules and tempo |
| Come back later | Your scene is saved in the browser and is there again |

## Development

No build: HTML and JavaScript modules.

```
npm start    # http://localhost:8080
npm test
```

- `js/scene.js` gestures and notes, no DOM or audio
- `js/audio.js` sound engine and timing
- `js/tracking.js`, `js/body.js` camera, hands, wrist, mouth
- `js/modules.js`, `js/templates.js` modules and examples
- `js/draw.js`, `js/menu.js`, `js/hand-ui.js`, `js/main.js` interface
- `js/i18n.js` texts in Italian and English
- `js/share.js`, `js/share-ui.js`, `js/save.js`, `js/save-ui.js` scene links and saving
- `js/record.js`, `js/tutorial.js` video and first-minute guide

How it is built: [docs/](docs/README.md) (in Italian).

`lib/` holds Google's [MediaPipe](https://github.com/google-ai-edge/mediapipe) Hands and Face Mesh, [Apache 2.0](lib/LICENSE) license.

`fonts/` holds the [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk) typeface, [SIL OFL 1.1](fonts/OFL.txt) license.

The logo is drawn from the [Michroma](https://github.com/googlefonts/Michroma-font) typeface (SIL OFL 1.1).

## License

Copyright (C) 2026 remvil. Filo Filo is free software under the [GPL-3.0-or-later](LICENSE) license: you can use, study, modify and redistribute it under the same terms. No warranty.
