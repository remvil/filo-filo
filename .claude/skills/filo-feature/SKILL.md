---
name: filo-feature
description: Sviluppare una novità o correggere un bug nel codice di Filo Filo, partendo da una issue di GitHub.
---

# Sviluppo

Una issue per thread. La issue è il tuo contesto: se manca qualcosa che cambia il risultato, chiedi prima di scrivere codice.

1. Leggi la issue, poi in `docs/agents/architecture.md` le righe dei file coinvolti. Apri solo quei file.
2. Di' in una frase cosa farai. Lavora su un ramo `feat/N-nome` o `fix/N-nome`.
3. Logica nuova nei file senza DOM, con un test in `test/`. Per un bug, prima il test che lo riproduce.
4. `npm test`. Se cambia qualcosa che si vede, provalo in un browser headless con il mouse e **mostra uno screenshot a remvil: aspetta il suo ok**.
5. `git fetch`, rebase su `origin/main`, di nuovo `npm test`, push su `main`. Niente pull request, salvo richiesta. Se il rebase va in conflitto su logica altrui, fermati e chiedi.
6. Se hai aggiunto, tolto o rinominato file o contratti, aggiorna `architecture.md` nello stesso commit. Non toccare altri documenti.
7. Chiudi con un commento sulla issue (schema sotto). Se cambia ciò che l'utente vede o fa, etichetta `docs-needed`. Se serve una prova vera, etichetta `needs-device` e lascia la issue aperta; altrimenti chiudila.

```
Fatto: …
File: …
Per il manuale: … (o «niente»)
Decisione da ricordare: … (o «nessuna»)
Da provare dal vivo: … (o «niente»)
```

Limiti: webcam, audio reale, telefoni e Safari qui non si provano. Di' sempre cosa è simulato.
Un problema estraneo alla issue: segnalalo nel resoconto, non correggerlo.
Resoconto al coordinatore: al massimo 8 righe, senza codice.
