/* Weekly Menu · piano.js
   Il piano della settimana preparato con Claude: lettura e controllo del testo, riconoscimento degli alimenti,
   giornate, lista della spesa, preparazioni e tolleranze. Niente interfaccia: si prova anche con Node.
   Il formato è descritto in FORMATO.md. */
(function (root) {
'use strict';

const FORMATO = 'weekly-menu-piano';
const VERSIONE = 1;
/* l'ordine dei valori è quello delle etichette: calorie, grassi, carboidrati, fibre, proteine. Vale ovunque */
const MACRO = ['kcal', 'grassi', 'carboidrati', 'fibre', 'proteine'];
const NOMI_MACRO = { kcal: 'calorie', grassi: 'grassi', carboidrati: 'carboidrati', fibre: 'fibre', proteine: 'proteine' };
const PASTI = [
  { id: 'colazione', nome: 'Colazione', ora: '08:00' },
  { id: 'spuntino_mattina', nome: 'Spuntino della mattina', ora: '10:30' },
  { id: 'pranzo', nome: 'Pranzo', ora: '13:00' },
  { id: 'spuntino_pomeriggio', nome: 'Spuntino del pomeriggio', ora: '16:30' },
  { id: 'cena', nome: 'Cena', ora: '20:00' },
];
const ID_PASTI = PASTI.map((p) => p.id);
/* i reparti sono le sezioni della lista della spesa, nell'ordine del supermercato */
const BANCO = 'Salumi, formaggi, latticini e uova';
const REPARTI = ['Frutta e verdura', 'Pesce', BANCO, 'Carne', 'Altro'];
/* i nomi di prima e quelli che Claude potrebbe ancora usare */
const ALIAS_REPARTI = {
  'frutta': 'Frutta e verdura', 'verdura': 'Frutta e verdura', 'ortofrutta': 'Frutta e verdura',
  'salumi e formaggi': BANCO, 'latticini e uova': BANCO, 'salumi': BANCO, 'formaggi': BANCO, 'latticini': BANCO, 'uova': BANCO, 'latticini e formaggi': BANCO,
  'dispensa': 'Altro', 'pane e forno': 'Altro', 'surgelati': 'Altro', 'bevande': 'Altro', 'carne e salumi': 'Carne',
};
/* i reparti si possono rinominare, riordinare, aggiungere e togliere: l'elenco in uso sta in alimenti.json → reparti.
   «Altro» c'è sempre. Le funzioni della spesa leggono l'elenco impostato con impostaReparti */
let REP = REPARTI.slice();
/* un elenco pulito: nomi senza doppioni (anche per maiuscole e accenti), «Altro» sempre presente */
function repartiValidi(l) {
  const out = [];
  for (const x of Array.isArray(l) ? l : []) {
    if (typeof x !== 'string') continue;
    const n = x.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!n || out.some((y) => normalizza(y) === normalizza(n))) continue;
    out.push(normalizza(n) === 'altro' ? 'Altro' : n);
  }
  if (!out.includes('Altro')) out.push('Altro');
  return out;
}
function impostaReparti(l) { REP = repartiValidi(l && l.length ? l : REPARTI); return REP.slice(); }
const repartiInUso = () => REP.slice();
/* gli obiettivi sono intervalli: dentro è «in obiettivo»; fuori di poco è «vicino» e va bene così; oltre è «lontano».
   «Di poco» vuol dire fino a VICINO.kcal_percento per le calorie e VICINO.macro_percento per i macro, sul limite superato */
const VICINO = { kcal_percento: 5, macro_percento: 10 };
const R = (min, max) => ({ min, max });
/* valori di partenza generici, per chi installa l'app da zero: si cambiano in Impostazioni → Obiettivi.
   Quelli di chi usa l'app sono in obiettivi.json, nel repository privato dei dati, non qui */
const OBIETTIVI_INIZIALI = {
  schema: 3,
  spiegazione: 'Per ogni tipo di giornata, kcal e grammi di grassi, carboidrati, fibre e proteine come intervallo, con min e max. Dentro l’intervallo un valore è «in obiettivo». Fuori di poco è «vicino» e va bene così: fino a vicino.kcal_percento per cento per le calorie e a vicino.macro_percento per cento per i macro, calcolati sul limite superato. Oltre è «lontano».',
  tipi: {
    riposo: { nome: 'Riposo', kcal: R(2000, 2200), grassi: R(60, 75), carboidrati: R(230, 260), fibre: R(25, 35), proteine: R(100, 120) },
    palestra: { nome: 'Palestra', kcal: R(2200, 2400), grassi: R(60, 75), carboidrati: R(270, 300), fibre: R(25, 35), proteine: R(100, 120) },
  },
  vicino: VICINO,
};
/* i valori di partenza inventati della versione 2: se sono ancora questi, si sostituiscono con quelli di partenza */
const OBIETTIVI_V2_INVENTATI = {
  riposo: { kcal: 2400, grassi: 80, carboidrati: 265, fibre: 30, proteine: 145 },
  palestra: { kcal: 2700, grassi: 80, carboidrati: 335, fibre: 30, proteine: 150 },
  apnea: { kcal: 2550, grassi: 80, carboidrati: 300, fibre: 30, proteine: 145 },
};

/* ---------- utilità ---------- */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clona = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const numero = (v) => typeof v === 'number' && isFinite(v);
const tondo = (n, d) => { const f = Math.pow(10, d || 0); return Math.round(n * f) / f; };
const virgola = (n) => String(n).replace('.', ',');
function dataValida(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d, 12);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d;
}
const chiaveData = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function spostaData(k, n) { const [y, m, d] = k.split('-').map(Number); const x = new Date(y, m - 1, d, 12); x.setDate(x.getDate() + n); return chiaveData(x); }
/* tutte le date da dal ad al, comprese: nessun limite di giorni (le date valide e in ordine fanno finire il giro) */
function dateTra(dal, al) { const out = []; if (!dataValida(dal) || !dataValida(al)) return out; for (let k = dal; k <= al; k = spostaData(k, 1)) out.push(k); return out; }
const dataBreve = (k) => k.slice(8, 10) + '/' + k.slice(5, 7);
function quantita(g) {
  if (g >= 1000) return virgola(tondo(g / 1000, g >= 10000 ? 0 : 1)) + ' kg';
  return Math.round(g) + ' g';
}

/* ---------- nomi: uguali, simili ---------- */
/* il nome e i nomi precedenti di un alimento (quelli di prima di una revisione) */
const nomiDi = (a) => [a.nome].concat(Array.isArray(a.nomi_precedenti) ? a.nomi_precedenti : []).filter((x) => typeof x === 'string' && x.trim());
const PAROLE_VUOTE = new Set(['di', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'al', 'alla', 'allo', 'ai', 'alle', 'con', 'in', 'da', 'per', 'il', 'la', 'lo', 'le', 'gli', 'un', 'una', 'uno']);
const normalizza = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const parole = (s) => normalizza(s).split(' ').filter((w) => w && (w.length > 1 || /\d/.test(w)) && !PAROLE_VUOTE.has(w));
/* due nomi sono «lo stesso nome» se hanno le stesse parole, senza maiuscole, accenti, punteggiatura e articoli */
const chiaveNome = (s) => parole(s).join(' ') || normalizza(s);
function distanza(a, b) {
  const v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prec = v[0]; v[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = v[j]; v[j] = Math.min(v[j] + 1, v[j - 1] + 1, prec + (a[i - 1] === b[j - 1] ? 0 : 1)); prec = t; }
  }
  return v[b.length];
}
/* somiglianza da 0 a 1: parole in comune, un nome contenuto nell'altro, o quasi le stesse lettere (errori di battitura) */
function somiglianza(a, b) {
  const ka = chiaveNome(a); const kb = chiaveNome(b);
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  const pa = new Set(ka.split(' ')); const pb = new Set(kb.split(' '));
  let comuni = 0; for (const w of pa) if (pb.has(w)) comuni++;
  const unione = pa.size + pb.size - comuni;
  let s = unione ? comuni / unione : 0;
  if (comuni && comuni === Math.min(pa.size, pb.size)) s = Math.max(s, 0.8);
  const r = 1 - distanza(ka, kb) / Math.max(ka.length, kb.length);
  if (r >= 0.85) s = Math.max(s, r);
  return s;
}
const SIMILE = 0.6;
function piuSimile(nome, alimenti) {
  let best = null;
  for (const [id, a] of Object.entries(alimenti || {})) {
    if (!isObj(a)) continue;
    const s = somiglianza(nome, a.nome);
    if (s >= SIMILE && (!best || s > best.s)) best = { id, s };
  }
  return best;
}
function idDaNome(nome, usati) {
  const base = normalizza(nome).replace(/ /g, '-').slice(0, 48).replace(/-+$/, '') || 'alimento';
  let id = base; let i = 2;
  while (usati.has(id)) id = base + '-' + i++;
  usati.add(id);
  return id;
}

/* ---------- nomi «Nome alimento (Marca)» ---------- */
const MARCHE = ['Esselunga', 'Prozis', 'Granarolo', 'Whole Earth', 'Hero', 'Daily Bread', 'La Pizza+1', 'Misura', 'Müller', 'Philadelphia',
  'Circe', 'Jimmy Joy', 'Tonitto', 'Smart', 'Unes', 'Coop', 'Conad', 'Lidl', 'Carrefour', 'Eurospin', 'Despar', 'Barilla', 'Mulino Bianco',
  'De Cecco', 'Rummo', 'Garofalo', 'Fage', 'Yomo', 'Alpro', 'Danone', 'Activia', 'Vitasnella', 'Parmalat', 'Zymil', 'Galbani',
  'Kinder', 'Ferrero', 'Rio Mare', 'Mareblu', 'Findus', 'Orogel', 'Bonduelle', 'Valfrutta', 'Cirio', 'Mutti', 'Knorr',
  'Pavesi', 'Wasa', 'Fiorentini', 'Kellogg\'s', 'Nestlé', 'Lindt', 'Novi', 'Ritter Sport', 'Valsoia', 'Sojasun', 'Exquisa', 'Arla',
  'Myprotein', 'Foodspring', 'Enervit', 'Lurisia', 'San Benedetto', 'Amadori', 'Fileni', 'Beretta', 'Rovagnati', 'Negroni'];
/* le marche note: l'elenco più quelle già scritte tra parentesi in anagrafica */
function marcheNote(anagrafica) {
  const out = MARCHE.slice();
  for (const a of Object.values(isObj(anagrafica) ? anagrafica : {})) {
    const m = isObj(a) && typeof a.nome === 'string' && a.nome.match(/\(([^()]+)\)\s*$/);
    if (m && !out.some((x) => normalizza(x) === normalizza(m[1]))) out.push(m[1].trim());
  }
  return out;
}
const pulisciSpazi = (t) => t.replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/\(\s+/g, '(').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').trim();
const maiuscola = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
/* la marca come parola intera, senza contare maiuscole, accenti e parentesi intorno. Ogni espressione si prepara una volta sola */
const RE_MARCHE = new Map();
function reMarca(m) {
  let re = RE_MARCHE.get(m);
  if (!re) {
    const esc = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const forma = esc.replace(/[aàá]/gi, '[aàá]').replace(/[eèé]/gi, '[eèé]').replace(/[iìí]/gi, '[iìí]').replace(/[oòó]/gi, '[oòó]').replace(/[uùúü]/gi, '[uùúü]').replace(/\\ /g, '\\s+');
    re = new RegExp('(^|[\\s,(\\-])\\(?' + forma + '\\)?(?=$|[\\s,)\\-])', 'i');
    RE_MARCHE.set(m, re);
  }
  return re;
}
/* il nome secondo la regola «Nome alimento (Marca)»: trova la marca in qualunque punto del nome e la mette in fondo tra parentesi.
   Un nome già nella forma giusta resta com'è; senza marca riconosciuta resta il nome, con l'iniziale maiuscola */
function proponiNome(nome, marche) {
  const n0 = pulisciSpazi(String(nome || ''));
  if (!n0) return n0;
  /* prima le marche dell'elenco, poi quelle imparate dalle parentesi dell'anagrafica: «Pane (integrale)» non fa diventare
     «integrale» una marca più forte di Barilla */
  const lunghe = (l) => l.slice().sort((a, b) => b.length - a.length);
  const tutte = Array.isArray(marche) ? marche : MARCHE;
  const lista = lunghe(tutte.filter((x) => MARCHE.includes(x))).concat(lunghe(tutte.filter((x) => !MARCHE.includes(x))));
  const fine = n0.match(/^(.*\S)\s*\(([^()]+)\)$/);
  if (fine) return maiuscola(pulisciSpazi(fine[1])) + ' (' + (lista.find((x) => normalizza(x) === normalizza(fine[2])) || fine[2].trim()) + ')';
  for (const m of lista) {
    const t = n0.match(reMarca(m));
    if (!t) continue;
    const resto = pulisciSpazi(n0.slice(0, t.index) + (t[1] === '(' ? '' : t[1]) + ' ' + n0.slice(t.index + t[0].length));
    if (!resto) return n0;
    return maiuscola(resto) + ' (' + m + ')';
  }
  return maiuscola(n0);
}

