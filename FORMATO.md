# Formato del piano settimanale

Weekly Menu non genera il menu da sola. Ogni settimana il piano si prepara in una chat con Claude, poi si incolla nell'app,
nella sezione **Importa**. Questo documento descrive il testo da incollare: Claude lo deve seguire alla lettera.

## Istruzioni per Claude

### Prima di scrivere il piano

Leggi due file del repository privato dei dati, `weekly-menu-dati`:

- **`alimenti.json`**: l'anagrafica.
  - `reparti`: l'elenco dei reparti del supermercato, nell'ordine della lista della spesa. L'utente lo cambia nell'app.
  - Per ogni alimento:
    - `nome`, nella forma «Nome alimento (Marca)», per esempio «Yogurt greco bianco 0% (Esselunga)»; senza marca solo il nome, per esempio «Banana»;
    - `nomi_precedenti`, se c'è: i nomi di prima di una revisione. Usa sempre `nome`;
    - i valori `per_100g`, cioè kcal e grammi di grassi, carboidrati, fibre e proteine (per i liquidi in ml, sono per 100 ml);
    - `porzione_g`, la quantità che si mette di solito in un pasto;
    - `confezione_g`, il peso di una confezione;
    - `reparto`, uno di `reparti`;
    - `unita`, se c'è: `"ml"` per i liquidi, oppure un oggetto per gli alimenti a pezzi (vedi la regola 10);
    - `codice_a_barre`;
    - `foto`.
- **`obiettivi.json`**: per ogni tipo di giornata (per esempio `riposo` e `palestra`: i tipi sono quelli scritti nel file),
  calorie e grammi di grassi, carboidrati, fibre e proteine come **intervallo**, con `min` e `max`.
  Per esempio `"proteine": {"min": 100, "max": 120}`.

L'app dà a ogni valore uno stato:

- **In obiettivo**: dentro l'intervallo.
- **Vicino**: fuori di poco, e va bene così. «Di poco» vuol dire fino al 5% per le calorie e fino al 10% per i macro, calcolati
  sul limite superato (sono i campi `vicino.kcal_percento` e `vicino.macro_percento`). Con le proteine da 100 a 120 g, sono vicine
  da 90 a 100 g e da 120 a 132 g.
- **Lontano**: oltre.

Valgono sempre gli intervalli scritti in `obiettivi.json`: possono cambiare nel tempo.

Usa gli alimenti dell'anagrafica quando puoi. Alcuni li crea l'utente a mano nell'app (`"fonte": "manuale"`): valgono come gli altri.

Per un alimento che non c'è, ricava i valori per 100 g dalla foto della tabella nutrizionale che ti viene data, e mettilo in
`alimenti_nuovi`. Cerca poi online una foto dell'alimento e scrivi il link in `foto`.

### Regole

1. **Rispondi con il solo JSON**, in un unico blocco di codice. Niente commenti dentro il JSON: il JSON non li ammette.
2. **I due campi fissi**: `"formato": "weekly-menu-piano"` e `"versione": 1`.
3. **Le date del piano**: `settimana.dal` e `settimana.al` sono il primo e l'ultimo giorno del piano, nel formato `AAAA-MM-GG`.
   - Il piano copre tutti i giorni che chiede l'utente: per esempio la domenica di oggi più tutta la settimana dopo
     (8 giorni), anche a cavallo di due settimane o di due mesi, oggi compreso. Non c'è un limite.
   - `al` non viene prima di `dal`.
   - In `giorni` c'è un elemento per ogni data, senza ripetizioni.
4. **Il tipo di giornata**: `tipo` è uno di quelli di `obiettivi.json` (per esempio `riposo` o `palestra`).
   - `serata_impegnata` è `true` o `false`.
