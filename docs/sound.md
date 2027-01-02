# Motore sonoro

Tutto in `audio.js`, con Web Audio e senza campioni: anche batteria e rumore sono sintetizzati.

## La voce di un filo
```
4 oscillatori (sinusoide, triangolare, dente di sega, quadra), miscelati da «morph»
 ─▶ passa alto ─▶ passa basso (24 dB) ─▶ diretto o passa banda ─▶ wah del polso ─▶ volume ─▶ cancello
```
Un oscillatore in più, un'ottava sopra, si sente quando si alzano le sopracciglia.

## Dopo le voci
```
fili ─▶ bus dei fili ─▶ master ─▶ talk box (bocca) ─▶ limitatore ─▶ uscita
             └─▶ eco (ritardo a tempo) ─▶ master
batteria ─────────────────────────────────▶ limitatore
```
La batteria salta eco e talk box: il ritmo non cambia con il viso.

## Moduli (`modules.js`)
Ogni modulo ha un braccio: l'angolo dà il valore `a`, la lunghezza il valore `b`, entrambi da 0 a 1. `values(a, b)` li traduce in Hz, millisecondi o valori musicali. Un modulo agisce sui fili vicini e su quelli raggiunti in catena (`routeOf` in `scene.js`). La batteria suona da sola, appena è fuori dal vassoio.

Moduli: passa basso, passa alto, passa banda, inviluppo, onda (muove i filtri a tempo), vibrato, impulso (suona i fili uno alla volta, da sinistra), eco, batteria (cinque ritmi).

## Il tempo
- Un solo orologio, quello audio: 12 passi per battito, eventi programmati con 120 ms di anticipo.
- Impulso, inviluppo, onda, eco, batteria e gesti ripetuti seguono `scene.bpm`.
- **Giro di accordi**: ogni filo ha quattro note; il giro passa alla successiva ogni 1, 2 o 4 battute.
- L'orologio si ferma se non c'è niente da suonare.

## Arpa e registrazione
- `pluck()` suona una nota breve per ogni raggio toccato, più brillante in alto.
- `tap()` dà una copia di ciò che si sente, usata dal video.
