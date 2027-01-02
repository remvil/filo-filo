# Prove e pubblicazione

## In locale
```
npm start    # http://localhost:8080 (serve Python 3)
npm test     # Node, nessuna dipendenza da installare
```
Il file va servito da un server: aperto con un doppio clic i moduli non si caricano.

## Test (`test/`)
| File | Cosa copre |
|---|---|
| `scene.test.mjs` | gesti, note, moduli, persone, gesti del corpo |
| `share.test.mjs` | andata e ritorno di una scena, link non validi |
| `save.test.mjs` | salvataggio, messa da parte, dati rovinati |
| `tutorial.test.mjs` | i tre passi |
| `record.test.mjs` | formato, misure e nome del video |
| `stats.test.mjs` | etichetta di provenienza di un link |
| `room.test.mjs` | cosa viaggia in una stanza, orologio comune, regole del server |
| `i18n.test.mjs` | le due lingue, pagina iniziale, privacy e guida |

Telecamera, audio vero, telefoni e Safari non si provano in automatico. Ciò che resta da provare è nelle issue con l'etichetta `needs-device`. Nel browser, `window.filo = { scene, tracker, audio }` serve a ispezionare lo stato.

## Pubblicazione
GitHub Pages pubblica `main` su https://remvil.github.io/filo-filo/ a ogni push, senza build: **un push su `main` arriva subito a chi suona**. Prima: `npm test` verde. La versione contata dalle statistiche è `VERSION` in `js/usage.js`.

Il server delle stanze (prova, [#18](https://github.com/remvil/filo-filo/issues/18)) è il Worker `filo-filo-rooms` su Cloudflare, che serve anche una copia dell'app. Si pubblica da `main` con `npx wrangler deploy -c server/wrangler.jsonc`.