/* ---------- valori ---------- */
function valori(a) {
  const v = isObj(a) && isObj(a.per_100g) ? a.per_100g : {};
  const o = {}; for (const k of MACRO) o[k] = +v[k] || 0;
  return o;
}
const zero = () => ({ kcal: 0, grassi: 0, carboidrati: 0, fibre: 0, proteine: 0 });
function somma(a, b) { const o = Object.assign({}, a); for (const k of MACRO) o[k] = (o[k] || 0) + (+b[k] || 0); return o; }
function perGrammi(alimento, g) { const v = valori(alimento); const o = zero(); for (const k of MACRO) o[k] = v[k] * (+g || 0) / 100; return o; }
const vociDi = (m) => Object.entries(isObj(m) && isObj(m.alimenti) ? m.alimenti : {}).filter(([, e]) => isObj(e)).map(([id, e]) => ({ id, e })).sort((x, y) => x.id.localeCompare(y.id));
/* le modifiche alla scheda non sono retroattive: nei pasti già mangiati e nei giorni passati la voce tiene
   i valori per 100 g di allora (per_100g nella voce); le altre voci usano l'anagrafica */
function alimentoVoce(e, anagrafica) {
  if (!isObj(e)) return undefined;
  if (isObj(e.per_100g)) return { per_100g: e.per_100g };
  return isObj(anagrafica) ? anagrafica[e.cibo] : undefined;
}
function totaleVoci(alimentiPasto, anagrafica) {
  let t = zero();
  for (const e of Object.values(alimentiPasto || {})) if (isObj(e)) t = somma(t, perGrammi(alimentoVoce(e, anagrafica), e.g));
  return t;
}
const valoriUguali = (a, b) => MACRO.every((k) => (+(isObj(a) ? a[k] : 0) || 0) === (+(isObj(b) ? b[k] : 0) || 0));
/* prima di cambiare i valori di un alimento: blocca quelli vecchi nelle voci dei pasti mangiati e dei giorni prima di oggi.
   giorni = {data: giornata}; restituisce le date cambiate, da salvare */
function bloccaValori(giorni, cibo, vecchi, oggi) {
  const cambiate = []; const v = valori({ per_100g: vecchi });
  for (const [data, day] of Object.entries(isObj(giorni) ? giorni : {})) {
    if (!isObj(day) || !isObj(day.pasti)) continue;
    let ok = false;
    for (const m of Object.values(day.pasti)) {
      if (!isObj(m) || !(data < oggi || m.mangiato)) continue;
      for (const { e } of vociDi(m)) if (e.cibo === cibo && !isObj(e.per_100g)) { e.per_100g = clona(v); ok = true; }
    }
    if (ok) cambiate.push(data);
  }
  return cambiate.sort();
}
/* un pasto di oggi o futuro che torna «da mangiare» riprende i valori dell'anagrafica */
function sbloccaPasto(m) {
  let ok = false;
  for (const { e } of vociDi(m)) if (isObj(e.per_100g)) { delete e.per_100g; ok = true; }
  return ok;
}
function totalePasto(m, anagrafica) {
  if (!isObj(m)) return zero();
  if (m.libero) { const s = isObj(m.stima) ? m.stima : {}; const o = zero(); for (const k of MACRO) o[k] = +s[k] || 0; return o; }
  return totaleVoci(m.alimenti, anagrafica);
}
/* ---------- ricette dentro i pasti ----------
   m.ricette = { id: { nome, passaggi?, tempo_min?, dosi?, note?, aperta? } }; un alimento del pasto che sta in una ricetta ha
   «ricetta»: l'id. Un alimento con una ricetta che non c'è più è un alimento normale del pasto */
const ricetteDi = (m) => Object.entries(isObj(m) && isObj(m.ricette) ? m.ricette : {}).filter(([, r]) => isObj(r) && typeof r.nome === 'string')
  .map(([id, r]) => ({ id, r })).sort((x, y) => x.id.localeCompare(y.id));
const vociRicetta = (m, rid) => vociDi(m).filter(({ e }) => e.ricetta === rid);
function vociSciolte(m) { const ci = new Set(ricetteDi(m).map((x) => x.id)); return vociDi(m).filter(({ e }) => !(e.ricetta && ci.has(e.ricetta))); }
function totaleRicetta(m, rid, anagrafica) { const o = {}; for (const { id, e } of vociRicetta(m, rid)) o[id] = e; return totaleVoci(o, anagrafica); }
/* elimina una ricetta: con conAlimenti anche i suoi alimenti, altrimenti restano nel pasto come alimenti normali.
   Restituisce quello che serve per rimetterla com'era (rimettiRicetta) */
function eliminaRicetta(m, rid, conAlimenti) {
  if (!isObj(m) || !isObj(m.ricette) || !isObj(m.ricette[rid])) return null;
  const tolta = { id: rid, ricetta: clona(m.ricette[rid]), voci: {} };
  for (const { id, e } of vociRicetta(m, rid)) { tolta.voci[id] = clona(e); if (conAlimenti) delete m.alimenti[id]; else delete e.ricetta; }
  delete m.ricette[rid];
  if (!Object.keys(m.ricette).length) delete m.ricette;
  return tolta;
}
function rimettiRicetta(m, tolta) {
  if (!isObj(m) || !tolta) return;
  if (!isObj(m.ricette)) m.ricette = {};
  m.ricette[tolta.id] = clona(tolta.ricetta);
  if (!isObj(m.alimenti)) m.alimenti = {};
  for (const [id, e] of Object.entries(tolta.voci)) m.alimenti[id] = clona(e);
}
/* scegliere un'alternativa: il pasto di adesso diventa l'alternativa, con le sue ricette */
function scambiaAlternativa(m, a) {
  const al = m.alimenti; m.alimenti = a.alimenti; a.alimenti = al;
  const ri = m.ricette; if (a.ricette !== undefined) m.ricette = a.ricette; else delete m.ricette;
  if (ri !== undefined) a.ricette = ri; else delete a.ricette;
}
function totaleGiorno(day, anagrafica) {
  let t = zero();
  for (const m of Object.values(isObj(day) && isObj(day.pasti) ? day.pasti : {})) t = somma(t, totalePasto(m, anagrafica));
  return t;
}
/* l'intervallo di ogni valore per il tipo della giornata: {kcal: {min, max}, …} */
function intervallo(x) {
  if (isObj(x) && numero(+x.min) && numero(+x.max) && +x.max >= +x.min && +x.max > 0) return { min: +x.min, max: +x.max };
  if (numero(+x) && +x > 0) return { min: +x, max: +x };
  return null;
}
function intervalliDi(day, obiettivi) {
  const tipi = isObj(obiettivi) && isObj(obiettivi.tipi) ? obiettivi.tipi : OBIETTIVI_INIZIALI.tipi;
  const t = (isObj(day) && isObj(tipi[day.tipo]) && tipi[day.tipo]) || tipi.riposo || OBIETTIVI_INIZIALI.tipi.riposo;
  const base = OBIETTIVI_INIZIALI.tipi[isObj(day) && OBIETTIVI_INIZIALI.tipi[day.tipo] ? day.tipo : 'riposo'];
  const o = {};
  for (const k of MACRO) o[k] = intervallo(t[k]) || clona(base[k]);
  return o;
}
function vicinoDi(obiettivi) {
  const v = isObj(obiettivi) && isObj(obiettivi.vicino) ? obiettivi.vicino : {};
  const p = (x, d) => (numero(+x) && +x >= 0 && +x <= 100 ? +x : d);
  return { kcal_percento: p(v.kcal_percento, VICINO.kcal_percento), macro_percento: p(v.macro_percento, VICINO.macro_percento) };
}
/* lo stato di ogni valore: [{chiave, valore, min, max, stato: 'dentro'|'vicino'|'lontano', verso: 'sotto'|'sopra'|null, diff}] */
function valuta(tot, intervalli, vicino) {
  const V = vicino || VICINO; const out = [];
  for (const k of MACRO) {
    const r = intervalli[k]; const v = Math.round(+tot[k] || 0);
    const pc = (k === 'kcal' ? V.kcal_percento : V.macro_percento) / 100;
    let stato = 'dentro'; let verso = null; let diff = 0;
    if (v < r.min) { verso = 'sotto'; diff = r.min - v; stato = diff <= r.min * pc + 1e-9 ? 'vicino' : 'lontano'; }
    else if (v > r.max) { verso = 'sopra'; diff = v - r.max; stato = diff <= r.max * pc + 1e-9 ? 'vicino' : 'lontano'; }
    out.push({ chiave: k, valore: v, min: r.min, max: r.max, stato, verso, diff });
  }
  return out;
}
const lontani = (val) => val.filter((x) => x.stato === 'lontano');
function descriviStato(x) {
  const u = x.chiave === 'kcal' ? ' kcal' : ' g';
  if (x.stato === 'dentro') return NOMI_MACRO[x.chiave] + ' in obiettivo';
  return NOMI_MACRO[x.chiave] + ' ' + Math.round(x.diff) + u + (x.verso === 'sotto' ? ' sotto il minimo' : ' oltre il massimo');
}
/* obiettivi della versione 2 (un numero per valore) → intervalli. Se sono ancora quelli inventati li sostituisco;
   se sono stati cambiati, li trasformo con le tolleranze di prima, perché non vadano persi */
function migraObiettivi(o) {
  if (!isObj(o) || o.schema >= 3) return { obiettivi: o, come: null };
  const tipi = isObj(o.tipi) ? o.tipi : {};
  const inventati = Object.keys(OBIETTIVI_V2_INVENTATI).every((t) => isObj(tipi[t]) && MACRO.every((k) => +tipi[t][k] === OBIETTIVI_V2_INVENTATI[t][k]))
    && Object.keys(tipi).every((t) => OBIETTIVI_V2_INVENTATI[t]);
  if (inventati) return { obiettivi: clona(OBIETTIVI_INIZIALI), come: 'nuovi' };
  const nuovo = clona(OBIETTIVI_INIZIALI);
  for (const [id, t] of Object.entries(tipi)) {
    if (!isObj(t)) continue;
    const x = { nome: String(t.nome || id) };
    for (const k of MACRO) {
      const n = +t[k];
      if (!numero(n) || n <= 0) { x[k] = clona((OBIETTIVI_INIZIALI.tipi[id] || OBIETTIVI_INIZIALI.tipi.riposo)[k]); continue; }
      if (k === 'kcal') x[k] = R(Math.round(n * 0.95), Math.round(n * 1.05));
      else if (k === 'carboidrati' || k === 'grassi') x[k] = R(Math.round(n * 0.9), Math.round(n * 1.1));
      else x[k] = R(Math.round(n), Math.round(n * 1.1));
    }
    nuovo.tipi[id] = x;
  }
  return { obiettivi: nuovo, come: 'convertiti' };
}

/* ---------- giornate ---------- */
function giornoVuoto(tipo) {
  const pasti = {};
  for (const p of PASTI) pasti[p.id] = { nome: p.nome, ora: p.ora, mangiato: false, alimenti: {} };
  return { tipo: tipo || 'riposo', serata_impegnata: false, pasti };
}
/* regole di unione dei file delle giornate, usate dall'app e dalle prove: un alimento in un pasto, un'alternativa e la stima
   di un pasto libero si confrontano interi; per una giornata che manca nella base si usa la giornata vuota, uguale su ogni telefono */
