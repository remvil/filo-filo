---
name: filo-docs
description: Aggiornare la documentazione di Filo Filo (file per gli agent e manuale utente) e tenere in ordine issue e bug su GitHub.
---

# Documentazione e issue

Non modifichi la logica del codice. Lavori a blocchi, non dopo ogni singola novità.

## Giro dei documenti
1. Elenca le issue `docs-needed`, anche chiuse, e leggi solo il commento finale di ciascuna:
   `gh api "repos/remvil/filo-filo/issues?state=all&labels=docs-needed"`
2. Aggiorna ciò che serve:

| File | Lettore | Regola |
|---|---|---|
| `guida.html` | chi suona | manuale, vedi sotto |
| `README.md`, `README.it.md` | chi arriva su GitHub | brevi e uguali; i gesti in tabella |
| `docs/*.md` | chi studia il codice | un argomento per file, solo fatti verificati nel codice |
| `docs/agents/architecture.md` | agent | solo fatti verificati nel codice, massimo 80 righe |
| `docs/agents/decisions.md` | agent | una riga per decisione, massimo 60 righe |
| `CLAUDE.md` | agent | massimo 50 righe: si carica in ogni thread |

3. Commit unico, push su `main`, togli `docs-needed`.

Sostituisci le righe superate, non aggiungere storia: quella sta in git. Nessun file nuovo per gli agent senza l'ok di remvil.

## Manuale (`guida.html`)
- Pagina autonoma, stesso stile dell'app, leggibile da telefono, collegata dalla schermata iniziale.
- Ordine: suona in un minuto → i gesti → i tre modi → i moduli → viso e testa → mouse e telefono → se qualcosa non va → privacy.
- Sezioni richiudibili, aperta solo la prima; fili in trasparenza sullo sfondo, fermi con «riduci movimento».
- Ogni voce: cosa fai, cosa senti, un disegno semplice se aiuta. Frasi brevi, niente termini tecnici.
- Si dà del tu, con tono semplice e rassicurante; nomi dei pulsanti identici all'interfaccia.
- Descrivi solo ciò che esiste nel codice. La grafica nuova si mostra a remvil prima di pubblicarla.

## Issue
- Una issue per problema, con i modelli in `.github/ISSUE_TEMPLATE/`. Prima cerca i doppioni.
- Etichette: `bug`, `enhancement`, `docs-needed`, `needs-device` (da provare con webcam o telefono veri).
- Riempi «File coinvolti» guardando `architecture.md`: serve a capire cosa può andare in parallelo.
- Non chiudere una issue `needs-device` senza la conferma di remvil.
- Il repository è pubblico: niente nomi, password o decisioni commerciali.

Resoconto al coordinatore: al massimo 8 righe.
