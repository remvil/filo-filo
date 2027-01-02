# Riconoscimento di mani e viso

MediaPipe Hands e Face Mesh sono copiati in `lib/` e girano nel browser: le immagini non vengono inviate. La telecamera è chiesta frontale, 1280×720, fino a 60 fotogrammi al secondo.

## Mani (`tracking.js`)
- Le coordinate diventano pixel dello schermo, ritagliate come l'immagine e specchiate.
- Una mano si riconosce da un fotogramma all'altro per **posizione**, non per destra o sinistra.
- La posizione passa da un filtro One Euro: ferma quando la mano è ferma, pronta quando si muove.
- **Pizzico**: distanza fra pollice e indice rispetto al palmo. Si chiude sotto 0,30 e si riapre sopra 0,46, così non sfarfalla.
- Una mano persa per meno di 280 ms resta in scena.
- Da ogni mano escono: punto del pizzico, `turn` (rotazione del polso, sommata a piccoli passi), `spread` (quanto sono aperte medio, anulare e mignolo), `tip` (punta dell'indice, per l'arpa).

## Viso (`body.js`)
Si legge un fotogramma ogni 2 con la bocca accesa, ogni 3 con la sola testa, ogni 6 altrimenti.
- **Bocca**: quanto è aperta e quanto è larga. `MouthGate` accende il talk box quando si apre e lo spegne dopo 1,3 s a bocca chiusa.
- **Testa**: girata dà l'eco, inclinata piega le note, sopracciglia alzate aggiungono un'ottava. Tutto è misurato rispetto alla posizione di riposo, presa dai primi 12 fotogrammi; riaccendere «Testa» la ricalibra.
- **Cenni** (`NodTempo`): quattro cenni a passo regolare danno il tempo, fra 60 e 180 BPM.

## Due persone (`people.js`)
- Il secondo viso deve restare inquadrato circa 1,2 s ed essere almeno metà del primo; se esce, dopo 2,5 s si torna a una persona.
- Chi sta a sinistra ha la bocca, chi sta a destra la testa. Lo scambio avviene solo se le due persone si scambiano davvero di posto.
- Una mano appartiene a chi punta l'avambraccio; una mano che sta pizzicando non cambia proprietario.
- Le due metà dell'immagine (ciascuna il 65% della larghezza) hanno un modello proprio, perché le mani lontane sono piccole. Su computer lenti le metà si alternano.
- Fino a quattro mani. «Solo io» segue una persona sola. Su schermi piccoli si è sempre in uno.