function regoleUnione(path) {
  if (!/^giornate\//.test(path)) return null;
  return {
    atomic: (x) => (x.length === 6 && x[2] === 'pasti' && (x[4] === 'alimenti' || x[4] === 'alternative')) || (x.length === 5 && x[2] === 'pasti' && x[4] === 'stima'),
    baseFor: (x) => (x.length === 2 && x[0] === 'giornate' && /^\d{4}-\d{2}-\d{2}$/.test(x[1]) ? giornoVuoto() : undefined),
  };
}
function haContenuto(day) {
  if (!isObj(day) || !isObj(day.pasti)) return false;
  return Object.values(day.pasti).some((m) => isObj(m) && (m.libero || m.mangiato || vociDi(m).length > 0));
}
/* il giorno del piano nuovo sostituisce quello di prima, ma i pasti già mangiati restano com'erano */
function sostituisci(vecchio, nuovo) {
  const out = clona(nuovo);
  if (isObj(vecchio) && isObj(vecchio.pasti)) {
    for (const [id, m] of Object.entries(vecchio.pasti)) if (isObj(m) && m.mangiato) out.pasti[id] = clona(m);
  }
  return out;
}

/* ---------- lettura del testo ---------- */
function estrai(testo) {
  let t = String(testo == null ? '' : testo).replace(/^﻿/, '').trim();
  if (!t) return { errore: 'Il testo è vuoto: incolla il piano che ti ha dato Claude.' };
  const blocco = t.match(/```[a-zA-Z]*\s*([\s\S]*?)```/);
  if (blocco && blocco[1].includes('{')) t = blocco[1];
  const i = t.indexOf('{'); const k = t.lastIndexOf('}');
  if (i < 0 || k < i) return { errore: 'Non trovo il piano: il testo deve contenere un oggetto JSON, tra { e }.' };
  const j = t.slice(i, k + 1);
  try { return { dati: JSON.parse(j) }; } catch (e) {
    try { return { dati: JSON.parse(j.replace(/[“”„]/g, '"')) }; } catch (e2) { /* spiego il primo errore */ }
    const m = String(e.message).match(/position (\d+)/);
    const riga = m ? j.slice(0, Number(m[1])).split('\n').length : 0;
    return { errore: 'Il JSON non è scritto bene' + (riga ? ', verso la riga ' + riga : '') + '. Chiedi a Claude di ridarti il piano come JSON valido.' };
  }
}
const ALIAS_PASTI = { spuntino_mattino: 'spuntino_mattina', spuntino_della_mattina: 'spuntino_mattina', spuntino_del_pomeriggio: 'spuntino_pomeriggio' };
const idPasto = (k) => { const x = normalizza(k).replace(/ /g, '_'); return ID_PASTI.includes(x) ? x : ALIAS_PASTI[x] || null; };

/* analizza il testo: errori, avvisi, alimenti da riconoscere e domande. ctx = { alimenti, tipi } */
function analizza(testo, ctx) {
  ctx = ctx || {};
  const anag = isObj(ctx.alimenti) ? ctx.alimenti : {};
  const tipi = Array.isArray(ctx.tipi) && ctx.tipi.length ? ctx.tipi : Object.keys(OBIETTIVI_INIZIALI.tipi);
  const A = { ok: false, errori: [], avvisi: [], dal: null, al: null, date: [], giorni: [], nuovi: [], riferimenti: [], domande: [], preparazioni: [], ricette: [] };
  const err = (s) => A.errori.push(s); const avv = (s) => A.avvisi.push(s);
  const { dati, errore } = estrai(testo);
  if (errore) { err(errore); return A; }
  if (!isObj(dati)) { err('Il piano deve essere un oggetto JSON, tra { e }.'); return A; }
  if (dati.formato !== undefined && dati.formato !== FORMATO) { err('Questo testo non è un piano di Weekly Menu: "formato" deve essere "' + FORMATO + '".'); return A; }
  if (dati.formato === undefined) avv('Manca "formato": "' + FORMATO + '". Lo leggo comunque come un piano.');
  if (dati.versione !== undefined && !(numero(dati.versione) && dati.versione >= 1)) err('"versione" deve essere un numero.');
  else if (dati.versione > VERSIONE) { err('Il piano usa la versione ' + dati.versione + ' del formato: aggiorna l’app.'); return A; }

  /* alimenti nuovi */
  const codiceDi = (v, dove) => {
    if (v === undefined || v === null || v === '') return null;
    const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.replace(/\s/g, '') : '';
    if (!/^\d{6,14}$/.test(s)) { avv(dove + ': il codice a barre «' + v + '» non è valido, lo ignoro.'); return null; }
    if (typeof v === 'number') avv(dove + ': scrivi il codice a barre tra virgolette, così non perde gli zeri iniziali.');
    return s;
  };
  const nuovi = Array.isArray(dati.alimenti_nuovi) ? dati.alimenti_nuovi : [];
  if (dati.alimenti_nuovi !== undefined && !Array.isArray(dati.alimenti_nuovi)) err('"alimenti_nuovi" deve essere un elenco, tra [ e ].');
  const nuoviConReparto = {};
  nuovi.forEach((n, i) => {
    const dove = 'Alimento nuovo ' + (i + 1);
    if (!isObj(n) || typeof n.nome !== 'string' || !n.nome.trim()) { err(dove + ': manca il nome.'); return; }
    const nome = n.nome.trim(); const qui = '«' + nome + '»';
    const v = isObj(n.per_100g) ? n.per_100g : null;
    if (!v) { err(qui + ': mancano i valori "per_100g".'); return; }
    const per = {};
    for (const k of MACRO) {
      if (v[k] === undefined && k === 'fibre') { per[k] = 0; continue; }
      if (!numero(v[k]) || v[k] < 0) { err(qui + ': in "per_100g" manca "' + k + '" o non è un numero.'); return; }
      per[k] = v[k];
    }
    if (per.kcal > 900 || per.grassi > 100 || per.carboidrati > 100 || per.proteine > 100 || per.grassi + per.carboidrati + per.proteine > 102) avv(qui + ': i valori per 100 g sembrano troppo alti, controllali.');
    const stima = 9 * per.grassi + 4 * per.carboidrati + 4 * per.proteine;
    if (per.kcal > 20 && Math.abs(stima - per.kcal) > per.kcal * 0.25 + 15) avv(qui + ': calorie e macro non tornano tra loro (' + per.kcal + ' kcal dichiarate, circa ' + Math.round(stima) + ' dai macro).');
    const pos = (x, campo) => { if (x === undefined || x === null) return null; if (!numero(x) || x <= 0) { avv(qui + ': "' + campo + '" non è valido, lo ignoro.'); return null; } return x; };
    let reparto = typeof n.reparto === 'string' && n.reparto.trim() ? n.reparto.trim() : null;
    if (reparto) { if (!repartoNoto(reparto)) avv(qui + ': il reparto «' + reparto + '» non è tra quelli previsti: lo metto in «Altro».'); reparto = repartoDi(reparto); }
    const un = unitaValida(n.unita);
    if (!un.ok) avv(qui + ': "unita" non è valida (deve essere "g", "ml" o un oggetto con singolare, plurale e peso_g): uso i grammi.');
    let foto = null;
    if (n.foto !== undefined && n.foto !== null && n.foto !== '') {
      if (typeof n.foto === 'string' && (/^https:\/\/\S+$/.test(n.foto) || /^data:image\/(jpeg|png|webp);base64,/.test(n.foto))) foto = n.foto;
      else avv(qui + ': il link della foto non è valido (deve iniziare con https://), lo ignoro.');
    }
    /* senza reparto: quello più probabile dal nome (proponiReparto), tra quelli che esistono; contano anche gli alimenti
       nuovi dello stesso piano che il reparto ce l'hanno */
    if (reparto) nuoviConReparto['nuovo-' + i] = { nome, reparto };
    A.nuovi.push({ idx: A.nuovi.length, nome, chiave: chiaveNome(nome), codice: codiceDi(n.codice_a_barre, qui), per_100g: per,
      porzione_g: pos(n.porzione_g, 'porzione_g') || 100, confezione_g: pos(n.confezione_g, 'confezione_g'), reparto, repartoProposto: reparto ? null : proponiReparto(nome, Object.assign({}, anag, nuoviConReparto)), foto, unita: un.ok ? un.unita : undefined });
  });
  /* niente doppioni tra gli alimenti nuovi */
  for (let i = 0; i < A.nuovi.length; i++) for (let j = i + 1; j < A.nuovi.length; j++) {
    const a = A.nuovi[i]; const b = A.nuovi[j];
    if (a.chiave === b.chiave || (a.codice && a.codice === b.codice)) err('«' + b.nome + '» compare due volte tra gli alimenti nuovi: tienine uno solo.');
  }
  /* un alimento nuovo potrebbe essere già in anagrafica */
  const perCodice = (c) => Object.keys(anag).find((id) => isObj(anag[id]) && anag[id].codice_a_barre && String(anag[id].codice_a_barre) === c);
  /* il nome di adesso o uno dei nomi precedenti: un piano scritto prima di rinominare l'alimento lo ritrova */
  /* prima i nomi di adesso: un nome precedente non vince mai sul nome attuale di un altro alimento */
  const perNome = (s) => {
    const k = chiaveNome(s); const ids = Object.keys(anag).filter((id) => isObj(anag[id]));
    return ids.find((id) => typeof anag[id].nome === 'string' && chiaveNome(anag[id].nome) === k) || ids.find((id) => nomiDi(anag[id]).some((x) => chiaveNome(x) === k));
  };
  for (const n of A.nuovi) {
    let id;
    if (n.codice && (id = perCodice(n.codice))) n.esito = { tipo: 'codice', id };
    else if ((id = perNome(n.nome))) n.esito = { tipo: 'nome', id };
    else { const s = piuSimile(n.nome, anag); n.esito = s ? { tipo: 'simile', candidato: s.id } : { tipo: 'crea' }; }
    if (n.esito.tipo === 'simile') A.domande.push({ chiave: 'n' + n.idx, nome: n.nome, candidato: n.esito.candidato, haValori: true });
  }

  /* riferimenti agli alimenti nei pasti e nelle preparazioni */
  const refs = new Map();
  const riferimento = (x, dove) => {
    if (!isObj(x) || typeof x.nome !== 'string' || !x.nome.trim()) { err(dove + ': un alimento non ha il nome.'); return null; }
    const nome = x.nome.trim(); const codice = codiceDi(x.codice_a_barre, dove + ', «' + nome + '»');
    const k = codice ? 'c:' + codice : 'n:' + chiaveNome(nome);
    if (!refs.has(k)) refs.set(k, { k, nome, codice, usi: 0 });
    const r = refs.get(k); r.usi++;
    return k;
  };
  const voci = (lista, dove) => {
    if (!Array.isArray(lista)) { err(dove + ': "alimenti" deve essere un elenco, tra [ e ].'); return []; }
    const out = [];
    for (const x of lista) {
      const k = riferimento(x, dove); if (!k) continue;
      if (!numero(x.grammi) || x.grammi <= 0 || x.grammi > 3000) { err(dove + ', «' + x.nome.trim() + '»: "grammi" deve essere un numero tra 1 e 3000.'); continue; }
      out.push({ k, g: Math.round(x.grammi) });
    }
    return out;
  };
  /* le ricette di un pasto (o di un'alternativa): un titolo che raggruppa alcuni alimenti del pasto, con passaggi, tempo,
     dosi e note facoltativi. Non è un'anagrafica: esiste solo dentro quel pasto */
  const ricette = (lista, dove) => {
    if (lista === undefined) return [];
    if (!Array.isArray(lista)) { err(dove + ': "ricette" deve essere un elenco, tra [ e ].'); return []; }
    const out = [];
    lista.forEach((r, i) => {
      if (!isObj(r) || typeof r.nome !== 'string' || !r.nome.trim()) { err(dove + ', ricetta ' + (i + 1) + ': manca il "nome".'); return; }
      const qui = dove + ', ricetta «' + r.nome.trim() + '»';
      const R = { nome: r.nome.trim() };
      if (r.passaggi !== undefined) {
        if (!Array.isArray(r.passaggi) || r.passaggi.some((x) => typeof x !== 'string')) err(qui + ': "passaggi" deve essere un elenco di frasi, tra [ e ].');
        else { const p = r.passaggi.map((x) => x.trim()).filter(Boolean); if (p.length) R.passaggi = p; }
      }
      if (r.tempo_min !== undefined && r.tempo_min !== null) {
        if (numero(r.tempo_min) && r.tempo_min > 0 && r.tempo_min <= 1440) R.tempo_min = Math.round(r.tempo_min);
        else avv(qui + ': "tempo_min" deve essere un numero di minuti, lo ignoro.');
      }
      if (r.dosi !== undefined && r.dosi !== null && r.dosi !== '') {
        if ((typeof r.dosi === 'string' && r.dosi.trim()) || (numero(r.dosi) && r.dosi > 0)) R.dosi = String(r.dosi).trim();
        else avv(qui + ': "dosi" non è valido, lo ignoro.');
      }
      if (r.note !== undefined && r.note !== null && r.note !== '') {
        if (typeof r.note === 'string') { if (r.note.trim()) R.note = r.note.trim(); } else avv(qui + ': "note" deve essere un testo, lo ignoro.');
      }
      if (!Array.isArray(r.alimenti) || !r.alimenti.length) { err(qui + ': mancano gli "alimenti" della ricetta.'); return; }
      R.voci = voci(r.alimenti, qui);
      if (R.voci.length) out.push(R);
    });
    return out;
  };

  /* le date del piano: «settimana.dal» e «settimana.al» sono il primo e l'ultimo giorno, quanti giorni vuoi
     (anche a cavallo di due settimane, oggi compreso); si controlla solo che siano date valide e in ordine */
  const giorni = Array.isArray(dati.giorni) ? dati.giorni : null;
  if (!giorni || !giorni.length) { err('Manca l’elenco "giorni".'); return A; }
  const s = isObj(dati.settimana) ? dati.settimana : {};
  let dal = s.dal; let al = s.al;
  const dateGiorni = giorni.map((g) => (isObj(g) ? g.data : null)).filter(dataValida).sort();
  if (!dataValida(dal) || !dataValida(al)) {
    if (dati.settimana !== undefined) err('"settimana" deve avere "dal" e "al" nel formato AAAA-MM-GG.');
    else avv('Manca "settimana": uso le date dei giorni.');
    dal = dateGiorni[0]; al = dateGiorni[dateGiorni.length - 1];
  }
  if (!dal || !al) { err('Non trovo le date del piano.'); return A; }
  if (al < dal) { err('"settimana": "al" viene prima di "dal".'); return A; }
  A.dal = dal; A.al = al; A.date = dateTra(dal, al);
  const visti = new Set();
  for (const g of giorni) {
    if (!isObj(g) || !dataValida(g.data)) { err('Un giorno non ha una "data" valida, nel formato AAAA-MM-GG.'); continue; }
    const dove = dataBreve(g.data);
    if (g.data < dal || g.data > al) { err(dove + ': la data è fuori dalle date del piano (da ' + dataBreve(dal) + ' a ' + dataBreve(al) + ').'); continue; }
    if (visti.has(g.data)) { err(dove + ': il giorno compare due volte.'); continue; }
    visti.add(g.data);
    const tipo = typeof g.tipo === 'string' ? normalizza(g.tipo) : '';
    if (!tipi.includes(tipo)) err(dove + ': "tipo" deve essere uno di questi: ' + tipi.join(', ') + '.');
    if (g.serata_impegnata !== undefined && typeof g.serata_impegnata !== 'boolean') err(dove + ': "serata_impegnata" deve essere true o false.');
    const G = { data: g.data, tipo, serata: g.serata_impegnata === true, pasti: {} };
    if (!isObj(g.pasti)) { err(dove + ': mancano i "pasti".'); A.giorni.push(G); continue; }
    for (const [chiave, m] of Object.entries(g.pasti)) {
      const pid = idPasto(chiave);
      if (!pid) { err(dove + ': il pasto «' + chiave + '» non esiste. I pasti sono: ' + ID_PASTI.join(', ') + '.'); continue; }
      const qui = dove + ', ' + PASTI.find((p) => p.id === pid).nome.toLowerCase();
      if (!isObj(m)) { err(qui + ': il pasto deve essere un oggetto, tra { e }.'); continue; }
      let ora = null;
      if (m.ora !== undefined) { if (typeof m.ora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.ora)) ora = m.ora; else avv(qui + ': l’orario «' + m.ora + '» non è valido, uso quello solito.'); }
      if (m.libero === true) {
        const st = isObj(m.stima) ? m.stima : null; const stima = {};
        if (!st) { err(qui + ': un pasto libero ha bisogno della "stima" dei macro.'); continue; }
        let ok = true;
        for (const k of MACRO) {
          if (st[k] === undefined && k === 'fibre') { stima[k] = 0; continue; }
          if (!numero(st[k]) || st[k] < 0) { err(qui + ': nella "stima" manca "' + k + '" o non è un numero.'); ok = false; break; }
          stima[k] = st[k];
        }
        if (!ok) continue;
        if (m.alimenti !== undefined || m.alternative !== undefined) avv(qui + ': è un pasto libero, quindi ignoro alimenti e alternative.');
        G.pasti[pid] = { libero: true, descrizione: typeof m.descrizione === 'string' ? m.descrizione.trim() : '', stima, ora };
        continue;
      }
      if (m.libero !== undefined && m.libero !== false) err(qui + ': "libero" deve essere true o false.');
      const principali = m.alimenti === undefined ? [] : voci(m.alimenti, qui);
      const ric = ricette(m.ricette, qui);
      if (!principali.length && !ric.length && m.alimenti !== undefined && Array.isArray(m.alimenti) && !m.alimenti.length) avv(qui + ': il pasto è vuoto.');
      for (const r of ric) A.ricette.push({ data: g.data, pasto: pid, nome: r.nome, alimenti: r.voci.length, passaggi: (r.passaggi || []).length });
      const alternative = [];
      if (m.alternative !== undefined) {
        if (!Array.isArray(m.alternative)) err(qui + ': "alternative" deve essere un elenco, tra [ e ].');
        else {
          if (m.alternative.length > 2) err(qui + ': al massimo 2 alternative.');
          m.alternative.slice(0, 2).forEach((alt, i) => {
            const dove = qui + ', alternativa ' + (i + 1);
            const lista = Array.isArray(alt) ? alt : isObj(alt) ? alt.alimenti : null;
            /* un'alternativa può avere ricette, come il pasto; allora gli alimenti fuori dalle ricette possono mancare */
            const rA = isObj(alt) ? ricette(alt.ricette, dove) : [];
            const v = lista === undefined && rA.length ? [] : voci(lista, dove);
            for (const r of rA) A.ricette.push({ data: g.data, pasto: pid, nome: r.nome, alimenti: r.voci.length, passaggi: (r.passaggi || []).length, alternativa: i + 1 });
            if (v.length || rA.length) alternative.push({ voci: v, ricette: rA }); else if (Array.isArray(lista)) err(dove + ': è vuota.');
          });
        }
      }
      G.pasti[pid] = { libero: false, voci: principali, ricette: ric, alternative, ora };
    }
    A.giorni.push(G);
  }
  A.giorni.sort((x, y) => x.data.localeCompare(y.data));
  for (const d of A.date) if (!visti.has(d)) avv(dataBreve(d) + ': il piano non ha questo giorno, lo lascio com’è.');

  /* preparazioni */
  if (dati.preparazioni !== undefined && !Array.isArray(dati.preparazioni)) err('"preparazioni" deve essere un elenco, tra [ e ].');
  (Array.isArray(dati.preparazioni) ? dati.preparazioni : []).forEach((p, i) => {
    const dove = 'Preparazione ' + (i + 1);
    if (!isObj(p)) { err(dove + ': deve essere un oggetto, tra { e }.'); return; }
    if (!dataValida(p.data)) { err(dove + ': manca la "data", nel formato AAAA-MM-GG.'); return; }
    const P = { data: p.data, titolo: typeof p.titolo === 'string' ? p.titolo.trim() : '', piatti: [] };
    if (!Array.isArray(p.piatti) || !p.piatti.length) { err(dove + ': mancano i "piatti".'); return; }
    p.piatti.forEach((x, j) => {
      const qui = dove + ', piatto ' + (j + 1);
      if (!isObj(x) || typeof x.nome !== 'string' || !x.nome.trim()) { err(qui + ': manca il nome.'); return; }
      const per = [];
      for (const q of Array.isArray(x.per) ? x.per : []) {
        const pid = isObj(q) ? idPasto(q.pasto || '') : null;
        if (!isObj(q) || !dataValida(q.data) || !pid) { err(qui + ' («' + x.nome.trim() + '»): ogni voce di "per" deve avere "data" e "pasto".'); continue; }
        const G = A.giorni.find((d) => d.data === q.data);
        if (!G || !G.pasti[pid]) avv(qui + ' («' + x.nome.trim() + '»): ' + dataBreve(q.data) + ' ' + pid.replace('_', ' ') + ' non è nel piano.');
        else if (G.pasti[pid].libero) avv(qui + ' («' + x.nome.trim() + '»): ' + dataBreve(q.data) + ' ' + pid.replace('_', ' ') + ' è un pasto libero.');
        per.push({ data: q.data, pasto: pid });
      }
      if (!per.length) { err(qui + ' («' + x.nome.trim() + '»): manca "per", cioè i pasti a cui serve.'); return; }
      if (p.data > per.map((q) => q.data).sort()[0]) avv(qui + ' («' + x.nome.trim() + '»): si prepara dopo il primo pasto a cui serve.');
      let alimenti = null;
      if (x.alimenti !== undefined) {
        if (!Array.isArray(x.alimenti)) err(qui + ': "alimenti" deve essere un elenco di nomi.');
        else alimenti = x.alimenti.map((n) => riferimento(typeof n === 'string' ? { nome: n } : n, qui)).filter(Boolean);
      }
      P.piatti.push({ nome: x.nome.trim(), alimenti, per });
    });
    if (P.piatti.length) A.preparazioni.push(P);
  });

  /* riconoscimento: codice a barre, poi nome identico, poi nome simile (con domanda) */
  const nuovoPerCodice = (c) => A.nuovi.find((n) => n.codice && n.codice === c);
  const nuovoPerNome = (s) => { const k = chiaveNome(s); return A.nuovi.find((n) => n.chiave === k); };
  for (const r of refs.values()) {
    let id; let n;
    if (r.codice && (id = perCodice(r.codice))) r.esito = { tipo: 'codice', id };
    else if (r.codice && (n = nuovoPerCodice(r.codice))) r.esito = { tipo: 'nuovo', idx: n.idx };
    else if ((id = perNome(r.nome))) r.esito = { tipo: 'nome', id };
    else if ((n = nuovoPerNome(r.nome))) r.esito = { tipo: 'nuovo', idx: n.idx };
    else {
      const sim = piuSimile(r.nome, anag);
      if (sim) { r.esito = { tipo: 'simile', candidato: sim.id }; A.domande.push({ chiave: r.k, nome: r.nome, candidato: sim.id, haValori: false }); }
      else {
        r.esito = { tipo: 'mancante' };
        const forse = A.nuovi.map((x) => ({ x, s: somiglianza(r.nome, x.nome) })).filter((y) => y.s >= SIMILE).sort((a, b) => b.s - a.s)[0];
        err('«' + r.nome + '» non è in anagrafica e non è tra gli alimenti nuovi' + (forse ? ': forse intendevi «' + forse.x.nome + '»?' : ': aggiungilo agli alimenti nuovi, con i suoi valori.'));
      }
    }
    A.riferimenti.push(r);
  }
  A.ok = !A.errori.length;
  return A;
}

