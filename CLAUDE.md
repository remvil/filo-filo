# Filo Filo

Synth a gesti nel browser: webcam, mani e viso (MediaPipe), Web Audio, Canvas 2D.
JavaScript puro a moduli, nessuna build, nessuna dipendenza npm.
Online su https://remvil.github.io/filo-filo/ : GitHub Pages pubblica `main`, quindi **ogni push su `main` arriva subito agli utenti**.

## Comandi
- `npm start`: http://localhost:8080
- `npm test`: test di logica e testi, circa un secondo

## Dove leggere (solo ciò che serve)
| Ti serve | Apri |
|---|---|
| quale file toccare, contratti fra moduli | `docs/agents/architecture.md` |
| perché è fatto così, cosa non rimettere in discussione | `docs/agents/decisions.md` |
| cosa fare | la issue assegnata: `gh api repos/remvil/filo-filo/issues/N` |
| come funziona una parte, in esteso | `docs/README.md` (indice) |

Cerca con `grep` e leggi i file per parti. Non leggere mai `lib/` (MediaPipe, file enormi).

## Skill
- `filo-feature`: novità e bug nel codice
- `filo-docs`: documentazione, manuale utente, ordine nelle issue

## Regole
- Testi dell'interfaccia in italiano e inglese, sempre entrambi: stanno in `js/i18n.js` (`privacy.html` e `guida.html` hanno le loro due versioni). Codice, commenti, nomi di file e commit in inglese. Documenti e issue in italiano.
- Autore dei commit: `remvil`, con la sua email noreply di GitHub (la trovi in `git log`).
- `npm test` verde prima di ogni push su `main`.
- Repository pubblico: niente dati privati, password, decisioni commerciali in file, commit o issue.
- Il video non lascia mai il dispositivo. Se cambia cosa si conta, si aggiorna anche `privacy.html`.
- GitHub: API REST con `gh api`; GraphQL e `gh issue` possono non funzionare nelle sessioni cloud.
