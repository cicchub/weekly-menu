# Weekly Menu

Un'app per il telefono (PWA) per seguire il piano alimentare della settimana: la giornata con i pasti e i valori,
la settimana, la lista della spesa nell'ordine dei reparti, l'anagrafica degli alimenti.

Il piano non si prepara nell'app: si prepara in una chat con Claude, che segue [FORMATO.md](FORMATO.md), e si importa
in «Settimana → Importa».

L'app è pubblicata con GitHub Pages da questo repository (ramo `main`). I dati stanno nella memoria del telefono e,
se lo colleghi nelle Impostazioni, in un repository GitHub **privato** separato (per esempio `weekly-menu-dati`).

## File

| File | Cosa contiene |
|---|---|
| `index.html` | la pagina, tutto il CSS (colori in variabili, chiaro e scuro) e la Content Security Policy |
| `app.js` | l'interfaccia: pagine, pannelli, gesti |
| `piano.js` | la logica senza interfaccia: importazione, totali, obiettivi, spesa, unità, ricerca, consigli, ricette nei pasti. Si prova con Node |
| `archivio.js` | la memoria del telefono, l'unione delle modifiche e la sincronizzazione con GitHub |
| `icone.js` | le icone di [Lucide](https://lucide.dev) 1.77.0 usate dall'app, con la loro licenza |
| `sw.js` | il service worker: l'app si apre anche senza rete |
| `ocr/` | Tesseract.js 7.0.0 per «Leggi dall'etichetta», con le licenze (vedi `ocr/LEGGIMI.txt`) |
| `manifest.json`, `icon.png` | nome e icona dell'app nella schermata Home |
| `FORMATO.md` | il formato del piano da importare, per la chat con Claude |
| `prove/` | le prove automatiche e un finto GitHub per provare l'app (vedi `prove/LEGGIMI.md`) |

## Regole del codice

- Nessun passaggio di compilazione e nessuna dipendenza da installare: i file si pubblicano così come sono.
- Nessuna libreria scaricata a ogni apertura da altri siti: Lucide è dentro `icone.js`, Tesseract è nella cartella `ocr/`,
  entrambi con la versione fissata.
- Niente emoji: al loro posto le icone di `icone.js`.
- I testi dell'app sono in italiano; un numero che manca si vede come «–», mai come «undefined» o «NaN».

## Dati

- Nella memoria del telefono le chiavi iniziano con `wm1:`: i file dei dati sono in `wm1:file:<percorso>`.
- Sul repository privato i file sono gli stessi: `alimenti.json`, `obiettivi.json`, `giornate/AAAA-MM.json`,
  `settimane/AAAA-MM-GG.json`, `spesa.json`, `foto/<alimento>.json`. Il loro formato è descritto nel `LEGGIMI.md` che l'app
  scrive in quel repository (il testo è in `archivio.js`). Ogni file ha un numero `schema`.
- Per collegare GitHub serve un token «fine-grained» limitato al solo repository dei dati, con «Contents: Read and write».
  Il token resta nella memoria del telefono e non finisce mai nei file, nei messaggi o nei commit. Tutte le pagine di
  `<utente>.github.io` condividono la stessa memoria del browser: per questo è meglio un token che vede solo quel repository.
- Gli obiettivi di partenza nel codice sono generici: quelli veri sono in `obiettivi.json`.

## Provare

```
node prove/test-piano.js
node prove/test-archivio.js
node prove/test-testi.js
node prove/finto-github.js 8767
```

L'ultimo comando apre l'app su http://127.0.0.1:8767 con un finto GitHub: le istruzioni sono in `prove/LEGGIMI.md`.

## Pubblicare

1. Cambia `VERSIONE` in `sw.js`, così i telefoni buttano la copia vecchia dei file.
2. Se aggiungi un file che la pagina carica, aggiungilo all'elenco `FILE` in `sw.js`.
3. Se l'app deve parlare con un sito nuovo, aggiungilo alla Content Security Policy in `index.html`.
4. Se aggiungi un'icona, prendila da Lucide e aggiorna l'elenco in cima a `icone.js`.
5. Se cambi la versione di Tesseract, cambia anche il nome della cache `OCR` in `sw.js`.
6. Fai passare le prove, poi unisci in `main`: GitHub Pages pubblica in circa un minuto. Sul telefono il codice nuovo
   arriva alla riapertura dell'app.
