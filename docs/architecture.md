# Architettura

Filo Filo è una pagina statica: `index.html` più moduli JavaScript in `js/`. Non c'è un server dell'applicazione, né una build, né dipendenze npm. L'unica cosa che esce dal browser sono le [statistiche anonime](privacy-and-stats.md).

## Le parti

```
telecamera ─▶ tracking.js ─▶ mani (puntatori) ─▶ hand-ui.js ─▶ scene.js ─▶ audio.js ─▶ altoparlanti
              body.js            mouse, dita ─────────────────▶    │            │
              people.js ◀─ visi ──▶ testa, bocca ─────────────────┼──────────▶ │
                                                                   ▼            ▼
                                                                draw.js ──▶ canvas ──▶ record.js (video)
```

| Parte | File | Documento |
|---|---|---|
| Riconoscimento | `tracking.js`, `body.js`, `people.js`, `lib/` (MediaPipe) | [recognition.md](recognition.md) |
| Stato e gesti | `scene.js`, `scales.js`, `waves.js`, `modules.js`, `templates.js` | [scene.md](scene.md) |
| Suono | `audio.js` | [sound.md](sound.md) |
| Disegno e interfaccia | `draw.js`, `menu.js`, `hand-ui.js`, `tutorial.js`, `record.js`, `i18n.js` | [interface.md](interface.md) |
| Conservare e condividere | `share.js`, `share-ui.js`, `save.js`, `save-ui.js` | [scene.md](scene.md) |
| Statistiche | `usage.js`, `stats.js` | [privacy-and-stats.md](privacy-and-stats.md) |

`main.js` collega tutto. L'elenco completo, file per file, è nella [mappa per gli agent](agents/architecture.md).

## Idea di fondo
`scene.js` è il centro: contiene tutto ciò che sta in scena e la logica dei gesti, senza DOM, telecamera o audio. Riceve dei **puntatori** (mani, mouse, dita, tutti uguali) e a ogni fotogramma aggiorna il proprio stato. Audio e disegno leggono quello stato (l'unica eccezione: l'orologio audio fa avanzare il giro di accordi con `scene.setCell`). Per questo la logica si prova da sola con `node --test`.

## Un fotogramma
`frame()` in `main.js`, a ogni `requestAnimationFrame`:
1. `handUI.update` prende le mani del tracker e trattiene quelle che stanno premendo un pulsante.
2. `scene.update` riceve le mani libere, il mouse e le dita: prese, fili nuovi, gesti ripetuti, arpa, theremin.
3. `audio.sync` porta i suoni allo stato della scena (con la testa), `audio.speak` applica la bocca.
4. `paintStage` disegna; `tutorial.frame` e `clip.frame` aggiornano la guida e il video.

Due cicli girano a parte: il riconoscimento (`tracker.run()`, al ritmo della telecamera) e l'orologio audio (ogni 25 ms, programma i colpi in anticipo). Ogni secondo, mentre si suona, la scena viene salvata.

## Avvio e uscita
- La schermata iniziale offre la telecamera oppure mouse o dita. Con la telecamera si caricano i modelli di mani e viso (circa 20 MB la prima volta).
- All'ingresso (`show`) si apre la scena arrivata da un link; altrimenti quella salvata; altrimenti, a palco vuoto, parte il primo minuto guidato, o il pannello Esempi se la guida è già stata vista.
- «Esci» (`leave`) salva la scena, ferma telecamera e video, svuota il palco e torna alla schermata iniziale.
