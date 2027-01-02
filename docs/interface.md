# Interfaccia e lingue

## Schermate
| Parte | Cosa fa |
|---|---|
| Inizio | logo, lingua, quattro gesti in breve, telecamera o mouse/dita, guida, avvisi su scena ricevuta o salvata, privacy e statistiche |
| Barra in basso | ferma/vai, giro e 4 accordi, Costruisci / Suona / Arpa, Ripeti gesti, Togli tutti |
| In alto | Esci; stato, schermo intero, Video, Menu |
| Menu | Esempi (con «Condividi la scena» e «La tua scena di prima»), Scala e tempo, Viso e audio |
| Canvas | `stage` per fili e moduli, `over` per le mani sopra i pannelli |

## Premere con la mano (`hand-ui.js`)
Fuori dal menu un pulsante va pizzicato e tenuto fermo (550 ms, 380 per gli accordi). Dentro un pannello basta il pizzico. I pulsanti `data-no-hand` (fra cui Esci, schermo intero, lingua, Salva e Condividi del video) vogliono un clic o un tocco.

## Primo minuto (`tutorial.js`)
Tre passi, Pizzica, Muovi, Lascia, che avanzano quando il gesto riesce davvero. Parte solo a palco vuoto, si salta con «Salta» e non torna (`filo-tutorial` nel browser).

## Video (`record.js`)
- Unisce in un canvas telecamera (specchiata e tinta come sullo schermo), fili e mani; aggiunge l'audio e l'indirizzo di Filo in un angolo. Pulsanti e suggerimenti non compaiono.
- Massimo 30 secondi, lato lungo 1280 px. MP4 dove il browser lo sa fare, altrimenti WebM. Il pulsante manca se il browser non sa registrare.
- Alla fine: anteprima, Condividi (se il browser può), Salva, Chiudi. Senza salvare il video si perde.

## Telefoni
Sotto 540 px di lato corto (`scene.small`): disegni più piccoli e una sola persona. Lo schermo resta acceso mentre si suona. Su iPhone lo schermo intero si ottiene aggiungendo Filo alla schermata Home (`manifest.webmanifest`).

## Lingue (`i18n.js`)
- Italiano e inglese. Vale la scelta salvata, altrimenti italiano se il browser è in italiano, altrimenti inglese.
- I testi stanno in `i18n.js`; `index.html` li marca con `data-i18n` e `data-i18n-aria`.
- `privacy.html` e `guida.html` hanno le due versioni nella pagina. Nella guida i nomi dei pulsanti sono marcati `data-ui`.
- I test controllano che le due lingue abbiano le stesse chiavi e che pagina e guida usino i nomi dell'interfaccia.