5. **I pasti sono sempre cinque, con queste chiavi**: `colazione`, `spuntino_mattina`, `pranzo`, `spuntino_pomeriggio`, `cena`.
6. **Gli alimenti di un pasto**: ogni alimento è `{"nome": "...", "grammi": numero}`.
   - **Il nome è identico a quello di `alimenti.json`**, oppure a quello di un alimento in `alimenti_nuovi`.
   - Se conosci il codice a barre aggiungi `"codice_a_barre": "..."`, tra virgolette.
   - I grammi si riferiscono all'alimento così com'è descritto in anagrafica: crudo, se i valori sono da crudo.
7. **Le ricette** (facoltative): dentro un pasto, una ricetta è un titolo che raggruppa alcuni alimenti del pasto, con i passaggi
   per prepararla, come una sezione nelle righe di un ordine. Non è un'anagrafica: esiste solo in quel pasto.
   - `ricette` è un elenco; ogni ricetta ha `nome` e i suoi `alimenti`, nello stesso formato della regola 6.
   - Facoltativi: `passaggi`, un elenco di frasi brevi, una per passaggio, nell'ordine in cui si fanno; `tempo_min`, i minuti
     in tutto; `dosi`, per quante persone o porzioni (per esempio `2`); `note`.
   - Gli alimenti fuori dalle ricette restano in `alimenti`. Un pasto può avere più ricette, e anche solo ricette.
   - Gli alimenti di una ricetta contano come gli altri: nei totali, nella lista della spesa e nelle preparazioni.
   - Anche un'alternativa può avere `ricette`, nello stesso modo.
8. **Le alternative**: un pasto può avere fino a **2** `alternative`, ognuna con i suoi `alimenti`.
   - Le alternative non entrano nella lista della spesa.
9. **Il pasto libero** (pizza, cena fuori): `"libero": true`, una `descrizione` breve e la `stima` dei macro del pasto intero.
   - La stima ha `kcal`, `grassi`, `carboidrati`, `fibre` e `proteine`.
   - Niente `alimenti` e niente `alternative`.
10. **Gli alimenti nuovi**: ognuno ha `nome`, sempre nella forma «Nome alimento (Marca)»: prima che cos'è, poi la marca tra parentesi
   (per esempio «Burro di arachidi (Whole Earth)»); senza marca solo il nome («Banana»). Poi i valori `per_100g` (`kcal`, `grassi`, `carboidrati`, `fibre`, `proteine`) e `porzione_g`. Poi, se li conosci:
   - `confezione_g`, il peso netto di una confezione, che serve a contare le confezioni da comprare;
   - `codice_a_barre`;
   - `reparto`;
   - `foto`;
   - `unita`, facoltativa: `"ml"` per i liquidi, oppure, per gli alimenti che si contano a pezzi,
     `{"singolare": "uovo", "plurale": "uova", "peso_g": 55}` con il peso di un pezzo. Senza `unita` (o con `"g"`) l'alimento è in grammi.
     L'app mostra le quantità in quell'unità («2 uova»), ma **nei pasti le quantità restano sempre in `grammi`**:
     per due uova da 55 g scrivi `"grammi": 110`. Per un alimento in ml, `grammi` vale come millilitri.
   
   Un alimento già in anagrafica non va rimesso tra i nuovi.
11. **Il reparto** è uno dei nomi in `reparti` di `alimenti.json`, scritto esattamente così. Se nessuno va bene, usa «Altro»,
    che c'è sempre. Un reparto che non c'è finisce in «Altro». Se `reparti` non c'è ancora, i reparti sono «Frutta e verdura»,
    «Pesce», «Salumi, formaggi, latticini e uova», «Carne» e «Altro».
12. **La foto** è il link diretto a un'immagine (`https://…`): aprendolo deve comparire l'immagine, non una pagina.
    - **Prodotti con codice a barre**: usa l'immagine del prodotto di Open Food Facts, il campo `image_front_small_url` di
      `https://world.openfoodfacts.org/api/v2/product/<codice>.json`. È un link `https://images.openfoodfacts.org/…`.
    - **Alimenti freschi**: usa un'immagine di Wikimedia Commons nel formato
      `https://upload.wikimedia.org/wikipedia/commons/thumb/…/250px-….jpg`.
    
    Questi due siti permettono all'app di salvare la foto nei dati. Con altri siti la foto si vede solo con la rete, se si vede.