/* con le risposte alle domande (chiave → true se è lo stesso alimento): cosa manca ancora e cosa non va */
function stato(A, risposte) {
  const R = risposte || {};
  const senzaRisposta = A.domande.filter((d) => R[d.chiave] !== true && R[d.chiave] !== false);
  const errori = A.errori.slice();
  for (const d of A.domande) if (R[d.chiave] === false && !d.haValori) errori.push('«' + d.nome + '» è un alimento diverso, ma non è tra gli alimenti nuovi: aggiungilo con i suoi valori.');
  return { errori, senzaRisposta, pronto: !errori.length && !senzaRisposta.length };
}

/* costruisce quello che va salvato. ctx = { alimenti } (anagrafica attuale) */
function costruisci(A, risposte, ctx) {
  const R = risposte || {}; const anag = isObj(ctx && ctx.alimenti) ? ctx.alimenti : {};
  const st = stato(A, R);
  if (!st.pronto) throw new Error(st.errori[0] || 'Rispondi prima alle domande sugli alimenti.');
  const usati = new Set(Object.keys(anag));
  const alimentiNuovi = {}; const completamenti = {}; const avvisi = [];
  const idNuovo = {};
  for (const n of A.nuovi) {
    let id = null;
    if (n.esito.tipo === 'codice' || n.esito.tipo === 'nome') id = n.esito.id;
    else if (n.esito.tipo === 'simile' && R['n' + n.idx] === true) id = n.esito.candidato;
    if (id) {
      /* già in anagrafica: completo solo quello che manca, i valori restano */
      const a = anag[id]; const c = {};
      if (!a.codice_a_barre && n.codice) c.codice_a_barre = n.codice;
      if (!a.foto && n.foto) c.foto = n.foto;
      if (!a.confezione_g && n.confezione_g) c.confezione_g = n.confezione_g;
      if (!a.reparto && n.reparto) c.reparto = n.reparto;
      if (!a.unita && n.unita) c.unita = clona(n.unita);
      if (Object.keys(c).length) completamenti[id] = c;
      const v = valori(a);
      if (MACRO.some((k) => Math.abs(v[k] - n.per_100g[k]) > Math.max(1, v[k] * 0.05))) avvisi.push('«' + a.nome + '»: i valori del piano sono diversi da quelli in anagrafica. Tengo quelli dell’anagrafica.');
      idNuovo[n.idx] = id;
      continue;
    }
    id = idDaNome(n.nome, usati);
    const rec = { nome: n.nome, per_100g: clona(n.per_100g), porzione_g: n.porzione_g, reparto: n.reparto || n.repartoProposto || 'Altro', fonte: 'importazione' };
    if (n.confezione_g) rec.confezione_g = n.confezione_g;
    if (n.codice) rec.codice_a_barre = n.codice;
    if (n.foto) rec.foto = n.foto;
    if (n.unita) rec.unita = clona(n.unita);
    alimentiNuovi[id] = rec; idNuovo[n.idx] = id;
  }
  const mappa = {};
  for (const r of A.riferimenti) {
    const e = r.esito;
    if (e.tipo === 'codice' || e.tipo === 'nome') mappa[r.k] = e.id;
    else if (e.tipo === 'nuovo') mappa[r.k] = idNuovo[e.idx];
    else if (e.tipo === 'simile') mappa[r.k] = R[r.k] === true ? e.candidato : null;
  }
  /* gli alimenti del pasto (o dell'alternativa) e quelli delle sue ricette stanno tutti in «alimenti»; quelli di una ricetta
     hanno in più «ricetta», il codice della ricetta in «ricette». Così totali, spesa, preparazioni e consigli li contano come prima */
  const comePasto = (v, ric) => {
    const out = { alimenti: {} }; let n = 0;
    const metti = (x, rid) => { const e = { cibo: mappa[x.k], g: x.g }; if (rid) e.ricetta = rid; out.alimenti['i' + n++] = e; };
    v.forEach((x) => metti(x));
    (ric || []).forEach((r, j) => {
      const rid = 'r' + j; if (!out.ricette) out.ricette = {};
      const R = { nome: r.nome }; for (const c of ['passaggi', 'tempo_min', 'dosi', 'note']) if (r[c] !== undefined) R[c] = clona(r[c]);
      out.ricette[rid] = R;
      r.voci.forEach((x) => metti(x, rid));
    });
    return out;
  };
  const giorni = {};
  for (const G of A.giorni) {
    const day = giornoVuoto(G.tipo || 'riposo');
    day.serata_impegnata = G.serata; day.piano = A.dal;
    for (const [pid, m] of Object.entries(G.pasti)) {
      const P = day.pasti[pid];
      if (m.ora) P.ora = m.ora;
      if (m.libero) { Object.assign(P, { libero: true, descrizione: m.descrizione, stima: clona(m.stima), alimenti: {} }); continue; }
      Object.assign(P, comePasto(m.voci, m.ricette));
      if (m.alternative.length) { P.alternative = {}; m.alternative.forEach((a, i) => { P.alternative['v' + (i + 1)] = comePasto(a.voci, a.ricette); }); }
    }
    giorni[G.data] = day;
  }
  const settimana = {
    schema: 2, dal: A.dal, al: A.al, importato: new Date().toISOString(),
    preparazioni: A.preparazioni.map((p) => ({ data: p.data, titolo: p.titolo, piatti: p.piatti.map((x) => ({ nome: x.nome, alimenti: x.alimenti ? x.alimenti.map((k) => mappa[k]).filter(Boolean) : null, per: clona(x.per) })) })),
  };
  return { alimentiNuovi, completamenti, giorni, settimana, mappa, idNuovo, avvisi };
}

