# Privacy e statistiche

Il testo per chi usa Filo è `privacy.html`: fa fede quello. Se cambia cosa si conta o cosa si salva, va aggiornato.

## Cosa resta sul dispositivo
Immagini, suoni e video registrati. In `localStorage`:

| Chiave | Contenuto |
|---|---|
| `filo-lang` | lingua scelta |
| `filo-tuning` | scala, tonica, aggancio |
| `filo-tutorial` | guida già vista |
| `filo-scene`, `filo-scene-kept` | scena in corso e scena messa da parte |
| `filo-filo-stats` | statistiche accese o spente |

Una scena esce dal dispositivo solo se si condivide il link; un video solo se si salva o condivide.

## Statistiche
- `usage.js` decide cosa si conta; `stats.js` è il client, uguale in più app (qui non si modifica). Il servizio è a parte.
- Anonime: nessun cookie, un identificativo nuovo a ogni apertura e mai salvato.
- Si inviano: versione, sistema, dispositivo, browser, lingua, sito di provenienza o etichetta `?fr=` del link (`?da=` vale ancora), durata, scarto dall'ora universale, funzioni usate e dopo quanto.
- Si spengono dalla schermata iniziale o dal menu; con «Do Not Track» o «Global Privacy Control» non parte nulla.
- Se un blocco pubblicità ferma `stats.js`, Filo funziona lo stesso.
