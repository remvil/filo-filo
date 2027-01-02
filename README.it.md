# Filo Filo

[English](README.md)

Un synth a gesti in realtà aumentata: la telecamera riconosce mani e viso, e gli oscillatori sono fili tesi tra le dita. Prototipo.

**Provalo:** https://remvil.github.io/filo-filo/ (meglio in Chrome su computer). Funziona anche con il mouse.

**Come si suona:** [la guida](https://remvil.github.io/filo-filo/guida.html).

L'interfaccia è in italiano o in inglese: segue il browser e si cambia dalla schermata iniziale.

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
| Inclina la testa verso una spalla | Piega tutte le note, fino a due semitoni |
| Alza le sopracciglia | Aggiunge un'ottava sopra |
| Annuisci quattro volte a ritmo | Cambia il tempo (si accende dal menu) |
| «Ripeti gesti», poi muovi un braccio o il polso | Il movimento si ripete a tempo; riprendilo per fermarlo |
| «Arpa», poi passa gli indici tra i raggi | Pizzica le note della scala |
| Senza telecamera: mouse, oppure le dita sullo schermo | Stessi gesti; ogni dito vale per sé |
| Entra un'altra persona | Si suona in due, con quattro mani: a chi sta a sinistra la bocca, a chi sta a destra la testa. «Solo io», in Menu > Viso e audio, segue una persona sola |
| Pizzica un pulsante e tieni mezzo secondo | Lo preme; un passaggio veloce non fa nulla |
| Apri la bocca | Apre il filtro, come un talk box |
| Prima visita | Una breve guida: pizzica, muovi, lascia |
| «Video» | Registra fino a 30 secondi di te che suoni, da salvare o inviare; resta sul tuo dispositivo |
| Menu > Esempi > «Condividi la scena» | Un link che riapre fili, moduli e tempo |
| Torni un'altra volta | La scena è salvata nel browser e la ritrovi |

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
- `js/i18n.js` testi in italiano e inglese
- `js/share.js`, `js/share-ui.js`, `js/save.js`, `js/save-ui.js` link alla scena e salvataggio
- `js/record.js`, `js/tutorial.js` video e primo minuto guidato

Come è fatto: [docs/](docs/README.md).

`lib/` contiene [MediaPipe](https://github.com/google-ai-edge/mediapipe) Hands e Face Mesh di Google, licenza [Apache 2.0](lib/LICENSE).

`fonts/` contiene il carattere [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), licenza [SIL OFL 1.1](fonts/OFL.txt).

Il logo è disegnato a partire dal carattere [Michroma](https://github.com/googlefonts/Michroma-font) (SIL OFL 1.1).

## Licenza

Copyright (C) 2026 remvil. Filo Filo è software libero con licenza [GPL-3.0-or-later](LICENSE): si può usare, studiare, modificare e ridistribuire alle stesse condizioni. Nessuna garanzia.
