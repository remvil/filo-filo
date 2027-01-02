# Decisioni

Una riga ciascuna: cosa e perché. Non rimetterle in discussione senza una richiesta di remvil.

## Progetto
- Separato da Volante: Volante è solo un riferimento per i suoni.
- Nessuna build e nessuna dipendenza npm: si apre da un link e si modifica senza strumenti.
- MediaPipe è copiato in `lib/`: tutto gira nel browser. Il video esce solo in una stanza, se acceso da chi suona, diretto fra browser (WebRTC).
- Si pubblica direttamente da `main`: il progetto è piccolo.

## Suono e gesti
- L'altezza è continua mentre si pizzica (vibrato), poi si posa sulla nota esatta della scala.
- Altezza sullo schermo = altezza della nota, per tutto ciò che sta in scena.
- Il filtro del polso si chiude girando da entrambi i lati: c'è sempre una via di ritorno.
- La batteria salta talk box ed eco: il ritmo resta fermo qualunque cosa faccia il viso.
- Le mani si abbinano per posizione, non per destra/sinistra: l'etichetta si inverte quando si toccano.
- Due persone: si attiva da sé quando entra un secondo viso; «Solo io» nel menu segue una persona sola.
- In due si guardano le metà dell'immagine separatamente: intera, il modello non vede le mani piccole. Mai cambiare `maxNumHands` a modello avviato: perde le mani per secondi.

## Interfaccia
- I pulsanti si premono pizzicando e tenendo fermo circa mezzo secondo: una mano che passa non preme nulla.
- «Esci» è sempre visibile, anche su telefono.
- Il logo è un disegno SVG dentro `index.html` (lettere da Michroma unite da una corda che vibra): non serve caricare il carattere. Nel testo il nome resta «Filo Filo».
- Su iPhone lo schermo intero si ottiene aggiungendo Filo alla schermata Home.

## Scena, link e video
- La scena sta tutta nel link, nel frammento: nessun server, nulla da gestire.
- Chi apre un link vede quella scena; la sua viene messa da parte, non persa.
- I gesti ripetuti non si salvano né si condividono.
- Il video si fa nel browser, 30 secondi al massimo, con l'indirizzo di Filo in un angolo; Filo non lo carica da nessuna parte.
- La guida del primo minuto parte solo a palco vuoto e non aggiunge dati alle statistiche.

## Lingua
- Italiano se il browser è in italiano, altrimenti inglese; si cambia solo dalla schermata iniziale e la scelta resta nel browser.
- `index.html` è scritta in italiano e viene tradotta all'avvio; un test la tiene uguale a `js/i18n.js`.
- L'anteprima del link (meta `og:` e `icons/preview.png`) è in inglese: è uguale per tutti.
- Nomi di scale, moduli ed esempi non stanno nei dati: si ricavano dall'`id`.

## Statistiche
- Anonime, dichiarate all'utente, si spengono. Nessun errore delle statistiche può fermare l'app.