/* ---------- preparazioni: quantità calcolate dai pasti del piano ---------- */
/* un piano nuovo che copre alcuni giorni di un piano di prima: le schiscette di quei giorni ora appartengono al piano nuovo
   e si tolgono dalle preparazioni di quello di prima; un piatto senza più schiscette sparisce, e così una sessione senza
   piatti. Restituisce { settimana (una copia), cambiato } */
function togliGiorniDaPreparazioni(settimana, date) {
  const via = new Set(date || []); const s = clona(settimana); let cambiato = false;
  if (!isObj(s) || !Array.isArray(s.preparazioni)) return { settimana: s, cambiato };
  s.preparazioni = s.preparazioni.filter((p) => {
    if (!isObj(p) || !Array.isArray(p.piatti)) return true;
    p.piatti = p.piatti.filter((x) => {
      if (!isObj(x) || !Array.isArray(x.per)) return true;
      const resto = x.per.filter((q) => !(isObj(q) && via.has(q.data)));
      if (resto.length !== x.per.length) { cambiato = true; x.per = resto; }
      return resto.length > 0;
    });
    return p.piatti.length > 0;
  });
  return { settimana: s, cambiato };
}
function calcolaPreparazioni(settimana, giornoDi, anagrafica) {
  const out = [];
  for (const p of (isObj(settimana) && Array.isArray(settimana.preparazioni) ? settimana.preparazioni : [])) {
    const piatti = [];
    for (const x of p.piatti || []) {
      const filtro = Array.isArray(x.alimenti) && x.alimenti.length ? new Set(x.alimenti) : null;
      const totali = {}; const schiscette = [];
      for (const q of x.per || []) {
        const day = giornoDi(q.data); const m = isObj(day) && isObj(day.pasti) ? day.pasti[q.pasto] : null;
        const dentro = {};
        if (isObj(m) && !m.libero) for (const { e } of vociDi(m)) {
          if (filtro && !filtro.has(e.cibo)) continue;
          dentro[e.cibo] = (dentro[e.cibo] || 0) + (+e.g || 0);
          totali[e.cibo] = (totali[e.cibo] || 0) + (+e.g || 0);
        }
        schiscette.push({ data: q.data, pasto: q.pasto, mangiato: !!(isObj(m) && m.mangiato), alimenti: Object.entries(dentro).map(([cibo, g]) => ({ cibo, g })) });
      }
      const nome = (id) => (isObj(anagrafica[id]) ? anagrafica[id].nome : id);
      piatti.push({ nome: x.nome, totali: Object.entries(totali).map(([cibo, g]) => ({ cibo, g })).sort((a, b) => b.g - a.g || nome(a.cibo).localeCompare(nome(b.cibo), 'it')), schiscette });
    }
    out.push({ data: p.data, titolo: p.titolo, piatti });
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

/* ---------- lista della spesa ---------- */
const alias = (k) => { const a = ALIAS_REPARTI[k]; return a && REP.includes(a) ? a : null; };
const repartoNoto = (r) => { const k = normalizza(r || ''); return REP.some((x) => normalizza(x) === k) || !!alias(k); };
function repartoDi(r) {
  const k = normalizza(r || '');
  return REP.find((x) => normalizza(x) === k) || alias(k) || 'Altro';
}
/* anagrafica alla versione 5: l'elenco dei reparti entra nel file (all'inizio è l'ordine della spesa di prima),
   e il reparto di ogni alimento è uno di quelli */
function migraAlimenti(a, sezioniSpesa) {
  if (!isObj(a)) return { alimenti: a, cambiato: false };
  if (a.schema >= 5 && Array.isArray(a.reparti)) {
    const v = repartiValidi(a.reparti);
    if (JSON.stringify(v) === JSON.stringify(a.reparti)) return { alimenti: a, cambiato: false };
    const out = clona(a); out.reparti = v; return { alimenti: out, cambiato: true };
  }
  const out = clona(a); out.schema = 5;
  out.reparti = repartiValidi(Array.isArray(out.reparti) ? out.reparti : Array.isArray(sezioniSpesa) && sezioniSpesa.length ? sezioniSpesa : REPARTI);
  const prima = REP; REP = out.reparti;
  for (const r of Object.values(isObj(out.alimenti) ? out.alimenti : {})) if (isObj(r)) r.reparto = repartoDi(r.reparto);
  REP = prima;
  return { alimenti: out, cambiato: true };
}
/* rinomina un reparto: cambia nell'elenco, negli alimenti e nella spesa. Restituisce i file nuovi */
function rinominaReparto(fileAlimenti, spesa, vecchio, nuovo) {
  const a = clona(fileAlimenti); const s = migraSpesa(spesa);
  nuovo = String(nuovo || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!nuovo) throw new Error('Scrivi il nome del reparto.');
  if (vecchio === 'Altro') throw new Error('«Altro» non si rinomina.');
  const elenco = repartiValidi(a.reparti);
  if (!elenco.includes(vecchio)) throw new Error('Questo reparto non c’è più.');
  if (elenco.some((x) => x !== vecchio && normalizza(x) === normalizza(nuovo))) throw new Error('C’è già un reparto «' + nuovo + '».');
  a.reparti = elenco.map((x) => (x === vecchio ? nuovo : x));
  for (const r of Object.values(isObj(a.alimenti) ? a.alimenti : {})) if (isObj(r) && normalizza(r.reparto) === normalizza(vecchio)) r.reparto = nuovo;
  if (Array.isArray(s.posti[vecchio])) { s.posti[nuovo] = s.posti[vecchio]; delete s.posti[vecchio]; }
  for (const r of Object.values(s.righe)) if (isObj(r) && !r.dal_piano && r.sezione === vecchio) r.sezione = nuovo;
  return { alimenti: a, spesa: s };
}
/* il reparto più probabile per un alimento nuovo, dal nome, senza AI e tra i reparti che esistono:
   1. le parole del nome (senza la marca tra parentesi) confrontate con gli alimenti già in anagrafica: «Fusi di pollo» va dove
      sta «Petto di pollo». Vince il reparto con più parole in comune; a pari merito quello con più alimenti così;
   2. altrimenti una tabella di parole chiave per i reparti comuni, usata solo se quel reparto esiste;
   3. altrimenti «Altro» */
const PAROLE_REPARTO = {
  'Carne': 'pollo polli tacchino manzo vitello vitellone maiale suino agnello coniglio cavallo hamburger macinato salsiccia salsicce bistecca bistecche fesa lonza arista cotoletta cotolette spezzatino scaloppine sovracoscia sovracosce fusi',
  'Pesce': 'pesce salmone tonno merluzzo orata branzino spigola sgombro alici acciughe sardine gamberi gamberetti calamari polpo seppie cozze vongole trota platessa nasello baccala sogliola surimi',
  [BANCO]: 'yogurt skyr kefir latte mozzarella mozzarelle uova uovo albume albumi prosciutto bresaola speck mortadella salame ricotta formaggio formaggi parmigiano grana stracchino scamorza provola feta emmental fontina pecorino philadelphia burrata quark',
  'Frutta e verdura': 'frutta verdura mela mele banana banane pera pere arancia arance mandarini clementine kiwi fragole mirtilli lamponi uva ananas pesche albicocche limone limoni avocado melone anguria insalata lattuga rucola spinaci zucchine zucchina pomodori pomodoro pomodorini carote carota cipolla cipolle peperoni peperone melanzane melanzana broccoli cavolfiore cavolo finocchio finocchi patate patata funghi sedano cetrioli cetriolo fagiolini asparagi zucca aglio prezzemolo basilico',
};
const CHIAVI_REPARTO = (() => { const m = new Map(); for (const [r, t] of Object.entries(PAROLE_REPARTO)) for (const w of t.split(' ')) m.set(w, r); return m; })();
/* parole che descrivono e non dicono che cos'è: «Pane bianco» non porta «Yogurt bianco» nel reparto del pane */
const DESCRITTIVE = new Set('bianco bianca bianchi integrale integrali light magro magra magri intero intera fresco fresca freschi bio biologico biologica classico classica naturale zero senza greco greca rosso rossa verde verdi nero nera dolce piccolo grande extra cotto cotta crudo cruda secco secca surgelato surgelata grattugiato scremato parzialmente gusto tipo fette fetta pezzi vaschetta confezione'.split(' '));
const paroleNome = (nome) => parole(String(nome == null ? '' : nome).replace(/\([^)]*\)/g, ' ')).filter((w) => !/^\d+$/.test(w));
function proponiReparto(nome, anagrafica) {
  const mie = paroleNome(nome); if (!mie.length) return 'Altro';
  const radici = new Set(mie.filter((w) => !DESCRITTIVE.has(w)).map(radice));
  const punti = {};
  for (const a of Object.values(isObj(anagrafica) ? anagrafica : {})) {
    if (!isObj(a) || !a.reparto) continue;
    const sue = paroleNome(a.nome);
    /* conta di più la prima parola, che di solito dice che cos'è («Fusi» di pollo, «Yogurt» greco) */
    let comuni = new Set(sue.map(radice).filter((w) => radici.has(w))).size;
    if (comuni && sue[0] && radice(sue[0]) === radice(mie[0])) comuni += 0.5;
    if (!comuni) continue;
    const r = repartoDi(a.reparto); const p = punti[r] || (punti[r] = { comuni: 0, quanti: 0 });
    if (comuni > p.comuni) { p.comuni = comuni; p.quanti = 1; } else if (comuni === p.comuni) p.quanti++;
  }
  const migliore = Object.entries(punti).sort((x, y) => y[1].comuni - x[1].comuni || y[1].quanti - x[1].quanti || REP.indexOf(x[0]) - REP.indexOf(y[0]))[0];
  if (migliore) return migliore[0];
  for (const w of mie) {
    const r = CHIAVI_REPARTO.get(w);
    if (r) { const esiste = REP.find((x) => normalizza(x) === normalizza(r)); if (esiste) return esiste; }
  }
  return 'Altro';
}

/* toglie un reparto: i suoi alimenti e le sue righe vanno in «Altro», in fondo */
function eliminaReparto(fileAlimenti, spesa, nome) {
  const a = clona(fileAlimenti); const s = migraSpesa(spesa);
  if (nome === 'Altro') throw new Error('«Altro» non si elimina.');
  a.reparti = repartiValidi(a.reparti).filter((x) => x !== nome);
  let n = 0;
  for (const r of Object.values(isObj(a.alimenti) ? a.alimenti : {})) if (isObj(r) && normalizza(r.reparto) === normalizza(nome)) { r.reparto = 'Altro'; n++; }
  const via = Array.isArray(s.posti[nome]) ? s.posti[nome] : [];
  delete s.posti[nome];
  const altro = Array.isArray(s.posti.Altro) ? s.posti.Altro : (s.posti.Altro = []);
  for (const k of via) if (!altro.includes(k)) altro.push(k);
  for (const r of Object.values(s.righe)) if (isObj(r) && !r.dal_piano && r.sezione === nome) r.sezione = 'Altro';
  return { alimenti: a, spesa: s, spostati: n };
}
/* aggiunge un reparto prima di «Altro» */
function aggiungiReparto(fileAlimenti, nome) {
  const a = clona(fileAlimenti); const elenco = repartiValidi(a.reparti);
  nome = String(nome || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!nome) throw new Error('Scrivi il nome del reparto.');
  if (elenco.some((x) => normalizza(x) === normalizza(nome))) throw new Error('C’è già un reparto «' + nome + '».');
  const i = elenco.indexOf('Altro'); elenco.splice(i < 0 ? elenco.length : i, 0, nome);
  a.reparti = elenco;
  return a;
}

/* ---------- unità di misura: grammi, millilitri o pezzi (uovo/uova da 55 g). Nei dati le quantità restano in grammi;
   per i millilitri 1 g del piano vale 1 ml e i valori sono per 100 ml ---------- */
function unitaDi(a) {
  const u = isObj(a) ? a.unita : null;
  if (u === 'ml') return { tipo: 'ml', sigla: 'ml' };
  if (isObj(u) && typeof u.singolare === 'string' && u.singolare.trim() && +u.peso_g > 0) {
    const sing = u.singolare.trim();
    return { tipo: 'pezzo', singolare: sing, plurale: typeof u.plurale === 'string' && u.plurale.trim() ? u.plurale.trim() : sing, peso: +u.peso_g };
  }
  return { tipo: 'g', sigla: 'g' };
}
function unitaValida(u) {
  if (u === undefined || u === null || u === 'g') return { ok: true, unita: undefined };
  if (u === 'ml') return { ok: true, unita: 'ml' };
  if (isObj(u) && typeof u.singolare === 'string' && u.singolare.trim() && numero(u.peso_g) && u.peso_g > 0 && u.peso_g <= 5000) {
    const o = { singolare: u.singolare.trim(), plurale: typeof u.plurale === 'string' && u.plurale.trim() ? u.plurale.trim() : u.singolare.trim(), peso_g: u.peso_g };
    return { ok: true, unita: o };
  }
  return { ok: false };
}
/* pezzi interi o mezzi, con il 3% di tolleranza; altrimenti null */
function pezziTondi(n) { const r = Math.round(n * 2) / 2; return r > 0 && Math.abs(n - r) <= r * 0.03 ? r : null; }
const nomePezzi = (u, n) => virgola(n) + ' ' + (n <= 1 ? u.singolare : u.plurale);
/* la quantità come si legge: «200 g», «250 ml», «2 uova», «130 g (circa 2 uova)» */
function quantitaDi(a, g) {
  const u = unitaDi(a); g = +g || 0;
  if (u.tipo === 'ml') return g >= 1000 ? virgola(tondo(g / 1000, g >= 10000 ? 0 : 1)) + ' l' : Math.round(g) + ' ml';
  if (u.tipo === 'pezzo') {
    const n = g / u.peso; const r = pezziTondi(n);
    if (r) return nomePezzi(u, r);
    const c = Math.round(n);
    return quantita(g) + ' (' + (c >= 1 ? 'circa ' + nomePezzi(u, c) : 'meno di 1 ' + u.singolare) + ')';
  }
  return quantita(g);
}
/* per la riga del pasto: la quantità corta («2 uova», «130 g») e, quando i pezzi non tornano, la nota «circa 2 uova» */
function quantitaParti(a, g) {
  const u = unitaDi(a); g = +g || 0;
  if (u.tipo !== 'pezzo') return { corta: quantitaDi(a, g), nota: '' };
  const n = g / u.peso; const r = pezziTondi(n);
  if (r) return { corta: nomePezzi(u, r), nota: '' };
  const c = Math.round(n);
  return { corta: quantita(g), nota: c >= 1 ? 'circa ' + nomePezzi(u, c) : 'meno di 1 ' + u.singolare };
}
/* l'unità accanto al numero da scrivere: g, ml, uovo o uova */
function siglaUnita(a, n) { const u = unitaDi(a); return u.tipo === 'pezzo' ? (+n === 1 ? u.singolare : u.plurale) : u.sigla; }
/* − e + cambiano di una porzione, o di un pezzo */
function passoDi(a) { const u = unitaDi(a); return u.tipo === 'pezzo' ? u.peso : (+(isObj(a) && a.porzione_g) || 100); }
/* da grammi al numero da scrivere nel campo (pezzi, ml o g) e ritorno */
function inUnita(a, g) { const u = unitaDi(a); return u.tipo === 'pezzo' ? tondo((+g || 0) / u.peso, 2) : tondo(+g || 0, 1); }
function daUnita(a, n) { const u = unitaDi(a); return u.tipo === 'pezzo' ? (+n || 0) * u.peso : (+n || 0); }

/* ---------- ricerca tollerante, come nei prodotti di Odoo: parti di parola, maiuscole e accenti, singolare e plurale,
   piccoli errori di battitura. Cerca nel nome (dove c'è anche la marca) e nel reparto ---------- */
/* distanza con gli scambi di due lettere vicine contati come un errore solo */
function distanzaScambi(a, b) {
  const d = []; for (let i = 0; i <= a.length; i++) { d.push([i]); }
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/* singolare e plurale: l'ultima vocale non conta (uovo/uova, mela/mele, pomodoro/pomodori) */
const radice = (w) => (w.length >= 4 && /[aeiou]$/.test(w) ? w.slice(0, -1) : w);
function puntoParola(q, toks) {
  let best = Infinity; const rq = radice(q);
  const lim = q.length >= 9 ? 2 : q.length >= 5 ? 1 : 0;
  for (const t of toks) {
    if (t === q) return 0;
    if (t.startsWith(q)) best = Math.min(best, 1);
    else if (radice(t) === rq || (rq.length >= 3 && t.startsWith(rq) && radice(t).length <= rq.length + 1)) best = Math.min(best, 1.5);
    else if (q.length >= 3 && t.includes(q)) best = Math.min(best, 2);
    else if (lim) {
      const d = Math.min(distanzaScambi(q, t), t.length > q.length ? distanzaScambi(q, t.slice(0, q.length)) : Infinity);
      if (d <= lim) best = Math.min(best, 3 + d);
    }
  }
  return best;
}
/* restituisce gli id che corrispondono, i migliori prima; con la ricerca vuota tutti, in ordine di nome */
function cerca(testo, alimenti) {
  const voci = Object.entries(isObj(alimenti) ? alimenti : {}).filter(([, a]) => isObj(a) && typeof a.nome === 'string');
  const qs = normalizza(testo).split(' ').filter(Boolean);
  const perNome = (x, y) => x[1].nome.localeCompare(y[1].nome, 'it');
  if (!qs.length) return voci.sort(perNome).map(([id]) => id);
  const out = [];
  for (const v of voci) {
    const a = v[1];
    const tn = normalizza(a.nome).split(' ').filter(Boolean);
    let tot = 0;
    for (const q of qs) { const p = puntoParola(q, tn); if (!isFinite(p)) { tot = Infinity; break; } tot += p; }
    /* il reparto vale solo se la ricerca ne è l'inizio («carne», «frutta»): così «uova» non trova tutti i latticini */
    if (!isFinite(tot) && qs.join(' ').length >= 3 && normalizza(repartoDi(a.reparto)).startsWith(qs.join(' '))) tot = 10;
    if (isFinite(tot)) out.push([v, tot]);
  }
  return out.sort((x, y) => x[1] - y[1] || perNome(x[0], y[0])).map(([v]) => v[0]);
}

/* ---------- lettura della tabella nutrizionale: dal testo (riconosciuto sul telefono o copiato con Testo attivo)
   ai valori per 100 g. Prende il primo numero di ogni riga, che nelle etichette europee è la colonna per 100 g o 100 ml.
   dubbi: i numeri letti con poca sicurezza ---------- */
const VOCI_ETICHETTA = [
  ['kcal', /\b(energia|valore energetico|energy|energie|kcal|calorie)\b/],
  ['grassi', /\b(grassi|lipidi|fat|fats|grasso)\b/],
  ['carboidrati', /\b(carboidrati|carboidrato|carbohydrates?|glucidi)\b/],
  ['fibre', /\b(fibre|fibra|fibres?|fiber|fibra alimentare)\b/],
  ['proteine', /\b(proteine|proteina|proteins?)\b/],
];
const DI_CUI = /\b(di cui|saturi|zuccheri|of which|sugars|saturates|amido|polioli|monoinsaturi|polinsaturi|sale|salt)\b/;
function leggiEtichetta(testo, dubbi) {
  const incerti = new Set(); const valori = {}; const dub = dubbi instanceof Set ? dubbi : new Set(dubbi || []);
  const righe = String(testo || '').split(/\r?\n/).map((r) => r.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[oO](?=\d|\b)/g, '$10').replace(/(\d)\s*,\s*(\d)/g, '$1.$2').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const per = righe.some((r) => /100\s*ml\b/.test(r)) && !righe.some((r) => /100\s*g\b/.test(r)) ? 'ml' : 'g';
  const numeri = (r) => Array.from(r.matchAll(/(<\s*)?(\d+(?:\.\d+)?)/g)).map((m) => ({ v: m[1] ? 0 : Number(m[2]), t: m[2], i: m.index }));
  const segna = (k, n) => { valori[k] = n.v; if (dub.has(n.t)) incerti.add(k); };
  for (let i = 0; i < righe.length; i++) {
    const r = righe[i];
    for (const [k, re] of VOCI_ETICHETTA) {
      if (k in valori || !re.test(r)) continue;
      if (k !== 'kcal' && DI_CUI.test(r.replace(re, ''))) continue;
      if (k === 'kcal') {
        let m = r.match(/(\d+(?:\.\d+)?)\s*kcal/);
        if (m) { segna(k, { v: Number(m[1]), t: m[1] }); break; }
        const jk = r.indexOf('kj'); const kc = r.indexOf('kcal');
        m = r.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
        if (m && jk >= 0 && kc >= 0) { const t = jk < kc ? m[2] : m[1]; segna(k, { v: Number(t), t }); break; }
        if (kc >= 0) { const n = numeri(r.slice(kc)); if (n.length) { segna(k, n[0]); break; } }
        const dopo = righe[i + 1] || ''; m = dopo.match(/(\d+(?:\.\d+)?)\s*kcal/);
        if (m) { segna(k, { v: Number(m[1]), t: m[1] }); break; }
        const n = numeri(r);
        if (n.length && jk >= 0) { valori[k] = Math.round(n[0].v / 4.184); incerti.add(k); break; }
        if (n.length) { segna(k, n[0]); incerti.add(k); }
        break;
      }
      if (/\btracce\b/.test(r) && !numeri(r).length) { valori[k] = 0; break; }
      const n = numeri(r).filter((x) => !(x.v === 100 && /100\s*(g|ml)/.test(r.slice(x.i, x.i + 7))));
      if (n.length) segna(k, n[0]);
      break;
    }
  }
  for (const k of MACRO) {
    if (!(k in valori)) { valori[k] = null; incerti.add(k); continue; }
    const lim = k === 'kcal' ? 900 : 100;
    if (!(valori[k] >= 0 && valori[k] <= lim)) incerti.add(k);
  }
  const v = valori;
  if (v.kcal != null && v.grassi != null && v.carboidrati != null && v.proteine != null) {
    const stima = 9 * v.grassi + 4 * v.carboidrati + 2 * (v.fibre || 0) + 4 * v.proteine;
    if (Math.abs(stima - v.kcal) > v.kcal * 0.15 + 10) incerti.add('kcal');
    if (v.grassi + v.carboidrati + v.proteine > 102) { incerti.add('grassi'); incerti.add('carboidrati'); incerti.add('proteine'); }
  }
  const trovati = MACRO.filter((k) => v[k] != null).length;
  return { valori: v, incerti: MACRO.filter((k) => incerti.has(k)), per, trovati, riuscita: trovati >= 3 };
}

/* ---------- lista della spesa: le righe spuntate si cancellano da sole un'ora dopo la spunta ---------- */
const DURATA_SPUNTA = 3600 * 1000;
function pulisciSpesa(spesa, adesso) {
  const s = migraSpesa(spesa); let cambiato = false; const via = [];
  for (const [id, r] of Object.entries(s.righe)) {
    if (!isObj(r)) continue;
    if (r.fatta && !(typeof r.fatta_il === 'string' && isFinite(Date.parse(r.fatta_il)))) { r.fatta_il = new Date(adesso).toISOString(); cambiato = true; }
    if (!r.fatta && r.fatta_il !== undefined) { delete r.fatta_il; cambiato = true; }
    if (r.fatta && adesso - Date.parse(r.fatta_il) >= DURATA_SPUNTA) via.push(id);
  }
  if (!via.length) return { spesa: s, cambiato, tolte: [] };
  const t = togliRighe(s, via);
  return { spesa: t.spesa, cambiato: true, tolte: t.tolte };
}
/* le righe «dal piano»: totale del piano per alimento, senza pasti liberi, alternative e pasti già mangiati.
   date[i] è la data di giorni[i]: serve a dire quando si mangia («lun pranzo») */
function righeSpesa(giorni, anagrafica, date) {
  const tot = {}; const quando = {};
  giorni.forEach((day, i) => {
    const data = Array.isArray(date) && /^\d{4}-\d{2}-\d{2}$/.test(date[i]) ? date[i] : null;
    const pasti = Object.entries(isObj(day) && isObj(day.pasti) ? day.pasti : {}).filter(([, m]) => isObj(m))
      .sort((a, b) => String(a[1].ora || '').localeCompare(String(b[1].ora || '')));
    for (const [pid, m] of pasti) {
      if (m.libero || m.mangiato) continue;
      for (const { e } of vociDi(m)) {
        if (!e.cibo || !(+e.g > 0)) continue;
        tot[e.cibo] = (tot[e.cibo] || 0) + +e.g;
        if (!data) continue;
        const pasto = typeof m.nome === 'string' && m.nome.trim() ? m.nome.trim() : pid;
        const l = quando[e.cibo] || (quando[e.cibo] = []);
        if (!l.some((q) => q.data === data && q.pasto === pasto)) l.push({ data, pasto });
      }
    }
  });
  const righe = Object.entries(tot).map(([cibo, g0]) => {
    const g = tondo(g0, 1);
    const a = isObj(anagrafica[cibo]) ? anagrafica[cibo] : {};
    const conf = +a.confezione_g || 0; const n = conf ? Math.ceil(g / conf - 1e-9) : 0;
    const reparto = repartoDi(a.reparto);
    /* il testo di prima, solo per riconoscere le spunte delle righe salvate prima di grammi e pasti */
    const testoVecchio = (a.nome || cibo) + ' · ' + quantitaDi(a, g) + (n ? ' (' + n + (n === 1 ? ' confezione' : ' confezioni') + ' da ' + quantitaDi(a, conf) + ')' : '');
    const r = { cibo, g, confezioni: n, reparto, testo: titoloSpesa(a, cibo, g), testoVecchio, nome: a.nome || cibo };
    if (quando[cibo]) r.pasti = quando[cibo].sort((x, y) => x.data.localeCompare(y.data));
    return r;
  });
  return righe.sort((x, y) => REP.indexOf(x.reparto) - REP.indexOf(y.reparto) || x.nome.localeCompare(y.nome, 'it'));
}
/* il testo della riga: «2 × Petto di pollo (Naturama), 260 g» con la confezione; senza, «Avocado, 140 g» o «3 uova».
   A pezzi si compra un numero intero di pezzi, arrotondato per eccesso */
function titoloSpesa(a, cibo, g) {
  a = isObj(a) ? a : {}; const nome = a.nome || cibo; const u = unitaDi(a); g = +g || 0;
  const conf = +a.confezione_g || 0;
  if (conf) return Math.ceil(g / conf - 1e-9) + ' × ' + nome + ', ' + quantitaDi(a, conf);
  if (u.tipo === 'pezzo') {
    const x = g / u.peso; const r = pezziTondi(x); const n = Math.max(1, Math.ceil(r || x));
    const q = nomePezzi(u, n); const nn = normalizza(nome);
    return nn === normalizza(u.plurale) || nn === normalizza(u.singolare) ? q : nome + ', ' + q;
  }
  return nome + ', ' + quantitaDi(a, g);
}
const GIORNI_CORTI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
/* «lun pranzo, mar pranzo, gio cena»; oltre tre pasti, i primi due e «e altri N» */
function quandoSpesa(pasti) {
  const l = (Array.isArray(pasti) ? pasti : []).filter((q) => isObj(q) && /^\d{4}-\d{2}-\d{2}$/.test(q.data))
    .map((q) => GIORNI_CORTI[new Date(q.data + 'T12:00:00Z').getUTCDay()] + ' ' + String(q.pasto || '').toLowerCase());
  return l.length > 3 ? l.slice(0, 2).join(', ') + ' e altri ' + (l.length - 2) : l.join(', ');
}
/* come si legge una riga della lista: {titolo, sotto}. Le righe dal piano si scrivono con l'anagrafica di adesso,
   così se cambi nome o confezione la riga si aggiorna; le righe scritte a mano (e quelle salvate prima dei grammi) restano il loro testo */
function vistaRiga(r, anagrafica) {
  if (!isObj(r)) return { titolo: '', sotto: '' };
  const a = r.dal_piano && r.cibo && isObj(anagrafica) && isObj(anagrafica[r.cibo]) ? anagrafica[r.cibo] : null;
  if (!a || !(+r.g > 0)) return { titolo: r.testo, sotto: '' };
  const quando = quandoSpesa(r.pasti);
  if (+a.confezione_g > 0) {
    const u = unitaDi(a); const q = quantitaDi(a, r.g);
    const verbo = u.tipo === 'pezzo' && pezziTondi(r.g / u.peso) > 1 ? 'Servono ' : 'Serve ';
    return { titolo: titoloSpesa(a, r.cibo, r.g), sotto: verbo + q + (quando ? ': ' + quando : '') };
  }
  return { titolo: titoloSpesa(a, r.cibo, r.g), sotto: quando ? 'Per ' + quando : '' };
}
/* la lista ricorda l'ordine: «sezioni» è l'ordine delle sezioni, «posti» la posizione di ogni voce nella sua sezione.
   Una voce è «c:<alimento>» per le righe dal piano e «r:<id>» per le righe scritte a mano. I posti restano anche
   quando una voce sparisce dalla lista, così la settimana dopo l'alimento torna dove l'avevi messo */
const chiaveRiga = (id, r) => (r && r.dal_piano && r.cibo ? 'c:' + r.cibo : 'r:' + id);
function colloca(s, chiave, sez) {
  for (const [k, l] of Object.entries(s.posti)) if (k !== sez && Array.isArray(l)) { const i = l.indexOf(chiave); if (i >= 0) l.splice(i, 1); }
  const l = Array.isArray(s.posti[sez]) ? s.posti[sez] : (s.posti[sez] = []);
  if (!l.includes(chiave)) l.push(chiave);
}
function sezioniValide(x) {
  const visti = []; for (const v of Array.isArray(x) ? x : []) { const r = REP.find((y) => y === v); if (r && !visti.includes(r)) visti.push(r); }
  for (const r of REP) if (!visti.includes(r)) visti.push(r);
  return visti;
}
/* spesa alla versione 4: sezioni, posti e righe con la loro sezione */
function migraSpesa(spesa) {
  const s0 = isObj(spesa) ? spesa : {};
  if (s0.schema >= 4 && isObj(s0.righe)) {
    /* l'ordine delle sezioni ora è quello dei reparti, in alimenti.json */
    const s = clona(s0); delete s.sezioni;
    s.posti = isObj(s.posti) ? s.posti : {};
    for (const k of Object.keys(s.posti)) if (!Array.isArray(s.posti[k])) delete s.posti[k];
    return s;
  }
  const out = { schema: 4, posti: {}, righe: {} };
  const righe = Object.entries(isObj(s0.righe) ? s0.righe : {}).filter(([, r]) => isObj(r) && typeof r.testo === 'string')
    .sort((a, b) => (a[1].dal_piano ? 0 : 1) - (b[1].dal_piano ? 0 : 1) || (+a[1].ordine || 0) - (+b[1].ordine || 0) || a[0].localeCompare(b[0]));
  for (const [id, r] of righe) {
    const nr = { testo: r.testo, fatta: !!r.fatta, dal_piano: !!(r.dal_piano && r.cibo) };
    if (nr.dal_piano) nr.cibo = r.cibo; else nr.sezione = 'Altro';
    out.righe[id] = nr;
    colloca(out, chiaveRiga(id, nr), nr.dal_piano ? repartoDi(r.reparto) : 'Altro');
  }
  return out;
}
/* la sezione di una riga: per gli alimenti è il reparto in anagrafica, per le righe scritte a mano quella scelta */
function sezioneDi(r, anagrafica) {
  if (r.dal_piano && r.cibo && isObj(anagrafica) && isObj(anagrafica[r.cibo])) return repartoDi(anagrafica[r.cibo].reparto);
  return repartoDi(r.sezione || r.reparto);
}
/* la lista come si vede: [{sezione, righe: [[id, riga, chiave]]}], nell'ordine ricordato */
function vistaSpesa(spesa, anagrafica) {
  const s = migraSpesa(spesa);
  const per = {}; for (const sez of REP) per[sez] = [];
  for (const [id, r] of Object.entries(s.righe)) if (isObj(r) && typeof r.testo === 'string') per[sezioneDi(r, anagrafica)].push([id, r, chiaveRiga(id, r)]);
  /* le righe spuntate scendono in fondo alla loro sezione; tolta la spunta tornano al loro posto */
  return REP.map((sez) => {
    const posti = Array.isArray(s.posti[sez]) ? s.posti[sez] : [];
    const pos = (k) => { const i = posti.indexOf(k); return i < 0 ? Infinity : i; };
    const righe = per[sez].sort((a, b) => (a[1].fatta ? 1 : 0) - (b[1].fatta ? 1 : 0) || pos(a[2]) - pos(b[2]) || (a[1].dal_piano === b[1].dal_piano ? 0 : a[1].dal_piano ? -1 : 1) || a[0].localeCompare(b[0]));
    return { sezione: sez, righe };
  });
}
/* mette le voci visibili nell'ordine nuovo, lasciando al loro posto quelle ricordate ma non in lista */
function riordina(vecchio, visibili) {
  const vis = new Set(visibili); const inizio = []; const dopo = new Map(); let prec = null;
  for (const k of vecchio) {
    if (vis.has(k)) { prec = k; continue; }
    if (prec === null) inizio.push(k); else { if (!dopo.has(prec)) dopo.set(prec, []); dopo.get(prec).push(k); }
  }
  const out = inizio.slice();
  for (const k of visibili) { out.push(k); for (const x of dopo.get(k) || []) out.push(x); }
  return out;
}
/* dopo un trascinamento: disposizione = [{sezione, chiavi}] nell'ordine in cui si vede.
   Restituisce gli alimenti che hanno cambiato sezione, perché il loro reparto in anagrafica va aggiornato */
function ordinaSpesa(spesa, disposizione, anagrafica) {
  const s = migraSpesa(spesa);
  const prima = {}; for (const v of vistaSpesa(s, anagrafica)) for (const [, , k] of v.righe) prima[k] = v.sezione;
  const dove = {}; for (const d of disposizione) for (const k of d.chiavi) dove[k] = d.sezione;
  const reparti = sezioniValide(disposizione.map((d) => d.sezione));
  for (const sez of REP) {
    const vecchio = (Array.isArray(s.posti[sez]) ? s.posti[sez] : []).filter((k) => !(k in dove) || dove[k] === sez);
    const d = disposizione.find((x) => x.sezione === sez);
    s.posti[sez] = riordina(vecchio, d ? d.chiavi : []);
  }
  const alimentiSpostati = [];
  for (const [k, sez] of Object.entries(dove)) {
    if (k.startsWith('r:')) { const r = s.righe[k.slice(2)]; if (isObj(r)) r.sezione = sez; }
    else if (k.startsWith('c:') && prima[k] && prima[k] !== sez) alimentiSpostati.push({ cibo: k.slice(2), sezione: sez });
  }
  return { spesa: s, alimentiSpostati, reparti };
}
/* sostituisce solo le righe «dal piano»: le righe scritte a mano restano, le spunte delle righe uguali si conservano,
   e ogni alimento torna al posto ricordato (i nuovi in fondo alla loro sezione) */
/* piano = la data d'inizio del piano da cui vengono le righe; nuovo = true quando il piano è appena stato importato.
   Le righe «dal piano» cancellate a mano restano fuori finché non arriva un piano nuovo */
function aggiornaSpesa(spesa, righe, piano, nuovo) {
  const s = migraSpesa(spesa);
  if (piano) s.piano = piano;
  if (nuovo || (isObj(s.tolte) && s.tolte.piano !== s.piano)) delete s.tolte;
  const tolte = new Set(isObj(s.tolte) && Array.isArray(s.tolte.cibi) ? s.tolte.cibi : []);
  righe = righe.filter((r) => !tolte.has(r.cibo));
  /* la spunta resta se l'alimento e i grammi sono gli stessi (per le righe salvate prima dei grammi conta il testo di allora) */
  const chiaveSpunta = (cibo, g) => cibo + '|' + tondo(+g || 0, 1);
  const fatte = new Map(Object.values(s.righe).filter((r) => isObj(r) && r.dal_piano && r.fatta).map((r) => [+r.g > 0 ? chiaveSpunta(r.cibo, r.g) : 't:' + r.testo, r.fatta_il]));
  const out = {};
  for (const [id, r] of Object.entries(s.righe)) if (isObj(r) && !r.dal_piano) out[id] = r;
  righe.forEach((r, i) => {
    const ks = [chiaveSpunta(r.cibo, r.g), 't:' + (r.testoVecchio || r.testo), 't:' + r.testo].find((x) => fatte.has(x));
    const nr = { testo: r.testo, fatta: !!ks, dal_piano: true, cibo: r.cibo };
    if (+r.g > 0) nr.g = tondo(+r.g, 1);
    if (Array.isArray(r.pasti) && r.pasti.length) nr.pasti = r.pasti.map((q) => ({ data: q.data, pasto: q.pasto }));
    if (ks && fatte.get(ks)) nr.fatta_il = fatte.get(ks);
    out['p' + String(i).padStart(3, '0')] = nr;
    const k = 'c:' + r.cibo; const sez = repartoDi(r.reparto);
    if (!(Array.isArray(s.posti[sez]) && s.posti[sez].includes(k))) colloca(s, k, sez);
  });
  s.righe = out;
  return s;
}
/* cancella delle righe; restituisce quello che serve per «Annulla». I posti ricordati restano */
function togliRighe(spesa, ids) {
  const s = migraSpesa(spesa); const tolte = [];
  for (const id of ids) {
    const r = s.righe[id]; if (!isObj(r)) continue;
    tolte.push([id, clona(r)]); delete s.righe[id];
    if (r.dal_piano && r.cibo) {
      if (!isObj(s.tolte) || s.tolte.piano !== s.piano) s.tolte = { piano: s.piano || null, cibi: [] };
      if (!s.tolte.cibi.includes(r.cibo)) s.tolte.cibi.push(r.cibo);
    }
  }
  return { spesa: s, tolte };
}
function rimettiRighe(spesa, tolte) {
  const s = migraSpesa(spesa);
  for (const [id, r] of tolte) {
    s.righe[id] = clona(r);
    if (r.dal_piano && r.cibo && isObj(s.tolte)) s.tolte.cibi = s.tolte.cibi.filter((c) => c !== r.cibo);
  }
  if (isObj(s.tolte) && !s.tolte.cibi.length) delete s.tolte;
  return s;
}
/* una riga scritta a mano: va in «Altro», in fondo */
function aggiungiRiga(spesa, id, testo, sezione) {
  const s = migraSpesa(spesa); const sez = repartoDi(sezione || 'Altro');
  s.righe[id] = { testo, fatta: false, dal_piano: false, sezione: sez };
  colloca(s, 'r:' + id, sez);
  return s;
}

/* ---------- consigli: fino a tre mosse per riportare i valori negli intervalli, senza AI ---------- */
const PESI = { kcal: 2, grassi: 1, carboidrati: 1, fibre: 0.4, proteine: 1.6 };
/* uno shake è una proteina in polvere: almeno 50 g di proteine per 100 g */
const eShake = (a) => isObj(a) && valori(a).proteine >= 50;
/* quanto i valori stanno fuori dagli intervalli; i lontani pesano di più, così si sistemano per primi */
function scarto(tot, iv, vic) {
  let e = 0;
  for (const k of MACRO) {
    const r = iv[k]; const v = +tot[k] || 0;
    const d = v < r.min ? (r.min - v) / r.min : v > r.max ? (v - r.max) / r.max : 0;
    const p = (k === 'kcal' ? vic.kcal_percento : vic.macro_percento) / 100;
    e += PESI[k] * (d > p + 1e-9 ? 4 : 1) * d * d;
  }
  return e;
}
/* ctx = {alimenti, intervalli, vicino, uso: {conta, pasto}, escludi: [chiavi delle mosse già viste], max} */
function consigli(day, ctx) {
  const anag = isObj(ctx.alimenti) ? ctx.alimenti : {}; const iv = ctx.intervalli; const vic = ctx.vicino || VICINO;
  const uso = isObj(ctx.uso) ? ctx.uso : { conta: {}, pasto: {} }; const conta = uso.conta || {}; const perPasto = uso.pasto || {};
  const escludi = new Set(ctx.escludi || []); const max = ctx.max || 3;
  const start = totaleGiorno(day, anag); const prima = valuta(start, iv, vic);
  const pasti = Object.entries(isObj(day) && isObj(day.pasti) ? day.pasti : {}).filter(([, m]) => isObj(m));
  const aperti = pasti.filter(([, m]) => !m.mangiato && !m.libero);
  const passo = (id) => ((+(anag[id] && anag[id].porzione_g) || 100) >= 60 ? 10 : 5);
  const arrot = (g, st) => Math.max(st, Math.round(g / st) * st);
  const usati = Object.keys(anag).filter((id) => conta[id]).sort((a, b) => conta[b] - conta[a] || a.localeCompare(b));
  const pen = (id) => { const i = usati.indexOf(id); return i >= 0 && i < 15 ? 1 + i * 0.01 : 1.15; };
  const pastoPer = (id) => {
    if (!aperti.length) return null;
    const pref = perPasto[id];
    if (isObj(pref)) { const b = Object.keys(pref).sort((x, y) => pref[y] - pref[x]).find((pid) => aperti.some(([x]) => x === pid)); if (b) return b; }
    const kc = perGrammi(anag[id], +anag[id].porzione_g || 100).kcal;
    const pool = kc < 250 ? ['spuntino_mattina', 'spuntino_pomeriggio'] : ['pranzo', 'cena'];
    let lista = aperti.filter(([pid, m]) => (m.extra ? kc < 250 : pool.includes(pid)));
    if (!lista.length) lista = aperti;
    let best = null; let low = Infinity;
    for (const [pid, m] of lista) { const k = totalePasto(m, anag).kcal; if (k < low) { low = k; best = pid; } }
    return best;
  };
  const giro = (conShake) => {
    let tot = start; const mosse = []; const toccati = new Set(); let aggiunte = 0;
    const presenti = new Set(); for (const [, m] of pasti) if (!m.libero) for (const { e } of vociDi(m)) presenti.add(e.cibo);
    while (mosse.length < max && valuta(tot, iv, vic).some((x) => x.stato !== 'dentro')) {
      const cur = scarto(tot, iv, vic); const nl = lontani(valuta(tot, iv, vic)).length; let best = null;
      const prova = (m, delta, p) => {
        const t = somma(tot, delta); const e = scarto(t, iv, vic);
        if (e < cur * 0.93 && lontani(valuta(t, iv, vic)).length <= nl) { const sc = e * (p || 1); if (!best || sc < best.sc) best = Object.assign(m, { sc, t, delta }); }
      };
      for (const [pid, m] of aperti) {
        for (const { id: vid, e } of vociDi(m)) {
          if (!isObj(anag[e.cibo]) || toccati.has(pid + '/' + vid)) continue;
          const st = passo(e.cibo); const shake = eShake(anag[e.cibo]);
          for (const mult of [2, 1.5, 1.25, 0.75, 0.5]) {
            const g = arrot(e.g * mult, st); if (g === e.g) continue;
            const tipo = g > e.g ? 'aumenta' : 'riduci';
            if (tipo === 'aumenta' && shake && !conShake) continue;
            const chiave = pid + '/' + vid + '/' + tipo; if (escludi.has(chiave)) continue;
            prova({ tipo, pasto: pid, voce: vid, cibo: e.cibo, da: e.g, g, chiave }, perGrammi(anag[e.cibo], g - e.g));
          }
        }
      }
      if (aggiunte < 2) for (const id of Object.keys(anag)) {
        if (presenti.has(id) || escludi.has('+' + id) || !isObj(anag[id])) continue;
        const shake = eShake(anag[id]); if (shake && !conShake) continue;
        const dest = pastoPer(id); if (!dest) continue;
        const porz = +anag[id].porzione_g || 100;
        for (const part of shake ? [1] : [1, 0.5]) { const g = arrot(porz * part, passo(id)); prova({ tipo: 'aggiungi', pasto: dest, cibo: id, g, chiave: '+' + id }, perGrammi(anag[id], g), pen(id)); }
      }
      if (!best) break;
      mosse.push(best); tot = best.t;
      if (best.voce) toccati.add(best.pasto + '/' + best.voce);
      if (best.tipo === 'aggiungi') { aggiunte++; presenti.add(best.cibo); }
    }
    return { mosse, tot };
  };
  /* lo shake entra solo se le proteine sono lontane e con il cibo non si esce da «lontano» */
  const protLontane = (val) => val.some((x) => x.chiave === 'proteine' && x.stato === 'lontano' && x.verso === 'sotto');
  let r = giro(false); let shake = false;
  if (protLontane(prima) && protLontane(valuta(r.tot, iv, vic))) {
    const r2 = giro(true);
    if (r2.mosse.some((m) => eShake(anag[m.cibo]))) { r = r2; shake = true; }
  }
  const bloccati = pasti.filter(([, m]) => m.mangiato || m.libero).length;
  const mosse = r.mosse.map((m) => { const o = Object.assign({}, m); delete o.sc; delete o.t; return o; });
  return { mosse, prima, dopo: valuta(r.tot, iv, vic), bloccati, tuttiBloccati: pasti.length > 0 && bloccati === pasti.length, shake };
}

/* quello che usano l'app e le prove */
const Piano = {
  MACRO, NOMI_MACRO, DURATA_SPUNTA, proponiReparto, PASTI, ID_PASTI, REPARTI, BANCO, VICINO, OBIETTIVI_INIZIALI,
  chiaveNome, idDaNome, dateTra, quantita,
  MARCHE, marcheNote, proponiNome, valori, zero, perGrammi, vociDi, alimentoVoce, valoriUguali, bloccaValori, sbloccaPasto, totaleVoci, totalePasto, totaleGiorno, intervalliDi, vicinoDi, valuta, lontani, descriviStato, migraObiettivi,
  ricetteDi, vociRicetta, vociSciolte, totaleRicetta, eliminaRicetta, rimettiRicetta, scambiaAlternativa,
  giornoVuoto, regoleUnione, haContenuto, sostituisci, estrai, analizza, stato, costruisci, calcolaPreparazioni, togliGiorniDaPreparazioni,
  repartoDi, repartiValidi, impostaReparti, repartiInUso, rinominaReparto, eliminaReparto, aggiungiReparto, migraAlimenti, righeSpesa, titoloSpesa, quandoSpesa, vistaRiga,
  unitaDi, unitaValida, quantitaDi, quantitaParti, siglaUnita, passoDi, inUnita, daUnita, cerca, leggiEtichetta, pulisciSpesa, migraSpesa, sezioneDi, vistaSpesa, ordinaSpesa, aggiornaSpesa, aggiungiRiga, togliRighe, rimettiRighe,
  eShake, consigli,
};
root.Piano = Piano;
if (typeof module !== 'undefined' && module.exports) module.exports = Piano;
})(typeof globalThis !== 'undefined' ? globalThis : this);
