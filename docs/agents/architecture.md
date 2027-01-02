# Mappa del codice

Per gli agent. Una riga per fatto. Si aggiorna quando cambiano file o contratti. La spiegazione estesa è in `docs/` (indice: `docs/README.md`).

## Flusso di un fotogramma (`frame()` in `js/main.js`)
`tracker.tracks` (mani) → `handUI.update` (toglie le mani che premono pulsanti) → `scene.update(pointers, now)` → `audio.sync(scene, head)` → `paintStage`.
Mouse e dita entrano in `scene.update` come puntatori, uguali alle mani.
Il riconoscimento gira a parte, in `tracker.run()`.

## File
| File | Compito | Dipende da DOM / audio |
|---|---|---|
| `js/scene.js` | stato e logica: fili, moduli, modi, giro di accordi, gesti ripetuti | no: si prova da solo |
| `js/scales.js`, `js/waves.js` | scale e calamita; forme d'onda, note, Hz | no |
| `js/modules.js` | elenco dei moduli (filtri, inviluppo, onda, vibrato, impulso, eco, batteria) e ritmi | no |
| `js/templates.js` | esempi pronti e «sorpresa» | no |
| `js/sounds.js` | i suoni (`synth`, `pluck`, `bell`, `bass`): solo dati; li applica `audio.js`, uno per tutta la scena (`scene.sound`), scelto dall'esempio | no |
| `js/share.js` | la scena come dati: salvarla, ricaricarla, metterla in un link | no |
| `js/share-ui.js` | pulsante «Condividi la scena» nel menu e scena che arriva da un link | DOM |
| `js/save.js` | la scena tenuta sul dispositivo: `createSaves(storage)`, quella in scena e quella messa da parte | no |
| `js/save-ui.js` | riga nella schermata iniziale e scheda «La tua scena di prima» nel menu | DOM |
| `js/body.js` | da punti di mano e viso a polso, dita, bocca, testa, cenni | no |
| `js/tracking.js` | webcam e MediaPipe, filtro One Euro, pizzico, abbinamento delle mani | DOM |
| `js/people.js` | chi suona: uno o due, ruoli (sinistra bocca, destra testa), di chi è ogni mano, «Solo io» | no |
| `js/audio.js` | voci, filtri, eco, talk box, batteria, orologio | Web Audio |
| `js/draw.js` | tutto il disegno su canvas (`Painter`) | canvas |
| `js/hand-ui.js` | premere i pulsanti HTML pizzicando | DOM |
| `js/menu.js` | pannello Menu: esempi, scala e tempo, viso e audio | DOM |
| `js/record.js` | video di 30 secondi al massimo: unisce telecamera e canvas, prende l'audio da `audio.tap()`, salva o condivide | DOM (le funzioni esportate no) |
| `js/looper.js` | «Registra frase»: `Looper` (stati e battute, si prova da solo) e `setupLooper` per i due pulsanti | solo `setupLooper` usa il DOM |
| `js/loop-tap.js` | AudioWorklet: tiene gli ultimi 40 s di ciò che si suona, da cui `audio.cut()` ritaglia la frase | Web Audio |
| `js/main.js` | collega tutto, avvio, uscita, schermo intero, ciclo | DOM |
| `js/tutorial.js` | primo minuto guidato (pizzica, muovi, lascia): legge lo stato di `scene` e non lo cambia; `Tutorial` si prova da solo, `setupTutorial` disegna il riquadro; «già visto» in `localStorage` (`filo-tutorial`) | solo `setupTutorial` usa il DOM |
| `js/usage.js` | cosa si conta | DOM |
| `js/version.js` | il numero di versione, scritto solo qui | no |
| `novita.html` | le novità di ogni versione, con le sue due versioni; come si pubblica: `docs/testing-and-publishing.md` | |
| `js/stats.js` | client di `app-stats`, copiato e uguale per più app: non modificarlo qui | DOM |
| `js/room.js` | stanze (prova; sul sito il pannello c'è solo con `?stanze` o `#room=`): cosa viaggia fra i giocatori, orologio condiviso | no |
| `js/room-ui.js` | pannello «Stanza», collegamento, voci degli altri | DOM |
| `js/room-draw.js` | gli altri disegnati sul proprio palco: fili, moduli, mani o puntatore, ognuno col suo colore | canvas |
| `js/room-video.js` | video fra i browser (WebRTC, solo STUN); il server inoltra i messaggi `signal` | WebRTC |
| `server/` | Worker `filo-filo-rooms`: un Durable Object per stanza che inoltra i messaggi (`relay.js` si prova da solo); serve anche una copia dell'app (`.assetsignore`) | Cloudflare |
| `js/i18n.js` | tutti i testi in italiano e inglese, scelta della lingua, traduzione della pagina | no (solo `translatePage` usa il DOM) |
| `index.html` | pagina e stili; i testi marcati `data-i18n` ripetono quelli italiani di `i18n.js` | |
| `guida.html` | manuale per chi suona, con le sue due versioni; i nomi dell'interfaccia sono marcati `data-ui` e un test li tiene uguali a `js/i18n.js` | |
| `fonts/` | carattere Familjen Grotesk (latin e latin-ext) con la sua licenza | |
| `icons/preview.png` | immagine dell'anteprima del link, 1200×630 | |
| `test/{scene,share,save,tutorial,looper,record,stats,i18n,room}.test.mjs` | test di logica e dei testi, `node:test` | |

## Contratti
- **Puntatore:** `{ id, x, y, down, turn?, spread?, tip? }` in pixel dello schermo, già specchiato. `id`: `handN`, `mouse`, `touch…`.
- **Nota:** numero MIDI, anche con decimali. `target` è la nota esatta, `note` quella che suona.
- **Filo:** `x, y, half` (lunghezza = volume), `morph` (forma d'onda), `twist` (wah del polso), `notes[4]` (una per accordo del giro).
- **Modulo:** `a` e `b` da 0 a 1 (giro e lunghezza del braccio); `values(a, b)` li traduce in valori sonori.
- **Scena salvata (versione 1, `share.js`):** `snapshot(scene)` → dati `{v,k,s,m,w}`, `isScene(d)` li controlla, `restore(scene, d)` li rimette in scena. `x` è in parti del palco, `y` in parti dell'altezza suonabile; i collegamenti persi su schermi diversi vengono riavvicinati. I gesti ripetuti non si salvano. Il suono è un decimo valore di `k`, presente solo se non è `synth`: i link e le scene di prima restano validi. Se il formato cambia in altro modo, cambia `SCENE_VERSION`. Il link è `#scene=…`: il frammento non arriva al server.
- **Scena salvata sul dispositivo:** `localStorage` `filo-scene` = `{ d, link }` (scritta ogni secondo, all'uscita e quando la pagina si nasconde) e `filo-scene-kept`. `link` è vero finché la scena è quella arrivata da un link e non è stata toccata: solo allora si può sovrascrivere senza metterla da parte. Cambiare dimensione alla finestra non conta come tocco (`untouched` + `received` in `main.js`). Se la memoria è piena e non si può mettere da parte, la scena del giocatore resta dov'è.
- **Frase (looper):** un numero intero di battute, al massimo 32 s, solo in memoria. Si registra ciò che passa per talk box ed eco; restano fuori batteria (continua da sé) e la frase stessa. Finché esiste, `looper.anchor` è la sua prima battuta (`audio.anchor`): l'orologio riparte in fase e il tempo resta quello registrato. La frase suona nel limitatore, quindi finisce anche nel video. In una stanza il pulsante sparisce e la frase si ferma: comanda il tempo comune.
- **Stanza:** link `#room=codice`; messaggio `chat` (testo libero, mai conservato, `cleanLine`) e `state` (fili con i collegamenti, moduli, suono, testa, bocca e punti delle mani; mai il video), `pluck`, `tune` (solo chi è lì da più tempo), `echo`, `ping`. Ogni altro giocatore ha un suo motore `Audio` (`new Audio(mine)`), quindi si sente con i suoi moduli. `audio.origin` allinea battito e giro a tutti.
- **Modi:** `scene.mode` è `build`, `play` (theremin) o `harp`.
- **Tempo:** lo tiene l'orologio audio; `scene.beat` arriva da `audio.beat(scene)`.
- **Dalla console e nei test nel browser:** `window.filo = { scene, tracker, audio }`.

## Limiti attuali
- Una persona: 2 mani, un modello sull'immagine intera. Due persone: 4 mani, un modello per ciascuna metà dell'immagine (`makeHalves`), creato quando compare un secondo viso. Su schermo piccolo sempre una persona (`canShare`).
- 8 fili (`MAX_STRINGS`) in `scene.js`.
- Schermo piccolo: lato corto sotto 540 px (`scene.small`).

## Dove si scontrano due lavori paralleli
Quasi ogni novità tocca `main.js` e `index.html`. Chi lavora in parallelo mette il codice nuovo in un file suo e lascia lì solo il collegamento.
Due issue che cambiano entrambe `scene.js` o `tracking.js` si fanno una dopo l'altra.