13. **Le preparazioni** dicono quando cucinare (`data`), cosa (`piatti[].nome`), con quali alimenti (`alimenti`, i nomi) e per quali pasti (`per`).
    - `titolo` è facoltativo: un nome breve per la sessione, per esempio `"Domenica pomeriggio"`.
    - `per` è un elenco di `{"data", "pasto"}`.
    - Le quantità non servono: l'app le calcola dai pasti, sia il totale da cucinare sia quanto mettere in ogni schiscetta.
14. **I macro li calcola l'app** dall'anagrafica. Non scrivere i totali dei pasti o dei giorni.
    - Fa eccezione la stima dei pasti liberi.
    - Tieni ogni valore di ogni giornata **dentro il suo intervallo**. «Vicino» è accettabile; «lontano» no.

## Cosa fa l'app quando importi

- **Riconosce gli alimenti**:
  1. prima dal codice a barre;
  2. poi dal nome identico, senza contare maiuscole, accenti e punteggiatura: «Yogurt greco 0% Esselunga» e
     «Yogurt greco 0% (Esselunga)» sono lo stesso nome. Vale anche un nome precedente (`nomi_precedenti`).
  
  Se un nome è solo simile a uno dell'anagrafica, chiede se è lo stesso alimento. Un alimento sconosciuto e senza valori è un errore.
- **Non crea doppioni.** Un alimento «nuovo» già presente in anagrafica completa solo quello che manca (foto, codice a barre,
  confezione, reparto, unità). I valori restano quelli dell'anagrafica.
- **Propone il reparto** di un alimento nuovo senza `reparto`: quello degli alimenti dell'anagrafica con parole del nome in
  comune («Fusi di pollo» va dove sta «Petto di pollo»), altrimenti quello delle parole più comuni (pollo → «Carne»,
  salmone → «Pesce», yogurt → «Salumi, formaggi, latticini e uova», zucchine → «Frutta e verdura»), se quel reparto esiste;
  altrimenti «Altro». Il reparto scritto nel piano vince sempre.
- **Mostra un riepilogo** e salva solo dopo la conferma:
  - alimenti nuovi;
  - alimenti riconosciuti;
  - lo stato di ogni giornata: in obiettivo, vicino o lontano, con il motivo;
  - errori e avvisi.
- **Se alcuni di quei giorni hanno già dei pasti**, dice quali e chiede se sostituirli: cambiano solo quei giorni.
  I pasti segnati come già mangiati restano com'erano.
- **Le preparazioni di un piano di prima** che riguardano i giorni del piano nuovo perdono quelle schiscette: ora le
  preparazioni di quei giorni sono quelle del piano nuovo.
- **Rifà la lista della spesa** dal piano importato, con il totale per ogni alimento e le confezioni da comprare. Le righe
  di un piano di prima non si sommano a quelle nuove: le sostituiscono.
  - Restano fuori pasti liberi, alternative e pasti già mangiati.
  - Le righe scritte a mano restano.

## Esempio completo

Otto giorni, da domenica a domenica: il giorno in cui si prepara il piano e tutta la settimana dopo. Con:
- giornate di palestra e di riposo;
- una serata impegnata;
- una colazione e una cena con alternative;
- una cena libera;
- una ricetta, con i passaggi, nel pranzo di martedì;
- due sessioni di preparazione.

È il primo piano, con l'anagrafica ancora vuota: per questo tutti gli alimenti sono in `alimenti_nuovi`. Dalla settimana dopo
basta usare i nomi di `alimenti.json`, e in `alimenti_nuovi` vanno solo quelli davvero nuovi.

I codici a barre dell'esempio sono finti: iniziano con 2, la serie dei codici a uso interno dei negozi.

