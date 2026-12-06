# Prove di Weekly Menu

Servono a controllare la logica dell'app (`piano.js`), il salvataggio e la sincronizzazione (`archivio.js`) senza toccare
il vero GitHub. Non fanno parte dell'app: il telefono non le scarica.

## Test automatici

Dalla cartella del repository, con Node 18 o più recente:

```
node prove/test-piano.js
node prove/test-archivio.js
node prove/test-testi.js
```

Alla fine ogni file scrive quante prove sono riuscite e quante fallite; se una fallisce, il comando termina con un errore.

`test-piano.js` prova la logica di `piano.js`:
- l'esempio di `FORMATO.md` letto senza errori, così il documento e l'app restano allineati;
- l'importazione: riconoscimento degli alimenti (codice a barre, nome identico, nome simile con la domanda, nomi con e
  senza la marca tra parentesi, nomi precedenti, il nome attuale che vince su un nome precedente), errori del testo,
  virgolette tipografiche, nomi dei pasti scritti in altro modo, tipi di giornata;
- piani di quanti giorni vuoi (anche a cavallo di settimane, mesi e anni), con le date valide e in ordine; la
  sostituzione dei soli giorni del piano, con i pasti già mangiati che restano; le preparazioni di un piano di prima che
  perdono le schiscette dei giorni del piano nuovo; la spesa rifatta da capo con un piano nuovo;
- gli obiettivi a intervalli e lo stato di ogni valore (in obiettivo, vicino, lontano), con il passaggio dagli obiettivi di prima;
- i consigli, compreso lo shake proteico;
- la lista della spesa: quantità e confezioni, pasti in cui si mangia («e altri N»), reparti modificabili e ordine
  ricordato, righe cancellate e «Annulla», righe spuntate che si cancellano un’ora dopo la spunta;
- le modifiche non retroattive: i pasti mangiati e i giorni passati tengono i valori di allora;
- le unità di misura (grammi, millilitri, pezzi), la ricerca tollerante e la lettura del testo dell'etichetta;
- la regola dei nomi «Nome alimento (Marca)»;
- il reparto proposto per gli alimenti nuovi, a mano e dall'importazione;
- le ricette dentro i pasti: importazione (pasto e alternative, errori, piani senza ricette), alimenti dentro e fuori,
  totali, spesa e preparazioni che li contano, eliminazione con «Annulla», scambio con un'alternativa.

`test-archivio.js` prova l'unione delle modifiche, con le stesse regole che usa l'app (anche per le ricette nei pasti), e la sincronizzazione con un finto
GitHub in memoria: primo collegamento, telefono nuovo, modifiche da due dispositivi, conflitti, invii incrociati, token
rifiutato, troppe richieste, ripristino da copia, repository vuoto, file rovinato sul telefono o su GitHub, LEGGIMI da
aggiornare, numero di chiamate a GitHub, dati arrivati mentre un pannello è aperto, rete che si blocca a metà risposta,
GitHub giù, telefono senza connessione, memoria piena prima di una scelta, file cancellato su GitHub.

`test-testi.js` controlla che nel codice non ci siano emoji, che ogni icona usata sia presente in `icone.js` e che i macro
compaiano sempre nell'ordine delle etichette (calorie, grassi, carboidrati, fibre, proteine) nel codice, nei documenti e
nelle prove. Controlla anche che i file dell'app si leggano senza errori di scrittura (uno così lascia lo schermo bianco).

## Prova nel browser

```
node prove/finto-github.js 8767
```

Apre l'app su http://127.0.0.1:8767 insieme a un finto GitHub. Per collegarla, nella console del browser:

```
localStorage.setItem('wm1:api-prova', location.origin + '/finto-github')
```

poi ricarica e, nelle Impostazioni, usa il token di prova `token-di-prova`. L'app usa il finto GitHub solo su localhost
o 127.0.0.1: sul sito pubblicato parla sempre con il vero GitHub.

Prima di ricaricare dopo una modifica al codice, togli il service worker (Strumenti per sviluppatori → Application →
Service workers → Unregister), altrimenti può arrivare la copia vecchia dei file.

Comandi del finto GitHub, utili durante le prove:

- `/finto-github/_prova/reset`: repository con il solo README (`reset?readme=0`: repository vuoto)
- `/finto-github/_prova/token?ok=0`: rifiuta il token (`ok=1` per riaccettarlo)
- `/finto-github/_prova/limite?n=1`: risponde "troppe richieste"
- `/finto-github/_prova/ritardo?ms=500`: risponde in ritardo
- `/finto-github/_prova/giu?on=1`: non risponde più (`on=0` per tornare normale)
- `/finto-github/_prova/scrivi` (POST): modifica dei file come da un altro dispositivo, con corpo
  `{"files": {"percorso": "testo"}, "message": "..."}` (testo `null` per cancellare un file)
- `/finto-github/_prova/stato`: file e commit attuali
