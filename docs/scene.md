# Scena, gesti e formato

## Cosa c'è in scena (`scene.js`)
- **Fili** (massimo 8): posizione, lunghezza (volume), forma d'onda, wah, quattro note.
- **Moduli**: nel vassoio a sinistra o sul palco, con il loro braccio.
- **Impostazioni**: scala, tonica, aggancio, ottava, tempo, battute, modo, accordo corrente.

L'altezza sullo schermo è l'altezza della nota, su due ottave. Mentre si tiene un filo l'altezza è continua (con l'«aggancio» che la attira sulle note); al rilascio si posa sulla nota esatta della scala.

## Gesti
| Gesto | Regola nel codice |
|---|---|
| Nasce un filo | pizzico fermo per 420 ms su un punto vuoto; oppure due mani vicine che si allontanano; con mouse o dita anche premi e trascina |
| Presa | centro (nota e wah), un capo (forma d'onda e volume), braccio di un modulo |
| Togliere | filo portato nel vassoio o accorciato quasi a zero; modulo riportato a sinistra |
| Ripetere | con «Ripeti gesti», il movimento di braccio, polso o capo diventa un giro di 1, 2, 4, 8 o 16 battiti |
| Annullare | subito dopo «Togli tutti» o «Palco vuoto», «Rimetti i fili» (`undoClear`) riporta ciò che c'era |

## Modi
- `build`: si costruisce e si modifica.
- `play`: theremin. Ogni pizzico è una voce (2, o 4 in due persone); a destra e sinistra il timbro.
- `harp`: un raggio per ogni nota della scala, pizzicato con la punta del dito.

## La scena come dati (`share.js`)
`snapshot(scene)` produce, `isScene(d)` controlla, `restore(scene, d)` rimette in scena. Versione 1:

| Campo | Contenuto |
|---|---|
| `v` | versione del formato (`SCENE_VERSION`) |
| `k` | scala, tonica, aggancio, ottava, BPM, battute, modo, accordo, giro acceso |
| `s` | per ogni filo: 4 note, x, mezza lunghezza, angolo, forma d'onda, wah, risonanza, primo modulo |
| `m` | moduli fuori dal vassoio: id, x, y, braccio (`a`, `b`) |
| `w` | collegamenti fra moduli |

Le posizioni sono frazioni del palco, quindi si adattano a schermi diversi; i collegamenti che si romperebbero vengono riavvicinati. I gesti ripetuti non ci sono.

## Link
`…/filo-filo/#scene=<dati in base64>`. Il frammento non arriva al server. Dati non validi, troppo lunghi o di un'altra versione vengono ignorati e Filo si apre normalmente. Il pulsante «Condividi la scena» (menu, Esempi) apre il foglio di condivisione sui touch, altrimenti copia il link.

## Salvataggio (`save.js`)
- `filo-scene` = `{ d, link }`: la scena in corso, scritta ogni secondo, all'uscita e quando la pagina si nasconde. Una scena vuota cancella la voce.
- `filo-scene-kept`: la scena messa da parte quando arriva un link o si sceglie «Parti da vuoto»; si riprende dal menu con «La tua scena di prima», che la scambia con quella in corso.
- `link: true` vale finché la scena arrivata da un link non è toccata: in quel caso non prende il posto di quella messa da parte.
- Scegliere un esempio sostituisce la scena in corso senza metterla da parte.