```json
{
  "formato": "weekly-menu-piano",
  "versione": 1,
  "settimana": {"dal": "2026-11-15", "al": "2026-11-22"},
  "giorni": [
    {
      "data": "2026-11-15",
      "tipo": "riposo",
      "serata_impegnata": false,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Yogurt greco 0%", "grammi": 240},
            {"nome": "Fiocchi d'avena", "grammi": 60},
            {"nome": "Banana", "grammi": 130}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Yogurt greco 0%", "grammi": 170}, {"nome": "Mandorle", "grammi": 15}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Riso basmati", "grammi": 130},
            {"nome": "Petto di pollo", "grammi": 160},
            {"nome": "Zucchine", "grammi": 180},
            {"nome": "Olio extravergine d'oliva", "grammi": 25}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Pane integrale", "grammi": 80},
            {"nome": "Tonno al naturale", "grammi": 40}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 80},
            {"nome": "Ceci cotti", "grammi": 110},
            {"nome": "Tonno al naturale", "grammi": 40},
            {"nome": "Olio extravergine d'oliva", "grammi": 20}
          ]
        }
      }
    },
    {
      "data": "2026-11-16",
      "tipo": "palestra",
      "serata_impegnata": false,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Yogurt greco 0%", "grammi": 240},
            {"nome": "Fiocchi d'avena", "grammi": 40},
            {"nome": "Banana", "grammi": 150}
          ],
          "alternative": [
            {
              "alimenti": [
                {"nome": "Uova", "grammi": 120},
                {"nome": "Pane integrale", "grammi": 100},
                {"nome": "Mela", "grammi": 180}
              ]
            }
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Mela", "grammi": 180}, {"nome": "Mandorle", "grammi": 10}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Riso basmati", "grammi": 210},
            {"nome": "Petto di pollo", "grammi": 140},
            {"nome": "Zucchine", "grammi": 200},
            {"nome": "Olio extravergine d'oliva", "grammi": 15}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Pane integrale", "grammi": 40},
            {"nome": "Tonno al naturale", "grammi": 60}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 110},
            {"nome": "Salmone", "grammi": 130},
            {"nome": "Spinaci surgelati", "grammi": 140},
            {"nome": "Olio extravergine d'oliva", "grammi": 20}
          ]
        }
      }
    },
    {
      "data": "2026-11-17",
      "tipo": "palestra",
      "serata_impegnata": true,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Uova", "grammi": 120},
            {"nome": "Pane integrale", "grammi": 90},
            {"nome": "Mela", "grammi": 190}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Yogurt greco 0%", "grammi": 170}, {"nome": "Mandorle", "grammi": 15}]
        },
        "pranzo": {
          "ricette": [
            {
              "nome": "Pollo al forno con riso e zucchine",
              "tempo_min": 35,
              "dosi": 1,
              "passaggi": [
                "Accendi il forno a 200 gradi.",
                "Taglia le zucchine a rondelle e il pollo a pezzi, condisci con l'olio.",
                "Inforna per 25 minuti, girando a metà.",
                "Intanto cuoci il riso in acqua salata."
              ],
              "note": "Si prepara la domenica per tre schiscette.",
              "alimenti": [
                {"nome": "Riso basmati", "grammi": 200},
                {"nome": "Petto di pollo", "grammi": 160},
                {"nome": "Zucchine", "grammi": 120},
                {"nome": "Olio extravergine d'oliva", "grammi": 15}
              ]
            }
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Fiocchi di latte", "grammi": 150},
            {"nome": "Fiocchi d'avena", "grammi": 60}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 90},
            {"nome": "Ceci cotti", "grammi": 60},
            {"nome": "Tonno al naturale", "grammi": 40},
            {"nome": "Olio extravergine d'oliva", "grammi": 15}
          ]
        }
      }
    },
    {
      "data": "2026-11-18",
      "tipo": "palestra",
      "serata_impegnata": false,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Yogurt greco 0%", "grammi": 240},
            {"nome": "Fiocchi d'avena", "grammi": 40},
            {"nome": "Banana", "grammi": 150}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Mela", "grammi": 180}, {"nome": "Mandorle", "grammi": 10}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Riso basmati", "grammi": 210},
            {"nome": "Petto di pollo", "grammi": 140},
            {"nome": "Zucchine", "grammi": 200},
            {"nome": "Olio extravergine d'oliva", "grammi": 15}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Pane integrale", "grammi": 40},
            {"nome": "Tonno al naturale", "grammi": 60}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 110},
            {"nome": "Salmone", "grammi": 130},
            {"nome": "Spinaci surgelati", "grammi": 140},
            {"nome": "Olio extravergine d'oliva", "grammi": 20}
          ]
        }
      }
    },
    {
      "data": "2026-11-19",
      "tipo": "riposo",
      "serata_impegnata": false,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Uova", "grammi": 110},
            {"nome": "Pane integrale", "grammi": 80},
            {"nome": "Mela", "grammi": 180}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Yogurt greco 0%", "grammi": 170}, {"nome": "Mandorle", "grammi": 10}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Riso basmati", "grammi": 150},
            {"nome": "Petto di pollo", "grammi": 170},
            {"nome": "Zucchine", "grammi": 200},
            {"nome": "Olio extravergine d'oliva", "grammi": 20}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Fiocchi di latte", "grammi": 150},
            {"nome": "Fiocchi d'avena", "grammi": 50}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 80},
            {"nome": "Ceci cotti", "grammi": 110},
            {"nome": "Tonno al naturale", "grammi": 50},
            {"nome": "Olio extravergine d'oliva", "grammi": 15}
          ],
          "alternative": [
            {
              "alimenti": [
                {"nome": "Pasta integrale", "grammi": 80},
                {"nome": "Salmone", "grammi": 150},
                {"nome": "Spinaci surgelati", "grammi": 200},
                {"nome": "Olio extravergine d'oliva", "grammi": 10}
              ]
            },
            {
              "alimenti": [
                {"nome": "Uova", "grammi": 180},
                {"nome": "Pane integrale", "grammi": 80},
                {"nome": "Spinaci surgelati", "grammi": 200},
                {"nome": "Olio extravergine d'oliva", "grammi": 10}
              ]
            }
          ]
        }
      }
    },
    {
      "data": "2026-11-20",
      "tipo": "palestra",
      "serata_impegnata": false,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Yogurt greco 0%", "grammi": 240},
            {"nome": "Fiocchi d'avena", "grammi": 40},
            {"nome": "Banana", "grammi": 150}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Mela", "grammi": 180}, {"nome": "Mandorle", "grammi": 10}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Riso basmati", "grammi": 210},
            {"nome": "Petto di pollo", "grammi": 140},
            {"nome": "Zucchine", "grammi": 200},
            {"nome": "Olio extravergine d'oliva", "grammi": 15}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Pane integrale", "grammi": 40},
            {"nome": "Tonno al naturale", "grammi": 60}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 110},
            {"nome": "Salmone", "grammi": 130},
            {"nome": "Spinaci surgelati", "grammi": 140},
            {"nome": "Olio extravergine d'oliva", "grammi": 20}
          ]
        }
      }
    },
    {
      "data": "2026-11-21",
      "tipo": "riposo",
      "serata_impegnata": true,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Uova", "grammi": 170},
            {"nome": "Pane integrale", "grammi": 80},
            {"nome": "Mela", "grammi": 180}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Mela", "grammi": 180}, {"nome": "Mandorle", "grammi": 10}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 90},
            {"nome": "Tonno al naturale", "grammi": 170},
            {"nome": "Zucchine", "grammi": 190},
            {"nome": "Olio extravergine d'oliva", "grammi": 5}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Fiocchi di latte", "grammi": 190},
            {"nome": "Fiocchi d'avena", "grammi": 30}
          ]
        },
        "cena": {
          "libero": true,
          "descrizione": "Pizza con gli amici",
          "stima": {"kcal": 900, "grassi": 30, "carboidrati": 115, "fibre": 6, "proteine": 35}
        }
      }
    },
    {
      "data": "2026-11-22",
      "tipo": "riposo",
      "serata_impegnata": false,
      "pasti": {
        "colazione": {
          "alimenti": [
            {"nome": "Yogurt greco 0%", "grammi": 240},
            {"nome": "Fiocchi d'avena", "grammi": 60},
            {"nome": "Banana", "grammi": 130}
          ]
        },
        "spuntino_mattina": {
          "alimenti": [{"nome": "Yogurt greco 0%", "grammi": 170}, {"nome": "Mandorle", "grammi": 15}]
        },
        "pranzo": {
          "alimenti": [
            {"nome": "Riso basmati", "grammi": 130},
            {"nome": "Petto di pollo", "grammi": 160},
            {"nome": "Zucchine", "grammi": 180},
            {"nome": "Olio extravergine d'oliva", "grammi": 25}
          ]
        },
        "spuntino_pomeriggio": {
          "alimenti": [
            {"nome": "Pane integrale", "grammi": 80},
            {"nome": "Tonno al naturale", "grammi": 40}
          ]
        },
        "cena": {
          "alimenti": [
            {"nome": "Pasta integrale", "grammi": 80},
            {"nome": "Ceci cotti", "grammi": 110},
            {"nome": "Tonno al naturale", "grammi": 40},
            {"nome": "Olio extravergine d'oliva", "grammi": 20}
          ]
        }
      }
    }
  ],
  "preparazioni": [
    {
      "data": "2026-11-15",
      "titolo": "Domenica pomeriggio",
      "piatti": [
        {
          "nome": "Pollo al forno con riso e zucchine",
          "alimenti": ["Petto di pollo", "Riso basmati", "Zucchine"],
          "per": [
            {"data": "2026-11-16", "pasto": "pranzo"},
            {"data": "2026-11-17", "pasto": "pranzo"},
            {"data": "2026-11-18", "pasto": "pranzo"}
          ]
        }
      ]
    },
    {
      "data": "2026-11-18",
      "titolo": "Mercoledì sera",
      "piatti": [
        {
          "nome": "Pollo al forno con riso e zucchine",
          "alimenti": ["Petto di pollo", "Riso basmati", "Zucchine"],
          "per": [
            {"data": "2026-11-19", "pasto": "pranzo"},
            {"data": "2026-11-20", "pasto": "pranzo"}
          ]
        },
        {
          "nome": "Pasta e ceci",
          "alimenti": ["Pasta integrale", "Ceci cotti"],
          "per": [
            {"data": "2026-11-19", "pasto": "cena"},
            {"data": "2026-11-22", "pasto": "cena"}
          ]
        }
      ]
    }
  ],
  "alimenti_nuovi": [
    {
      "nome": "Yogurt greco 0%",
      "codice_a_barre": "2000000000015",
      "per_100g": {"kcal": 57, "grassi": 0.2, "carboidrati": 3.6, "fibre": 0, "proteine": 10},
      "porzione_g": 170,
      "confezione_g": 500,
      "reparto": "Salumi, formaggi, latticini e uova"
    },
    {
      "nome": "Fiocchi d'avena",
      "per_100g": {"kcal": 372, "grassi": 7, "carboidrati": 58.7, "fibre": 10, "proteine": 13.5},
      "porzione_g": 50,
      "confezione_g": 500,
      "reparto": "Altro"
    },
    {
      "nome": "Banana",
      "per_100g": {"kcal": 89, "grassi": 0.3, "carboidrati": 22.8, "fibre": 2.6, "proteine": 1.1},
      "porzione_g": 120,
      "reparto": "Frutta e verdura",
      "foto": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Banana-Single.jpg/250px-Banana-Single.jpg"
    },
    {
      "nome": "Mela",
      "per_100g": {"kcal": 52, "grassi": 0.2, "carboidrati": 13.8, "fibre": 2.4, "proteine": 0.3},
      "porzione_g": 180,
      "reparto": "Frutta e verdura"
    },
    {
      "nome": "Mandorle",
      "per_100g": {"kcal": 603, "grassi": 55.3, "carboidrati": 4.6, "fibre": 12.7, "proteine": 22},
      "porzione_g": 25,
      "confezione_g": 200,
      "reparto": "Altro"
    },
    {
      "nome": "Uova",
      "per_100g": {"kcal": 128, "grassi": 8.7, "carboidrati": 0.7, "fibre": 0, "proteine": 12.4},
      "porzione_g": 60,
      "confezione_g": 360,
      "reparto": "Salumi, formaggi, latticini e uova",
      "unita": {"singolare": "uovo", "plurale": "uova", "peso_g": 60}
    },
    {
      "nome": "Pane integrale",
      "per_100g": {"kcal": 240, "grassi": 3, "carboidrati": 42, "fibre": 6.5, "proteine": 9},
      "porzione_g": 60,
      "confezione_g": 400,
      "reparto": "Altro"
    },
    {
      "nome": "Riso basmati",
      "per_100g": {"kcal": 350, "grassi": 0.8, "carboidrati": 77, "fibre": 1.5, "proteine": 8},
      "porzione_g": 80,
      "confezione_g": 1000,
      "reparto": "Altro"
    },
    {
      "nome": "Pasta integrale",
      "per_100g": {"kcal": 350, "grassi": 2.5, "carboidrati": 64, "fibre": 8, "proteine": 13},
      "porzione_g": 90,
      "confezione_g": 500,
      "reparto": "Altro"
    },
    {
      "nome": "Petto di pollo",
      "per_100g": {"kcal": 108, "grassi": 1.5, "carboidrati": 0, "fibre": 0, "proteine": 23},
      "porzione_g": 150,
      "confezione_g": 400,
      "reparto": "Carne"
    },
    {
      "nome": "Salmone",
      "per_100g": {"kcal": 185, "grassi": 12, "carboidrati": 0, "fibre": 0, "proteine": 20},
      "porzione_g": 150,
      "confezione_g": 250,
      "reparto": "Pesce"
    },
    {
      "nome": "Tonno al naturale",
      "codice_a_barre": "2000000000022",
      "per_100g": {"kcal": 103, "grassi": 0.8, "carboidrati": 0, "fibre": 0, "proteine": 24},
      "porzione_g": 80,
      "confezione_g": 240,
      "reparto": "Altro"
    },
    {
      "nome": "Zucchine",
      "per_100g": {"kcal": 17, "grassi": 0.1, "carboidrati": 1.4, "fibre": 1.2, "proteine": 1.3},
      "porzione_g": 200,
      "reparto": "Frutta e verdura"
    },
    {
      "nome": "Spinaci surgelati",
      "per_100g": {"kcal": 23, "grassi": 0.4, "carboidrati": 1.4, "fibre": 2.2, "proteine": 2.9},
      "porzione_g": 200,
      "confezione_g": 750,
      "reparto": "Altro"
    },
    {
      "nome": "Fiocchi di latte",
      "per_100g": {"kcal": 97, "grassi": 4.5, "carboidrati": 3, "fibre": 0, "proteine": 11},
      "porzione_g": 150,
      "confezione_g": 200,
      "reparto": "Salumi, formaggi, latticini e uova"
    },
    {
      "nome": "Ceci cotti",
      "per_100g": {"kcal": 120, "grassi": 2.5, "carboidrati": 14, "fibre": 6, "proteine": 7},
      "porzione_g": 150,
      "confezione_g": 240,
      "reparto": "Altro"
    },
    {
      "nome": "Olio extravergine d'oliva",
      "per_100g": {"kcal": 899, "grassi": 99.9, "carboidrati": 0, "fibre": 0, "proteine": 0},
      "porzione_g": 10,
      "confezione_g": 920,
      "reparto": "Altro"
    }
  ]
}
```
