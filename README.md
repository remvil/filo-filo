# Filo Filo

Un synth a gesti in realtà aumentata: la telecamera riconosce mani e viso, e gli oscillatori sono fili tesi tra le dita. Prototipo.

**Provalo:** https://remvil.github.io/filo-filo/ (meglio in Chrome su computer). Funziona anche con il mouse.

Il video non lascia il computer: mani e viso sono riconosciuti nel browser.

## Gesti

| Gesto | Effetto |
|---|---|
| Pizzica in un punto vuoto e tieni fermo | Nasce una nota; l'altezza decide quale |
| Pizzica il centro di un filo e muovilo | Cambia nota; quando lasci si posa sulla scala |
| Gira il polso mentre tieni il filo | Wah; le altre dita danno la risonanza |
| Gira o allunga un capo | Forma d'onda e volume |
| Porta un filo a sinistra | Lo toglie |
| Trascina un modulo vicino ai fili | Filtri, inviluppo, onda, vibrato, impulso, eco |
| Gira la testa, da un lato o dall'altro | Aumenta l'eco |
| Pulsante «Bocca» | La bocca apre il filtro, come un talk box |

## Sviluppo

Nessuna build: HTML e moduli JavaScript.

```
npm start    # http://localhost:8080
npm test
```

- `js/scene.js` gesti e note, senza DOM né audio
- `js/audio.js` motore sonoro e tempo
- `js/tracking.js`, `js/body.js` telecamera, mani, polso, bocca
- `js/modules.js`, `js/templates.js` moduli ed esempi
- `js/draw.js`, `js/menu.js`, `js/hand-ui.js`, `js/main.js` interfaccia

`lib/` contiene [MediaPipe](https://github.com/google-ai-edge/mediapipe) Hands e Face Mesh di Google, licenza Apache 2.0.
