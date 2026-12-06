/* Weekly Menu · app.js
   L'interfaccia. Il piano della settimana arriva da fuori (preparato con Claude) e si importa: piano.js lo legge,
   archivio.js salva tutto sul telefono e, se GitHub è collegato, nel repository privato dei dati. */
(() => {
'use strict';
const P = window.Piano;

/* ---------- costanti ---------- */
const MACROS = [
  { key: 'kcal', name: 'Calorie', short: 'kcal', unit: ' kcal', col: 'var(--m-kcal)' },
  { key: 'grassi', name: 'Grassi', short: 'Grassi', unit: ' g', col: 'var(--m-g)' },
  { key: 'carboidrati', name: 'Carboidrati', short: 'Carb.', unit: ' g', col: 'var(--m-c)' },
  { key: 'fibre', name: 'Fibre', short: 'Fibre', unit: ' g', col: 'var(--m-f)' },
  { key: 'proteine', name: 'Proteine', short: 'Prot.', unit: ' g', col: 'var(--m-p)' },
];
const MK = Object.fromEntries(MACROS.map((m) => [m.key, m]));
const ICO_PASTO = { colazione: 'coffee', spuntino_mattina: 'apple', pranzo: 'utensils', spuntino_pomeriggio: 'apple', cena: 'moon' };
const A_PASTO = { colazione: 'a colazione', spuntino_mattina: 'allo spuntino della mattina', pranzo: 'a pranzo', spuntino_pomeriggio: 'allo spuntino del pomeriggio', cena: 'a cena' };
const ICO_TIPO = { riposo: 'bed', palestra: 'dumbbell', apnea: 'waves' };
const EXTRA_MEALS = [
  { name: 'Pre-allenamento', ico: 'zap', time: '17:30' },
  { name: 'Post-allenamento', ico: 'biceps-flexed', time: '19:00' },
  { name: 'Spuntino serale', ico: 'coffee', time: '22:00' },
];
/* i pasti extra salvati prima avevano un'emoji: la traduco nell'icona */
const ICO_VECCHIE = { '\u26A1': 'zap', '\uD83D\uDCAA': 'biceps-flexed', '\uD83C\uDF75': 'coffee', '\uD83C\uDF74': 'utensils' };
const LINK_FORMATO = 'https://github.com/cicchub/weekly-menu/blob/main/FORMATO.md';
const OBIETTIVI_INIZIALI = P.OBIETTIVI_INIZIALI;

/* ---------- utilità ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clona = (v) => JSON.parse(JSON.stringify(v));
let seq = 0;
/* id ordinabili nel tempo: le aggiunte restano in coda anche dopo il salvataggio */
const nuovoId = (p) => (p || 'b') + Date.now().toString(36) + (seq++ % 1296).toString(36).padStart(2, '0');
/* un numero che manca non diventa mai «NaN» o «undefined»: si vede un trattino */
const finito = (n) => typeof n === 'number' && isFinite(n);
const numOk = (n) => n !== null && n !== '' && n !== undefined && finito(+n);
const fmt0 = (n) => (numOk(n) ? Math.round(+n).toLocaleString('it-IT') : '–');
const fmt1 = (n) => (numOk(n) ? (Math.round(+n * 10) / 10).toLocaleString('it-IT', { maximumFractionDigits: 1 }) : '–');
const fmtG = (n) => (Math.abs(n) < 10 ? fmt1(n) : fmt0(n));
const fmtM = (m, n) => (m.key === 'kcal' ? fmt0(n) : fmtG(n));
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt0(Math.abs(n));
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const andJoin = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a[0]);
/* numeri scritti a mano: «1,5», «1 500» e «1.5» valgono lo stesso. Restituisce NaN se non è un numero, null se è vuoto */
const leggiNumero = (t) => { const x = String(t).trim().replace(/\s/g, '').replace(',', '.'); return x === '' ? null : Number(x); };
const numeroTesto = (n) => String(n).replace('.', ',');
const QTA_MAX = 5000; /* una quantità oltre questo numero (in grammi, ml o pezzi) è un errore di battitura */
const qtaValida = (n) => n !== null && isFinite(n) && n >= 0 && n <= QTA_MAX;
/* i grammi di una voce: mai sotto zero, al decimo di grammo */
const arrotondaG = (g) => Math.max(0, Math.round(g * 10) / 10);
/* il passo di − e +: una porzione, o un pezzo per gli alimenti a pezzi */
const unPasso = (a) => '1 ' + (P.unitaDi(a).tipo === 'pezzo' ? P.unitaDi(a).singolare : 'porzione');
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'value') n.value = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return n;
}
/* append e replaceChildren scriverebbero «null» per un pezzo vuoto: queste due funzioni lo saltano */
const pulisci = (k) => k.flat(Infinity).filter((x) => x != null && x !== false && x !== true).map((x) => (x.nodeType ? x : String(x)));
const riempi = (n, ...k) => { n.replaceChildren(...pulisci(k)); return n; };
const aggiungi = (n, ...k) => { n.append(...pulisci(k)); return n; };
/* icone a linea di Lucide (icone.js), tutte con lo stesso spessore */
const NS = 'http://www.w3.org/2000/svg';
const ALIAS_ICONE = { chev: 'chevron-right', back: 'chevron-left', swap: 'arrow-left-right', gear: 'settings' };
function icon(name, cls) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'i' + (cls ? ' ' + cls : '') })) svg.setAttribute(k, v);
  for (const [tag, at] of ((window.ICONE || {})[ALIAS_ICONE[name] || name] || [])) {
    const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); svg.append(e);
  }
  return svg;
}
/* un messaggio con la sua icona: errore o fatto */
function segnala(el, tipo, testo) {
  el.classList.add('esito'); el.classList.toggle('esito--errore', tipo === 'errore');
  return riempi(el, testo ? icon(tipo === 'errore' ? 'triangle-alert' : 'circle-check') : null, testo || '');
}
let timerAvviso = null, erroreFinoA = 0;
function avviso(msg, azione) {
  /* un errore resta visibile i suoi 5 secondi: un «Salvato» che arriva subito dopo non lo copre */
  if (Date.now() < erroreFinoA) return;
  const a = $('#avviso');
  riempi(a, h('span', { text: msg }), azione ? h('button', { type: 'button', class: 'textbtn avviso__az', 'data-k': 'avviso-azione', onclick: () => { clearTimeout(timerAvviso); a.hidden = true; azione.fn(); } }, azione.etichetta) : null);
  a.style.transition = ''; a.style.transform = ''; a.style.opacity = '';
  a.hidden = false;
  durataAvviso = azione ? 6000 : 5000;
  clearTimeout(timerAvviso); timerAvviso = setTimeout(() => { a.hidden = true; }, durataAvviso);
}
let durataAvviso = 5000;
/* l'avviso si chiude anche trascinandolo verso l'alto, come le notifiche dell'iPhone: segue il dito; oltre metà della sua
   altezza, o con un colpo veloce, sparisce (l'azione resta fatta), altrimenti torna al suo posto. Un tocco senza
   movimento resta un tocco: «Annulla» funziona come prima */
(function () {
  const a = document.getElementById('avviso'); if (!a) return;
  const sposta = (dy, anima) => {
    a.style.transition = anima ? 'transform .25s cubic-bezier(.2,.9,.3,1), opacity .25s' : 'none';
    a.style.transform = dy ? 'translateX(-50%) translateY(' + dy + 'px)' : '';
  };
  let trascinato = false;
  a.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const y0 = ev.clientY; const x0 = ev.clientX; const t0 = performance.now(); let dy = 0; let attivo = false;
    trascinato = false;
    const via = () => { window.removeEventListener('pointermove', muovi); window.removeEventListener('pointerup', su); window.removeEventListener('pointercancel', annulla); };
    function muovi(e) {
      const d = e.clientY - y0;
      if (!attivo) {
        if (Math.abs(d) < 8 && Math.abs(e.clientX - x0) < 8) return;
        attivo = true; trascinato = true; clearTimeout(timerAvviso);
      }
      /* verso l'alto segue il dito; verso il basso fa un po' di resistenza */
      dy = d < 0 ? d : d / 4;
      sposta(dy, false);
      a.style.opacity = d < 0 ? String(Math.max(0.3, 1 + d / (a.offsetHeight * 2 || 1))) : '';
    }
    function torna() {
      sposta(0, !riduciMovimento()); a.style.opacity = '';
      clearTimeout(timerAvviso); timerAvviso = setTimeout(() => { a.hidden = true; }, durataAvviso);
    }
    /* il clic che il browser manda subito dopo l'ultimo movimento si ignora; poi i tocchi tornano a valere (anche con VoiceOver) */
    const fineTrascinamento = () => setTimeout(() => { trascinato = false; }, 0);
    function su() {
      via(); if (!attivo) return;
      fineTrascinamento();
      const vel = -dy / Math.max(1, performance.now() - t0);
      if (-dy > a.offsetHeight / 2 || (vel > 0.5 && -dy > 20)) {
        if (riduciMovimento()) { a.hidden = true; return; }
        sposta(-(a.offsetHeight + a.getBoundingClientRect().top + 20), true); a.style.opacity = '0';
        setTimeout(() => { a.hidden = true; }, 260);
      } else torna();
    }
    function annulla() { via(); if (attivo) { fineTrascinamento(); torna(); } }
    window.addEventListener('pointermove', muovi); window.addEventListener('pointerup', su); window.addEventListener('pointercancel', annulla);
  });
  /* dopo un trascinamento il dito che si alza non deve premere «Annulla» */
  a.addEventListener('click', (ev) => { if (trascinato) { trascinato = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
})();
/* il nome del macro, sempre scritto, con il suo colore accanto */
/* i valori per 100 g in una riga, nell'ordine di MACROS: «120 kcal, grassi 2 g, carboidrati 14 g…»; senza = chiavi da lasciare fuori */
const testoMacro = (v, sep, senza) => MACROS.filter((x) => !(senza || []).includes(x.key)).map((x) => (x.key === 'kcal' ? fmt0(v.kcal) + ' kcal' : lc(x.name) + ' ' + fmt1(v[x.key]) + ' g')).join(sep);
const macroTag = (m, text) => h('span', { class: 'mt', style: '--mc:' + m.col }, h('i', { 'aria-hidden': 'true' }), text || m.name);

/* ---------- date (sempre locali, mai in UTC) ---------- */
const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dateOf = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const shiftKey = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
const todayKey = () => keyOf(new Date());
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const weekdayName = (k) => cap(new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(dateOf(k)));
const dayMonth = (k) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }).format(dateOf(k));
const giornoBreve = (k) => cap(new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(dateOf(k)));
const giornoCorto = (k) => cap(new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric' }).format(dateOf(k)));
const ddmm = (k) => k.slice(8, 10) + '/' + k.slice(5, 7);
function mondayOf(k) { const d = dateOf(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return keyOf(d); }
const weekOf = (k) => { const mon = mondayOf(k); return Array.from({ length: 7 }, (_, i) => shiftKey(mon, i)); };
function dayTitle(k) { const t = todayKey(); return k === t ? 'Oggi' : k === shiftKey(t, 1) ? 'Domani' : k === shiftKey(t, -1) ? 'Ieri' : weekdayName(k); }
function rangeTxt(a, b) {
  const A = dateOf(a); const B = dateOf(b);
  if (A.getMonth() === B.getMonth()) return A.getDate() + '–' + dayMonth(b);
  return dayMonth(a) + ' – ' + dayMonth(b);
}
function quandoBreve(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return keyOf(d) === todayKey() ? 'oggi alle ' + ora : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) + ' alle ' + ora;
}

/* ---------- memoria del telefono e archivio ---------- */
let memoriaVera = true;
function memoriaTelefono() {
  try { const s = window.localStorage; s.setItem('wm1:prova', '1'); s.removeItem('wm1:prova'); return s; } catch (e) {
    memoriaVera = false; /* all'avvio lo dico: i dati resterebbero solo finché l'app è aperta */
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  }
}
const memoria = memoriaTelefono();
function apiBase() {
  const h0 = location.hostname;
  if (h0 === 'localhost' || h0 === '127.0.0.1') { const v = memoria.getItem('wm1:api-prova'); if (v) return v; } /* solo per le prove in locale */
  return 'https://api.github.com';
}
const db = { alimenti: null, obiettivi: null, mesi: {}, settimane: {}, spesa: null, foto: {} };
const vuoti = {};
let sheetTipo = null, sheetDraw = null, ricaricaDopo = false;

/* regole di unione: in piano.js, le stesse delle prove */
const regole = P.regoleUnione;
function haDatiUtente() {
  if (Object.values(db.mesi).some((m) => Object.keys(m.giornate).length)) return true;
  if (Object.keys(db.settimane).length || Object.keys(db.spesa.righe).length || Object.keys(db.alimenti.alimenti).length) return true;
  return !Archivio.uguale(db.obiettivi, OBIETTIVI_INIZIALI);
}
const arch = Archivio.crea({
  storage: memoria, api: apiBase(), regole, haDatiUtente,
  onCambio: () => {
    if (sheetTipo === 'modifica') { ricaricaDopo = true; return; }
    carica(); render(); if (sheetDraw) sheetDraw();
  },
  onStato: (s) => mostraStato(s),
});
function scriviFile(path, obj, nota) {
  try { arch.scrivi(path, obj, nota); return null; } catch (e) { return (e && e.message) || 'non riesco a salvare sul telefono'; }
}
function salvaFile(path, obj, nota) {
  try { arch.scrivi(path, obj, nota); return true; } catch (e) { avvisoErrore(e.message || 'Non riesco a salvare sul telefono'); return false; }
}
function avvisoErrore(msg) { erroreFinoA = 0; avviso(msg); erroreFinoA = Date.now() + 5000; }

/* ---------- dati in uso ---------- */
let ANAG = {}, OB = OBIETTIVI_INIZIALI, VIC = P.VICINO, TIPI = [], USO = { conta: {}, pasto: {} };
let versioneDati = 0, proposteRicordate = null; /* i calcoli ricordati valgono finché non cambiano anagrafica e obiettivi */
const SCONOSCIUTO = { nome: 'Alimento sconosciuto', per_100g: {}, porzione_g: 100 };
const cibo = (id) => ANAG[id] || SCONOSCIUTO;
const nomeDi = (id) => (ANAG[id] ? ANAG[id].nome : 'Alimento sconosciuto');
function deriva() {
  versioneDati++; proposteRicordate = null;
  P.impostaReparti(db.alimenti && db.alimenti.reparti);
  ANAG = {};
  for (const [id, r] of Object.entries(db.alimenti.alimenti)) if (isObj(r) && typeof r.nome === 'string') ANAG[id] = r;
  OB = db.obiettivi; VIC = P.vicinoDi(OB);
  const tipi = isObj(OB.tipi) ? OB.tipi : OBIETTIVI_INIZIALI.tipi;
  const ordine = ['riposo', 'palestra', 'apnea'];
  TIPI = Object.keys(tipi).filter((k) => isObj(tipi[k])).sort((a, b) => ((ordine.indexOf(a) + 1) || 99) - ((ordine.indexOf(b) + 1) || 99))
    .map((id) => ({ id, name: String(tipi[id].nome || cap(id)), ico: ICO_TIPO[id] || 'calendar-days' }));
  /* quanto usi ogni alimento, e in quale pasto: serve ai consigli */
  USO = { conta: {}, pasto: {} };
  for (const m of Object.values(db.mesi)) for (const day of Object.values(m.giornate)) {
    if (!isObj(day) || !isObj(day.pasti)) continue;
    for (const [mid, pasto] of Object.entries(day.pasti)) for (const { e } of P.vociDi(pasto)) {
      USO.conta[e.cibo] = (USO.conta[e.cibo] || 0) + 1;
      const pp = USO.pasto[e.cibo] || (USO.pasto[e.cibo] = {}); pp[mid] = (pp[mid] || 0) + 1;
    }
  }
}
/* il formato della prima versione (schema 1) non si converte: quei file si svuotano, dopo una copia di sicurezza.
   Un file senza «schema» (per esempio modificato a mano su GitHub) non è del formato vecchio e resta com'è */
const formatoVecchio = (v) => isObj(v) && typeof v.schema === 'number' && v.schema < 2;
let migraFallita = false;
function migra(leggi) {
  const vecchi = arch.elenco().filter((p) => formatoVecchio(leggi(p)));
  if (!vecchi.length) return false;
  if (!arch.copiaDiSicurezza()) {
    if (!migraFallita) { migraFallita = true; setTimeout(() => avvisoErrore('Ci sono dati del formato di prima, ma la memoria è piena: non li tocco finché non riesco a farne una copia.'), 300); }
    return false;
  }
  for (const p of vecchi) {
    if (p === 'alimenti.json') salvaFile(p, { schema: 2, alimenti: {} }, 'si riparte da zero');
    else if (p === 'obiettivi.json') salvaFile(p, clona(OBIETTIVI_INIZIALI), 'si riparte da zero');
    else if (/^giornate\//.test(p)) salvaFile(p, { schema: 2, giornate: {} }, 'si riparte da zero');
    else if (p === 'spesa.json') salvaFile(p, { schema: 2, righe: {} }, 'si riparte da zero');
    else { const v = leggi(p); v.schema = 2; salvaFile(p, v); }
  }
  return true;
}
function carica() {
  /* ogni file si legge (e si trasforma da testo in dati) una volta sola */
  const letti = new Map();
  const leggi = (p) => { if (!letti.has(p)) letti.set(p, arch.leggi(p)); return letti.get(p); };
  const migrato = migra(leggi);
  if (migrato) letti.clear();
  let a = leggi('alimenti.json');
  if (!isObj(a) || !isObj(a.alimenti)) { a = { schema: 5, reparti: P.REPARTI.slice(), alimenti: {} }; salvaFile('alimenti.json', a, 'alimenti'); }
  else {
    /* l'elenco dei reparti entra in alimenti.json: la prima volta con l'ordine che avevi dato alle sezioni della spesa */
    const sp = leggi('spesa.json');
    const r = P.migraAlimenti(a, isObj(sp) ? sp.sezioni : null); if (r.cambiato) { a = r.alimenti; salvaFile('alimenti.json', a, 'reparti modificabili'); }
  }
  db.alimenti = a;
  P.impostaReparti(a.reparti);
  let o = leggi('obiettivi.json'); let obiettiviMigrati = null;
  if (!isObj(o) || !isObj(o.tipi)) { o = clona(OBIETTIVI_INIZIALI); salvaFile('obiettivi.json', o, 'obiettivi'); }
  else if (!(o.schema >= 3)) {
    /* obiettivi a un numero solo → intervalli: se erano ancora quelli inventati, metto quelli veri */
    const r = P.migraObiettivi(o); o = r.obiettivi; obiettiviMigrati = r.come;
    salvaFile('obiettivi.json', o, 'obiettivi a intervalli');
  }
  db.obiettivi = o;
  let s = leggi('spesa.json');
  if (!isObj(s) || !isObj(s.righe)) { s = P.migraSpesa({}); salvaFile('spesa.json', s, 'spesa'); }
  else if (!(s.schema >= 4)) { s = P.migraSpesa(s); salvaFile('spesa.json', s, 'spesa a 5 sezioni'); }
  db.spesa = P.migraSpesa(s);
  db.mesi = {}; db.settimane = {}; db.foto = {};
  for (const p of arch.elenco()) {
    let m;
    if ((m = p.match(/^giornate\/(\d{4}-\d{2})\.json$/))) { const v = leggi(p); if (isObj(v) && isObj(v.giornate)) { nomiPasti(v); db.mesi[m[1]] = v; } }
    else if ((m = p.match(/^settimane\/(\d{4}-\d{2}-\d{2})\.json$/))) { const v = leggi(p); if (isObj(v) && v.dal) db.settimane[m[1]] = v; }
    else if ((m = p.match(/^foto\/(.+)\.json$/))) { const v = leggi(p); if (isObj(v) && typeof v.immagine === 'string' && v.immagine.startsWith('data:image/')) db.foto[m[1]] = v.immagine; }
  }
  deriva(); erroreAvvio = null;
  if (migrato) setTimeout(() => avviso('Nuova versione: si riparte da zero. Una copia dei dati di prima è in Impostazioni.'), 300);
  else if (obiettiviMigrati) setTimeout(() => avviso(obiettiviMigrati === 'nuovi' ? 'Obiettivi aggiornati: ora sono intervalli, con minimo e massimo. Li trovi in Impostazioni → Obiettivi.' : 'Ho trasformato i tuoi obiettivi in intervalli: controllali in Impostazioni → Obiettivi.'), 300);
}
/* un pasto senza nome (dati scritti a mano) prende il nome del pasto standard, o «Pasto»: mai «undefined» sullo schermo */
function nomiPasti(file) {
  for (const day of Object.values(file.giornate)) {
    if (!isObj(day) || !isObj(day.pasti)) continue;
    for (const [mid, m] of Object.entries(day.pasti)) if (isObj(m) && (typeof m.nome !== 'string' || !m.nome.trim())) m.nome = (P.PASTI.find((x) => x.id === mid) || { nome: 'Pasto' }).nome;
  }
}
const salvaAlimenti = (nota) => salvaFile('alimenti.json', db.alimenti, nota || 'alimenti');
const salvaSpesa = (nota) => salvaFile('spesa.json', db.spesa, nota || 'spesa');

/* ---------- giornate ---------- */
const meseDi = (k) => k.slice(0, 7);
function giornoSalvato(k) { const m = db.mesi[meseDi(k)]; const d = m && m.giornate[k]; return isObj(d) ? d : undefined; }
function getDay(k) { return giornoSalvato(k) || vuoti[k] || (vuoti[k] = P.giornoVuoto()); }
/* l'unica via per salvare una giornata: la prima volta la giornata vuota entra nel file del mese */
function salvaGiorno(k, nota) {
  const mk = meseDi(k);
  const file = db.mesi[mk] || (db.mesi[mk] = { schema: 2, giornate: {} });
  if (!file.giornate[k]) { file.giornate[k] = getDay(k); delete vuoti[k]; }
  salvaFile('giornate/' + mk + '.json', file, nota || 'giornata ' + ddmm(k));
}
function scriviGiorno(k, day) {
  const mk = meseDi(k);
  const file = db.mesi[mk] || (db.mesi[mk] = { schema: 2, giornate: {} });
  file.giornate[k] = day; delete vuoti[k];
}
let timerLento = null, lentoK = null;
function salvaLento(k) { lentoK = k; if (timerLento) return; timerLento = setTimeout(() => { timerLento = null; salvaGiorno(lentoK); }, 400); }
function salvaInSospeso() { if (timerLento) { clearTimeout(timerLento); timerLento = null; salvaGiorno(lentoK); } }

const ORDINE_PASTI = Object.fromEntries(P.ID_PASTI.map((id, i) => [id, i]));
const pastiDi = (day) => Object.entries(isObj(day.pasti) ? day.pasti : {}).filter(([, m]) => isObj(m)).map(([id, m]) => ({ id, m }))
  .sort((a, b) => String(a.m.ora || '').localeCompare(String(b.m.ora || '')) || ((ORDINE_PASTI[a.id] ?? 9) - (ORDINE_PASTI[b.id] ?? 9)) || a.id.localeCompare(b.id));
const voci = P.vociDi;
const icoPasto = (mid, m) => (m.extra ? ICO_VECCHIE[m.ico] || ((window.ICONE || {})[m.ico] ? m.ico : 'utensils') : ICO_PASTO[mid] || 'utensils');
const tipoDi = (day) => TIPI.find((t) => t.id === day.tipo) || TIPI.find((t) => t.id === 'riposo') || TIPI[0];
const alternativeDi = (m) => Object.entries(isObj(m.alternative) ? m.alternative : {}).filter(([, a]) => isObj(a) && isObj(a.alimenti)).sort((x, y) => x[0].localeCompare(y[0]));

/* ---------- calcoli ---------- */
const scale = (id, g) => P.perGrammi(cibo(id), g);
/* i valori di una voce di pasto: bloccati se il pasto è mangiato o il giorno è passato e la scheda è cambiata dopo */
const scaleVoce = (e) => P.perGrammi(P.alimentoVoce(e, ANAG) || SCONOSCIUTO, e.g);
/* «Già mangiato» acceso o spento; spento in un giorno da oggi in poi, il pasto riprende i valori dell'anagrafica */
function cambiaMangiato(k, m) { m.mangiato = !m.mangiato; if (!m.mangiato && k >= todayKey()) P.sbloccaPasto(m); salvaGiorno(k); }
const totPasto = (m) => P.totalePasto(m, ANAG);
const totals = (day) => P.totaleGiorno(day, ANAG);
const intervalliOf = (day) => P.intervalliDi(day, OB);
const valutaDi = (tot, iv) => P.valuta(tot, iv, VIC);
/* lo stato si legge da un'etichetta con un simbolo, non solo dal colore */
const STATO = { dentro: { ico: 'circle-check', testo: 'In obiettivo' }, vicino: { ico: 'equal-approximately', testo: 'Vicino, va bene così' }, lontano: { ico: 'triangle-alert', testo: 'Lontano' } };
const statoTag = (stato, testo) => h('span', { class: 'st st--' + stato }, icon(STATO[stato].ico), testo);
const ivTxt = (m, r) => fmt0(r.min) + '–' + fmt0(r.max) + m.unit;
const nomiStati = (l) => andJoin(l.map((x) => P.NOMI_MACRO[x.chiave]));
const testoStati = (l) => l.map(P.descriviStato).join(' · ');
function statusOf(k) {
  const day = getDay(k); const tot = totals(day); const iv = intervalliOf(day); const val = valutaDi(tot, iv); const lont = P.lontani(val);
  return { day, tot, iv, val, lontani: lont, vicini: val.filter((x) => x.stato === 'vicino'), ok: !lont.length, pieno: P.haContenuto(day) };
}
/* ---------- foto degli alimenti ---------- */
/* la prima lettera (o cifra) del nome, al posto della foto che manca */
const letteraDi = (nome) => ((String(nome).trim().match(/[A-Za-zÀ-ÿ0-9]/) || ['?'])[0]).toUpperCase();
const iniziale = (id, extra) => h('span', { class: 'th th--ini' + (extra ? ' ' + extra : ''), 'aria-hidden': 'true', text: letteraDi(nomeDi(id)) });
function thumb(id, extra) {
  const src = db.foto[id] || (ANAG[id] && typeof ANAG[id].foto === 'string' && /^https:\/\//.test(ANAG[id].foto) ? ANAG[id].foto : null);
  if (!src) return iniziale(id, extra);
  const img = h('img', { class: 'th' + (extra ? ' ' + extra : ''), src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => img.replaceWith(iniziale(id, extra)));
  return img;
}
/* una miniatura quadrata di pochi KB, ritagliata al centro, con fondo bianco per le immagini trasparenti */
const LATO_FOTO = 192;
function quadrato(img) {
  const w = img.naturalWidth || img.width; const hh = img.naturalHeight || img.height; const s = Math.min(w, hh);
  if (!s) return null;
  const c = document.createElement('canvas'); c.width = LATO_FOTO; c.height = LATO_FOTO;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, LATO_FOTO, LATO_FOTO);
  x.drawImage(img, (w - s) / 2, (hh - s) / 2, s, s, 0, 0, LATO_FOTO, LATO_FOTO);
  const dati = c.toDataURL('image/jpeg', 0.82);
  return /^data:image\/jpeg;base64,/.test(dati) && dati.length > 200 ? dati : null;
}
function caricaImmagine(src, cors, ms) {
  return new Promise((ok, ko) => {
    const img = new Image(); let fatto = false;
    const fine = (f, v) => { if (!fatto) { fatto = true; clearTimeout(t); f(v); } };
    const t = setTimeout(() => fine(ko, new Error('tempo scaduto')), ms || 15000);
    if (cors) img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    img.onload = () => fine(ok, img); img.onerror = () => fine(ko, new Error('immagine non leggibile'));
    img.src = src;
  });
}
/* dalla foto trovata online: se il sito lo permette, la salvo come miniatura che si vede anche offline */
async function miniatura(src) {
  try { return quadrato(await caricaImmagine(src, true)); } catch (e) { return null; }
}
/* registro delle ultime operazioni sulle foto: serve a capire cosa è successo se una foto non resta */
const CHIAVE_DIAG = 'wm1:diag-foto';
function registroFoto() { try { const v = JSON.parse(memoria.getItem(CHIAVE_DIAG) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function annotaFoto(voce) {
  try { const l = registroFoto(); l.unshift(Object.assign({ quando: new Date().toISOString() }, voce)); memoria.setItem(CHIAVE_DIAG, JSON.stringify(l.slice(0, 10))); } catch (e) { /* il registro non è indispensabile */ }
}
function conTempo(promessa, ms) {
  return new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('tempo scaduto')), ms); promessa.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); ko(e); }); });
}
/* dalla foto scelta sul telefono (anche HEIC, che Safari sa leggere): il file si legge direttamente, senza trasformarlo
   prima in un testo enorme, e si riduce subito. Se la lettura come immagine non riesce provo con createImageBitmap */
async function fotoDaFile(file) {
  const t0 = Date.now();
  if (!file) return { errore: 'Nessuna foto scelta.' };
  const heic = /hei[cf]/i.test(file.type || '') || /\.hei[cf]$/i.test(file.name || '');
  const info = { tipo: file.type || (heic ? 'HEIC' : 'sconosciuto'), kb: Math.round((file.size || 0) / 1024) };
  if (file.type && !/^image\//.test(file.type) && !heic) { annotaFoto(Object.assign(info, { esito: 'non è un’immagine' })); return { errore: 'Questo file non è un’immagine.' }; }
  if (!file.size) { annotaFoto(Object.assign(info, { esito: 'file vuoto' })); return { errore: 'La foto è arrivata vuota: se è su iCloud, aspetta che si scarichi e riprova.' }; }
  const url = URL.createObjectURL(file);
  let dati = null; let via = '';
  try {
    try { dati = quadrato(await caricaImmagine(url, false, 30000)); via = 'immagine'; } catch (e) { via = 'immagine non riuscita'; }
    if (!dati && typeof createImageBitmap === 'function') {
      try { const bmp = await conTempo(createImageBitmap(file), 30000); dati = quadrato(bmp); if (bmp.close) bmp.close(); via += ', bitmap'; } catch (e) { via += ', bitmap non riuscita'; }
    }
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  annotaFoto(Object.assign(info, { ms: Date.now() - t0, esito: dati ? 'pronta (' + Math.round(dati.length / 1024) + ' KB)' : 'non letta', via }));
  if (dati) return { dati };
  return { errore: heic ? 'Non riesco a leggere questa foto HEIC: prova a sceglierla di nuovo o a scattarne un’altra.' : 'Non riesco a leggere questa foto: prova a sceglierla da Foto o a scattarne un’altra.' };
}
/* la foto si vede dal sito, anche se non si può salvare come miniatura */
const siVede = (src) => caricaImmagine(src, false, 15000).then(() => true, () => false);
async function provaFoto(src) {
  const dati = await miniatura(src);
  if (dati) return { stato: 'salvata', dati };
  if (/^https:/.test(src) && await siVede(src)) return { stato: 'dal-sito' };
  return { stato: 'non-trovata' };
}

/* ---------- consigli in fondo a ogni giornata: le regole sono in piano.js, senza AI ---------- */
function toMeal(mid, m) { return !m.extra && A_PASTO[mid] ? A_PASTO[mid] : 'a «' + m.nome + '»'; }
const consigliVisti = {}; /* per giornata: le mosse già mostrate, per «Altri consigli» */
function titoloMossa(day, mv) {
  const m = day.pasti[mv.pasto] || {}; const fn = lc(nomeDi(mv.cibo));
  if (mv.tipo === 'aggiungi') return { titolo: 'Aggiungi ' + fn + ' ' + toMeal(mv.pasto, m), dett: fmt0(mv.g) + ' g' };
  return { titolo: (mv.tipo === 'aumenta' ? 'Più ' : 'Meno ') + fn + ' ' + toMeal(mv.pasto, m), dett: 'da ' + fmt0(mv.da) + ' a ' + fmt0(mv.g) + ' g' };
}
function applyMove(k, mv) {
  const day = getDay(k); const m = day.pasti[mv.pasto];
  if (!isObj(m) || m.mangiato || m.libero) return false;
  if (!isObj(m.alimenti)) m.alimenti = {};
  if (mv.tipo === 'aggiungi') m.alimenti[nuovoId()] = { cibo: mv.cibo, g: mv.g };
  else { const e = m.alimenti[mv.voce]; if (!isObj(e)) return false; e.g = mv.g; }
  return true;
}
function effetto(delta) {
  const parti = MACROS.filter((x) => Math.abs(delta[x.key]) >= (x.key === 'kcal' ? 5 : 1)).map((x) =>
    h('span', { class: 'eff' }, macroTag(x, x.key === 'kcal' ? 'kcal' : lc(x.name)), ' ' + signed(delta[x.key]) + (x.key === 'kcal' ? '' : ' g')));
  return parti.length ? h('span', { class: 'effs' }, parti) : null;
}
function coachKids(k) {
  const st = statusOf(k); const day = st.day;
  if (!st.pieno) return [h('p', { class: 'coach__sub', text: 'Quando la giornata ha dei pasti, qui ti dico se sei negli intervalli e cosa cambiare.' })];
  if (st.val.every((x) => x.stato === 'dentro')) return [h('p', { class: 'coach__msg' }, statoTag('dentro', 'Tutti i valori sono negli intervalli.'))];
  const firma = JSON.stringify(day);
  let visti = consigliVisti[k];
  if (!visti || visti.firma !== firma) visti = consigliVisti[k] = { firma, escludi: [] };
  /* i consigli si ricalcolano solo se cambiano la giornata, i consigli già visti o l'anagrafica */
  const chiave = versioneDati + '|' + visti.escludi.join(',');
  if (visti.chiave !== chiave) { visti.c = P.consigli(day, { alimenti: ANAG, intervalli: st.iv, vicino: VIC, uso: USO, escludi: visti.escludi, max: 3 }); visti.chiave = chiave; }
  const c = visti.c;
  const lont = P.lontani(c.prima); const vic = c.prima.filter((x) => x.stato === 'vicino');
  const kids = [];
  if (lont.length) kids.push(h('p', { class: 'coach__msg' }, statoTag('lontano', 'Lontano dall’intervallo: ' + testoStati(lont) + '.')));
  if (vic.length) kids.push(h('p', { class: 'coach__msg' }, statoTag('vicino', 'Vicino all’intervallo: ' + testoStati(vic) + '.')));
  const fuori = lont.length + vic.length;
  if (c.mosse.length) {
    kids.push(h('p', { class: 'coach__sub', text: (visti.escludi.length ? 'Altre mosse' : 'Per riportar' + (fuori === 1 ? 'lo' : 'li') + ' dentro l’intervallo') + (c.mosse.length === 1 ? ':' : ', in quest’ordine:') }));
    for (const mv of c.mosse) {
      const t = titoloMossa(day, mv);
      kids.push(h('div', { class: 'sugg' }, thumb(mv.cibo),
        h('div', { class: 'sugg__t' }, h('b', { text: t.titolo }), h('span', { class: 'sugg__d', text: t.dett }), effetto(mv.delta)),
        h('button', { type: 'button', class: 'pill pill--tint', 'data-k': 'mv-' + mv.chiave, onclick: () => { if (applyMove(k, mv)) { salvaGiorno(k, 'consigli ' + ddmm(k)); render(); } } }, 'Applica')));
    }
    const restano = P.lontani(c.dopo); const restaVic = c.dopo.filter((x) => x.stato === 'vicino');
    const conQ = 'Con ' + (c.mosse.length === 1 ? 'questa mossa' : 'queste mosse');
    kids.push(h('p', { class: 'coach__after', text: restano.length ? conQ + ' resterebbe lontano: ' + testoStati(restano) + '.'
      : restaVic.length ? conQ + ' nessun valore resta lontano; vicino all’intervallo: ' + nomiStati(restaVic) + '.' : conQ + ' tutti i valori tornano negli intervalli.' }));
    if (c.shake) kids.push(h('p', { class: 'coach__sub', text: 'Le proteine restano lontane anche cambiando il cibo: per questo propongo lo shake.' }));
  } else kids.push(h('p', { class: 'coach__sub', text: visti.escludi.length ? 'Non ho altri consigli per questa giornata.' : c.tuttiBloccati ? 'Tutti i pasti sono già mangiati o liberi: non ho mosse da proporre.' : 'Non trovo una mossa semplice che aiuti: prova a cambiare un alimento a mano.' }));
  kids.push(h('div', { class: 'acts' },
    c.mosse.length > 1 ? h('button', { type: 'button', class: 'pill pill--tint', onclick: () => { c.mosse.forEach((mv) => applyMove(k, mv)); salvaGiorno(k, 'consigli ' + ddmm(k)); render(); } }, 'Applica tutte') : null,
    c.mosse.length ? h('button', { type: 'button', class: 'pill pill--plain', 'data-k': 'altri-consigli', onclick: () => { visti.escludi = visti.escludi.concat(c.mosse.map((mv) => mv.chiave)); render(); } }, 'Altri consigli')
      : visti.escludi.length ? h('button', { type: 'button', class: 'pill pill--plain', onclick: () => { visti.escludi = []; render(); } }, 'Ricomincia') : null));
  if (c.bloccati && !c.tuttiBloccati) kids.push(h('p', { class: 'coach__sub', text: 'Non tocco i pasti già mangiati e i pasti liberi.' }));
  return kids;
}

/* ---------- stato del salvataggio, in alto in ogni sezione ---------- */
/* sempre la stessa nuvola: grigia, con una leggera pulsazione durante l'invio, rossa se c'è un errore */
const STATI_ROSSI = ['errore', 'conflitti', 'scelta', 'aggiorna'];
/* la frase che spiega lo stato, quella che si legge toccando l'icona */
function fraseStato(s) {
  const ora = s.ultimo ? new Date(s.ultimo).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
  const giorno = s.ultimo && keyOf(new Date(s.ultimo)) !== todayKey() ? ' del ' + new Date(s.ultimo).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : '';
  switch (s.stato) {
    case 'salvato': return scadenzaVicina(s.scadenza) ? 'Salvato su GitHub, ma il token sta per scadere' : 'Salvato su GitHub' + (ora ? ' alle ' + ora + giorno : '');
    case 'da-inviare': return 'Salvato sul telefono, invio tra pochi secondi';
    case 'invio': return 'Invio a GitHub in corso…';
    case 'offline': return 'Senza rete: salvo appena torna';
    case 'locale': return 'Salvato sul telefono. GitHub non è collegato';
    case 'conflitti': return 'Da risolvere: la stessa voce è cambiata qui e su un altro dispositivo';
    case 'scelta': return 'Da decidere: ci sono dati sia qui sia su GitHub';
    case 'aggiorna': return 'App da aggiornare: un altro dispositivo usa una versione più nuova';
    default: return 'Errore: ' + (s.motivo || s.testo || 'salvataggio non riuscito');
  }
}
/* l'icona cambia solo quando cambia lo stato; l'invio si mostra solo se dura più di un secondo, così non lampeggia */
let statoVisto = null, timerInvio = null, invioLungo = false;
const statiProva = [];
function mostraStato(s) {
  if (s.stato === 'invio') { if (!timerInvio && !invioLungo) timerInvio = setTimeout(() => { timerInvio = null; invioLungo = true; mostraStato(arch.stato()); }, 1000); }
  else { clearTimeout(timerInvio); timerInvio = null; invioLungo = false; }
  let vis = s.stato === 'invio' && !invioLungo ? 'da-inviare' : s.stato;
  if (vis === 'salvato' && scadenzaVicina(s.scadenza)) vis = 'errore';
  const rosso = STATI_ROSSI.includes(vis);
  const frase = fraseStato(s);
  document.querySelectorAll('[data-sync]').forEach((b) => {
    b.setAttribute('aria-label', 'Salvataggio: ' + punto(frase) + ' Dettagli');
    if (b.dataset.vis === vis) return;
    b.dataset.vis = vis; b.className = 'round sync' + (rosso ? ' sync--rosso' : '') + (vis === 'invio' ? ' sync--pulsa' : '');
    if (!b.firstChild) riempi(b, icon('cloud'));
  });
  if (vis !== statoVisto) { statoVisto = vis; if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { statiProva.push(vis); window.__statiSync = statiProva; } }
  document.querySelectorAll('[data-sync-riga]').forEach((p) => { p.textContent = punto(frase + (s.motivo && s.stato !== 'errore' ? '. ' + s.motivo : '')); });
  if (sheetTipo === 'stato' && sheetDraw) sheetDraw();
}
const punto = (t) => /[.…!?]$/.test(t) ? t : t + '.';
function scadenzaVicina(s) { if (!s) return false; const d = dateOf(s) - new Date(); return d < 7 * 864e5; }
/* intestazione come nelle app di Apple: in alto la barra dei pulsanti (indietro a sinistra, azioni a destra),
   sotto il titolo grande su una riga sua, che nessun pulsante copre */
function testata(titolo, sotto, extra, indietro) {
  return h('header', { class: 'top' },
    h('div', { class: 'top__bar' },
      h('div', { class: 'top__sx' }, indietro || null),
      h('div', { class: 'top__r' }, extra || null,
        h('button', { type: 'button', class: 'round sync', 'data-sync': '', 'data-k': 'stato-sync', onclick: apriStato }),
        h('button', { type: 'button', class: 'round', 'aria-label': 'Impostazioni', onclick: apriImpostazioni }, icon('gear')))),
    h('h1', { text: titolo }), sotto ? h('p', { text: sotto }) : null);
}

/* ---------- navigazione ---------- */
/* la pagina a cui porta «indietro»: da Importa a Settimana, dal giorno aperto dalla Settimana alla Settimana */
const paginaPrecedente = () => (current() === 'importa' ? 'settimana' : current() === 'oggi' && state.indietro ? state.indietro : null);
const bottoneIndietro = () => h('button', { type: 'button', class: 'indietro', 'data-k': 'torna-settimana', onclick: () => indietroPagina() }, icon('back'), 'Settimana');
const state = { indietro: null, entra: null, date: todayKey(), card: 0, settimana: mondayOf(todayKey()), bdMacro: 'kcal', cerca: '', imp: null, alimTab: 'alimenti' };
let oggiVisto = todayKey();
const VIEWS = ['oggi', 'settimana', 'spesa', 'alimenti', 'importa'];
const DOCK = ['oggi', 'settimana', 'spesa', 'alimenti'];
const current = () => { const v = (location.hash || '').replace('#', ''); return VIEWS.includes(v) ? v : 'oggi'; };
function go(v) { if (current() === v) render(); else location.hash = v; }
/* l'app può riaprirsi dopo mezzanotte: ricalcolo «oggi» */
function controllaGiorno() {
  const t = todayKey(); if (t === oggiVisto) return;
  const eraOggi = state.date === oggiVisto; oggiVisto = t;
  if (eraOggi) state.date = t;
  render();
}
let dopoRender = [], vistaPrima = null;
/* ---------- testata fissa comune a tutte le sezioni ----------
   Quando il titolo grande esce dallo schermo compare in alto una testata con il titolo piccolo, come nelle app iOS.
   Si ferma sotto l'area sicura (la barra di stato), sta sopra lo strato che la copre e ha il vetro solo sullo sfondo:
   il testo resta nitido. Una sezione può aggiungere una riga sua (testaExtra), che compare quando «segue» esce dallo schermo */
let testaExtra = null;
const testaFissa = $('#testaFissa');
function preparaTestaFissa() {
  const h1 = $('#view header.top h1');
  riempi(testaFissa, h('div', { class: 'testa-fissa__t', text: h1 ? h1.textContent : '' }), testaExtra ? testaExtra.nodo : null);
  controllaTestaFissa();
}
function controllaTestaFissa() {
  const h1 = $('#view header.top h1');
  if (!h1) { testaFissa.classList.remove('su', 'con-extra'); return; }
  const soglia = testaFissa.getBoundingClientRect().top + 44;
  const titolo = h1.getBoundingClientRect().bottom < soglia;
  const extra = !!(testaExtra && testaExtra.segue && testaExtra.segue.isConnected && testaExtra.segue.getBoundingClientRect().bottom < soglia + 40);
  testaFissa.classList.toggle('su', titolo || extra);
  testaFissa.classList.toggle('con-extra', extra);
}
window.addEventListener('scroll', controllaTestaFissa, { passive: true });
/* l'altezza delle righe scritte a mano, tutte insieme: prima tutte le scritture, poi tutte le letture,
   così il telefono calcola la pagina una volta sola e non una per riga */
function adattaCampi() {
  const campi = [...document.querySelectorAll('.buy__campo')]; if (!campi.length) return;
  for (const t of campi) t.style.height = 'auto';
  const alt = campi.map((t) => t.scrollHeight);
  campi.forEach((t, i) => { t.style.height = alt[i] + 'px'; });
}
window.addEventListener('resize', () => {
  controllaTestaFissa();
  adattaCampi(); /* girando il telefono le righe di testo cambiano larghezza */
});
let erroreAvvio = null;
function render() {
  const v = current();
  /* se i dati non si sono letti, niente pagine dove scrivere: si salverebbe sopra ai dati veri */
  if (erroreAvvio || !db.alimenti || !db.obiettivi || !db.spesa) {
    riempi($('#view'), h('div', { class: 'card info vuoto' }, segnala(h('p', { class: 'info__t' }), 'errore', 'Non riesco a leggere i dati del telefono'),
      h('p', { class: 'hint', text: (erroreAvvio ? erroreAvvio + '. ' : '') + 'Per non rovinarli, l’app non mostra niente finché non si leggono. Prova a chiuderla e riaprirla; se resta così, scrivimi cosa c’è scritto qui.' })));
    return;
  }
  /* l'importazione sta dentro Settimana: nel dock resta evidenziata Settimana */
  const voce = v === 'importa' ? 'settimana' : v;
  /* il percorso fra le pagine (Settimana → giorno) vale finché resti sul giorno */
  if (v !== 'oggi') state.indietro = null;
  document.querySelectorAll('.dock a').forEach((a) => { if (a.dataset.tab === voce) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  muoviPillola(DOCK.indexOf(voce), vistaPrima !== null && vistaPrima !== v);
  /* le righe spuntate da un'ora si cancellano all'apertura, a ogni cambio di pagina e ogni minuto (controllaSpunte) */
  if (vistaPrima !== v) pulisciSpesaOra();
  vistaPrima = v;
  /* tengo posizione e fuoco: ridisegnare non deve far saltare lo schermo */
  const y = window.scrollY; const att = document.activeElement; const fk = att && att.getAttribute && att.getAttribute('data-k');
  dopoRender = []; testaExtra = null;
  const view = $('#view');
  if (v !== 'spesa') spesaSelezione = null;
  rigaAperta = null;
  if (v === 'settimana') riempi(view, viewWeek());
  else if (v === 'spesa') riempi(view, viewSpesaPagina());
  else if (v === 'importa') riempi(view, viewImporta());
  else if (v === 'alimenti') riempi(view, viewAlimenti());
  else riempi(view, viewDay());
  for (const f of dopoRender) f();
  if (v === 'spesa') adattaCampi();
  document.body.classList.toggle('in-selezione', !!spesaSelezione);
  if (y && document.documentElement.scrollHeight > y) window.scrollTo(0, y);
  preparaTestaFissa();
  if (fk) { const n = view.querySelector('[data-k="' + CSS.escape(fk) + '"]'); if (n) try { n.focus({ preventScroll: true }); } catch (e) { /* niente */ } }
  const fuoco = document.activeElement;
  if (!(fuoco && fuoco.matches && fuoco.matches('.buy__campo, .buy__in, .qty__in'))) arch.occupato(false, 'campo');
  mostraStato(arch.stato());
}

/* ---------- dock: la pillola evidenzia la voce aperta; si può trascinare con il dito su un'altra voce ---------- */
const pillola = () => document.querySelector('.dock__pill');
function muoviPillola(i, anima) {
  const p = pillola(); if (!p) return;
  p.hidden = i < 0;
  if (i < 0) return;
  p.style.transition = anima ? '' : 'none';
  p.style.transform = 'translateX(' + (i * 100) + '%)';
  if (!anima) { p.getBoundingClientRect(); p.style.transition = ''; }
}
function dockTrascinabile() {
  const dock = document.querySelector('.dock__in'); if (!dock) return;
  let blocca = false;
  dock.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const a = ev.target.closest('a'); const p = pillola();
    /* si trascina solo partendo dalla pillola, cioè dalla voce aperta */
    if (!a || !p || a.getAttribute('aria-current') !== 'page') return;
    const box = dock.getBoundingClientRect(); const voci = [...dock.querySelectorAll('a')];
    const largo = voci[0].getBoundingClientRect().width; const x0 = ev.clientX; const sinistra0 = voci.indexOf(a) * largo;
    let mosso = false; let dove = voci.indexOf(a);
    try { dock.setPointerCapture(ev.pointerId); } catch (e) { /* niente */ }
    const muovi = (e) => {
      const dx = e.clientX - x0;
      if (!mosso && Math.abs(dx) < 6) return;
      if (!mosso) { mosso = true; p.classList.add('dock__pill--presa'); p.style.transition = 'none'; }
      const x = Math.max(0, Math.min(box.width - 12 - largo, sinistra0 + dx));
      p.style.transform = 'translateX(' + x + 'px)';
      dove = Math.max(0, Math.min(voci.length - 1, Math.round(x / largo)));
      voci.forEach((v, j) => v.classList.toggle('dock__sotto', j === dove));
    };
    const fine = () => {
      dock.removeEventListener('pointermove', muovi); dock.removeEventListener('pointerup', fine); dock.removeEventListener('pointercancel', fine);
      voci.forEach((v) => v.classList.remove('dock__sotto'));
      p.classList.remove('dock__pill--presa'); p.style.transition = '';
      if (!mosso) return;
      blocca = true; setTimeout(() => { blocca = false; }, 50);
      p.style.transform = 'translateX(' + (dove * 100) + '%)';
      const v = voci[dove].dataset.tab;
      if (v !== current()) location.hash = v; else muoviPillola(dove, true);
    };
    dock.addEventListener('pointermove', muovi); dock.addEventListener('pointerup', fine); dock.addEventListener('pointercancel', fine);
  });
  /* dopo un trascinamento il rilascio non conta come tocco */
  dock.addEventListener('click', (e) => { if (blocca) { e.preventDefault(); e.stopPropagation(); } }, true);
}

/* ---------- giornata ---------- */
/* l'arco: la fascia è l'intervallo dell'obiettivo, la linea piena è il valore della giornata */
function gaugeSvg(pct, da, a) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 220 122'); s.setAttribute('aria-hidden', 'true');
  const p = (cls) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('class', cls); e.setAttribute('d', 'M20 110 A90 90 0 0 1 200 110'); e.setAttribute('pathLength', '100'); return e; };
  const bg = p('g-bg'); const band = p('g-band'); const fg = p('g-fg');
  const x0 = Math.max(0, Math.min(100, da)); const x1 = Math.max(x0 + 0.5, Math.min(100, a));
  band.setAttribute('stroke-dasharray', (x1 - x0).toFixed(2) + ' 200'); band.setAttribute('stroke-dashoffset', (-x0).toFixed(2));
  fg.setAttribute('stroke-dasharray', Math.min(100, pct).toFixed(2) + ' 200'); if (pct < 1) fg.style.opacity = '0';
  s.append(bg, band, fg);
  return s;
}
function schedaMacro(m, x, pieno) {
  const S = STATO[x.stato]; const scala = x.max * 1.25; const u = m.key === 'kcal' ? 'kcal' : 'g';
  const gap = x.verso === 'sotto' ? 'Mancano ' + fmtM(m, x.diff) + m.unit + ' al minimo' : x.verso === 'sopra' ? fmtM(m, x.diff) + m.unit + ' oltre il massimo' : 'Dentro l’intervallo';
  const destra = !pieno ? null : x.verso === 'sotto' ? h('span', null, 'Al minimo mancano', h('b', { text: fmtM(m, x.diff) + m.unit }))
    : x.verso === 'sopra' ? h('span', null, 'Oltre il massimo di', h('b', { text: fmtM(m, x.diff) + m.unit }))
    : h('span', null, 'Fino al massimo', h('b', { text: fmtM(m, x.max - x.valore) + m.unit }));
  return h('button', { type: 'button', class: 'scheda scheda--' + (pieno ? x.stato : 'vuota'), style: '--mc:' + m.col, 'data-k': 'scheda-' + m.key,
    'aria-label': m.name + ': ' + fmtM(m, x.valore) + m.unit + ' nel piano, obiettivo da ' + fmt0(x.min) + ' a ' + fmt0(x.max) + m.unit + '. ' + (pieno ? gap + '. ' + S.testo : 'Ancora niente nel piano') + '. Apri lo spaccato', onclick: () => openDayBreakdown(m.key) },
    h('span', { class: 'scheda__k' }, macroTag(m)),
    h('span', { class: 'gauge' }, gaugeSvg(x.valore / scala * 100, x.min / scala * 100, x.max / scala * 100),
      h('span', { class: 'gauge__mid' }, h('span', { class: 'gauge__n', text: fmtM(m, x.valore) }), h('span', { class: 'gauge__l', text: u + ' nel piano' }))),
    h('span', { class: 'scheda__row' }, h('span', null, 'Obiettivo', h('b', { text: ivTxt(m, x) })), destra),
    h('span', { class: 'scheda__stato' + (pieno ? ' scheda__stato--' + x.stato : '') }, pieno ? [icon(S.ico), S.testo] : 'Ancora niente nel piano'));
}
function viewDay() {
  const key = state.date; const st = statusOf(key); const { day, tot, iv } = st; const title = dayTitle(key);
  const root = h('div');
  const oggi = key === todayKey() ? null : h('button', { type: 'button', class: 'oggi', 'data-k': 'torna-oggi', onclick: () => {
    const t = todayKey(); state.entra = mondayOf(t) > mondayOf(key) ? 'destra' : mondayOf(t) < mondayOf(key) ? 'sinistra' : null; state.date = t; render(); } }, 'Oggi');
  const indietro = paginaPrecedente() === 'settimana' ? bottoneIndietro() : null;
  aggiungi(root, testata(title, (title === weekdayName(key) ? '' : weekdayName(key) + ' ') + dayMonth(key), oggi, indietro));

  const strip = h('div', { class: 'strip' });
  for (const k of weekOf(key)) {
    const s = statusOf(k);
    aggiungi(strip, h('button', { type: 'button', class: 'sd' + (s.pieno ? (s.ok ? ' perfect' : ' partial') : ''), 'data-k': 'sd-' + k, 'aria-pressed': String(k === key),
      'aria-label': weekdayName(k) + ' ' + dayMonth(k) + (s.pieno ? (s.ok ? ', nessun valore lontano' : ', qualche valore lontano') : ''), onclick: () => { state.date = k; render(); },
      onkeydown: (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); vaiAlGiorno(shiftKey(k, e.key === 'ArrowRight' ? 1 : -1)); } } },
      h('span', { text: weekdayName(k).charAt(0) }), h('span', { class: 'sd__n', text: String(dateOf(k).getDate()) })));
  }
  /* la striscia scorre di lato fra le settimane, come nel Calendario */
  const vistaStrip = h('div', { class: 'strip-vista' }, strip);
  aggiungi(root, vistaStrip);
  scorriSettimana(vistaStrip, strip);
  if (state.entra) {
    const da = state.entra; state.entra = null;
    dopoRender.push(() => {
      strip.style.transition = 'none'; strip.style.transform = 'translateX(' + (da === 'destra' ? '' : '-') + '100%)';
      strip.getBoundingClientRect();
      strip.style.transition = 'transform .25s ease'; strip.style.transform = '';
    });
  }

  const tipo = tipoDi(day);
  aggiungi(root, h('button', { type: 'button', class: 'actc', 'data-k': 'tipo', onclick: openTipo, 'aria-label': 'Tipo di giornata: ' + tipo.name + (day.serata_impegnata ? ', serata impegnata' : '') + '. Tocca per cambiarlo' },
    h('span', { class: 'actc__ico', 'aria-hidden': 'true' }, h('span', null, icon(tipo.ico))),
    h('span', null, h('b', { text: tipo.name }), h('small', { text: 'Obiettivo ' + ivTxt(MK.kcal, iv.kcal) + (day.serata_impegnata ? ' · serata impegnata' : '') })),
    icon('chev')));

  /* riepilogo a schede, da scorrere di lato */
  const track = h('div', { class: 'car__track', id: 'car' }, MACROS.map((m, i) => schedaMacro(m, st.val[i], st.pieno)));
  const dots = h('div', { class: 'dots' }, MACROS.map((m, i) => h('button', { type: 'button', class: 'dot', style: '--mc:' + m.col, 'aria-label': 'Mostra ' + m.name, 'aria-current': String(i === state.card),
    onclick: () => { track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); } })));
  const car = h('section', { class: 'car', 'aria-label': 'Riepilogo della giornata: calorie, grassi, carboidrati, fibre e proteine' }, track, dots);
  let tScroll = null;
  track.addEventListener('scroll', () => {
    clearTimeout(tScroll);
    tScroll = setTimeout(() => {
      const i = Math.max(0, Math.min(MACROS.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
      state.card = i; dots.querySelectorAll('.dot').forEach((d, j) => d.setAttribute('aria-current', String(i === j)));
    }, 60);
  }, { passive: true });
  dopoRender.push(() => { track.scrollLeft = state.card * track.clientWidth; });
  aggiungi(root, car);

  /* riga compatta in alto, quando le schede escono dallo schermo */
  const barra = h('button', { type: 'button', class: 'barra', 'aria-hidden': 'true', tabindex: '-1', onclick: () => openDayBreakdown(MACROS[state.card].key) },
    MACROS.map((m, i) => { const x = st.val[i]; return h('span', { class: 'barra__c' + (st.pieno ? ' barra__c--' + x.stato : '') }, macroTag(m, m.short),
      h('b', null, fmtM(m, tot[m.key]), st.pieno ? icon(STATO[x.stato].ico, 'barra__s') : null)); }));
  /* va nella testata fissa comune, sotto il titolo piccolo, quando le schede escono dallo schermo */
  testaExtra = { nodo: barra, segue: car };

  if (!st.pieno) aggiungi(root, h('div', { class: 'card info vuoto' },
    h('p', { class: 'info__t', text: 'Nessun piano per questo giorno' }),
    h('p', { class: 'hint', text: 'Importa il piano della settimana preparato con Claude, oppure aggiungi gli alimenti a mano con il + di ogni pasto.' }),
    h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill', onclick: () => go('importa') }, 'Importa il piano'))));

  for (const { id: mid, m } of pastiDi(day)) aggiungi(root, mealNode(key, day, mid, m));
  aggiungi(root, h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--soft pill--wide', onclick: openAddMeal }, '+ Aggiungi un pasto')));
  aggiungi(root, h('section', { class: 'sect', id: 'consigli' }, h('div', { class: 'sect__head' }, h('h2', { text: 'Consigli' })), h('div', { class: 'card coach' }, coachKids(key))));
  return root;
}
/* passa alla settimana dopo (n = 1) o prima (n = -1), restando sullo stesso giorno della settimana */
function cambiaSettimana(n) { state.date = shiftKey(state.date, 7 * n); state.entra = n > 0 ? 'destra' : 'sinistra'; render(); }
function vaiAlGiorno(k) {
  if (mondayOf(k) !== mondayOf(state.date)) state.entra = k > state.date ? 'destra' : 'sinistra';
  state.date = k; render();
  const b = document.querySelector('[data-k="sd-' + k + '"]'); if (b) b.focus();
}
/* un gesto che parte solo se il movimento è soprattutto orizzontale: in verticale la pagina scorre come sempre.
   f.inizia() quando il gesto risulta orizzontale, f.muovi(mx) a ogni movimento, f.verticale() se risulta verticale,
   f.fine(modo, mx) quando il dito si alza dopo un gesto orizzontale (modo 'x') o senza movimento (modo null) */
function gestoOrizzontale(ev, f) {
  const x0 = ev.clientX; const y0 = ev.clientY; let modo = null; let mx = 0;
  const via = () => { window.removeEventListener('pointermove', muovi); window.removeEventListener('pointerup', su); window.removeEventListener('pointercancel', su); };
  function muovi(e) {
    mx = e.clientX - x0; const my = e.clientY - y0;
    if (!modo) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      modo = Math.abs(mx) > Math.abs(my) * 1.4 ? 'x' : 'y';
      if (modo === 'y') { via(); if (f.verticale) f.verticale(); return; }
      if (f.inizia) f.inizia();
    }
    f.muovi(mx);
  }
  function su() { via(); f.fine(modo, mx); }
  window.addEventListener('pointermove', muovi); window.addEventListener('pointerup', su); window.addEventListener('pointercancel', su);
}
/* subito dopo uno scorrimento laterale, per un attimo il tocco non conta (non apre e non seleziona niente) */
const segnaScorso = (el) => { el.dataset.scorso = '1'; setTimeout(() => { delete el.dataset.scorso; }, 350); };
function scorriSettimana(vista, strip) {
  vista.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const t0 = performance.now(); const W = vista.clientWidth || 1;
    gestoOrizzontale(ev, {
      inizia: () => { strip.style.transition = 'none'; },
      muovi: (dx) => { strip.style.transform = 'translateX(' + dx + 'px)'; },
      fine: (modo, dx) => {
        if (modo !== 'x') return;
        segnaScorso(vista);
        const vel = Math.abs(dx) / Math.max(1, performance.now() - t0);
        strip.style.transition = 'transform .2s ease';
        if (Math.abs(dx) > W / 3 || (Math.abs(dx) > 40 && vel > 0.4)) {
          strip.style.transform = 'translateX(' + (dx < 0 ? '-' : '') + '100%)';
          setTimeout(() => cambiaSettimana(dx < 0 ? 1 : -1), 190);
        } else strip.style.transform = '';
      },
    });
  });
  /* subito dopo uno scorrimento, il tocco non seleziona un giorno */
  vista.addEventListener('click', (e) => { if (vista.dataset.scorso) { e.preventDefault(); e.stopPropagation(); } }, true);
}
function mealNode(key, day, mid, m) {
  const sm = totPasto(m); const items = voci(m); const alts = alternativeDi(m);
  const check = h('button', { type: 'button', class: 'check', 'data-k': 'check-' + mid, 'aria-pressed': String(!!m.mangiato), 'aria-label': m.nome + ': già mangiato', title: 'Già mangiato',
    onclick: () => { cambiaMangiato(key, m); render(); } }, icon('check'));
  const somma = m.libero ? '≈ ' + fmt0(sm.kcal) + ' kcal · ' + fmt0(sm.proteine) + ' g proteine'
    : items.length ? fmt0(sm.kcal) + ' kcal · ' + fmt0(sm.proteine) + ' g proteine' : 'niente in programma';
  const sec = h('section', { class: 'meal' + (m.mangiato ? ' eaten' : '') + (m.libero ? ' meal--libero' : ''), 'data-meal': mid });
  const testa = h('div', { class: 'meal__head' + (m.libero ? ' meal__head--2' : '') + (m.extra ? ' sw-fronte' : '') },
    h('button', { type: 'button', class: 'meal__open', 'data-k': 'open-' + mid, 'aria-label': m.nome + ': apri il pasto', onclick: () => openMealBreakdown(mid) },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(icoPasto(mid, m))),
      h('span', null, h('span', { class: 'meal__name', text: m.nome }), h('span', { class: 'meal__sum', text: somma }))),
    check,
    m.libero ? null : h('button', { type: 'button', class: 'plus', 'data-k': 'plus-' + mid, 'aria-label': 'Aggiungi ' + toMeal(mid, m), onclick: () => openAdd(mid) }, icon('plus')));
  /* un pasto aggiunto a mano si elimina facendo scorrere la sua intestazione verso sinistra */
  if (m.extra) {
    aggiungi(sec, rigaScorrevole(testa, 'Elimina il pasto «' + m.nome + '»', () => {
      const tolto = clona(day.pasti[mid]); delete day.pasti[mid]; salvaGiorno(key, 'pasto tolto ' + ddmm(key)); render();
      avviso('«' + m.nome + '» eliminato.', { etichetta: 'Annulla', fn: () => { const d = getDay(key); if (!isObj(d.pasti)) d.pasti = {}; d.pasti[mid] = tolto; salvaGiorno(key, 'pasto rimesso ' + ddmm(key)); render(); } });
    }, { cls: 'sw sw--testa' }));
  } else aggiungi(sec, testa);
  if (m.libero) {
    aggiungi(sec, h('button', { type: 'button', class: 'libero', onclick: () => openMealBreakdown(mid) },
      h('span', { class: 'tag', text: 'Pasto libero' }), h('span', { class: 'libero__d', text: m.descrizione || 'Senza descrizione' }),
      h('span', { class: 'libero__s', text: 'Stima: ' + MACROS.map((x) => (x.key === 'kcal' ? fmt0(sm.kcal) + ' kcal' : fmt0(sm[x.key]) + ' g ' + lc(x.name))).join(', ') })));
    return sec;
  }
  if (!items.length && !P.ricetteDi(m).length) aggiungi(sec, h('p', { class: 'empty', text: 'Vuoto. Tocca il più per aggiungere.' }));
  /* una riga di alimento; dentro = sta in una ricetta aperta, ed è rientrata sotto di lei */
  const rigaVoce = (eid, e, dentro) => {
    const a = cibo(e.cibo); const st = P.passoDi(a); const v = scaleVoce(e); const nm = nomeDi(e.cibo);
    const q = P.quantitaParti(a, e.g);
    const cambia = (g) => { e.g = arrotondaG(g); salvaGiorno(key); render(); };
    const qv = h('button', { type: 'button', class: 'qty__v', 'data-k': 'qty-' + mid + '-' + eid, 'aria-label': 'Quantità di ' + nm + ': ' + q.corta + (q.nota ? ', ' + q.nota : '') + '. Tocca per scriverla',
      onclick: () => scriviQuantita(qv, a, e.g, cambia) }, q.corta);
    const fronte = h('div', { class: 'food sw-fronte' + (dentro ? ' food--ricetta' : ''), 'data-entry': eid },
      h('button', { type: 'button', class: 'food__main', 'data-k': 'food-' + mid + '-' + eid, onclick: () => openEdit(mid, eid) }, thumb(e.cibo),
        h('span', null, h('b', { text: nm }), h('small', { text: (q.nota ? q.nota + ' · ' : '') + fmt0(v.kcal) + ' kcal' }))),
      h('div', { class: 'qty' },
        h('button', { type: 'button', 'data-k': 'meno-' + mid + '-' + eid, 'aria-label': 'Meno ' + nm + ': ' + unPasso(a), onclick: () => cambia(e.g - st) }, icon('minus')),
        qv,
        h('button', { type: 'button', 'data-k': 'piu-' + mid + '-' + eid, 'aria-label': 'Più ' + nm + ': ' + unPasso(a), onclick: () => cambia(e.g + st) }, icon('plus'))));
    aggiungi(sec, rigaScorrevole(fronte, 'Togli «' + nm + '» dal pasto', () => {
      const tolto = clona(m.alimenti[eid]); delete m.alimenti[eid]; salvaGiorno(key); render();
      avviso('«' + nm + '» tolto dal pasto.', { etichetta: 'Annulla', fn: () => { const mm = getDay(key).pasti[mid]; if (!isObj(mm)) return; if (!isObj(mm.alimenti)) mm.alimenti = {}; mm.alimenti[eid] = tolto; salvaGiorno(key); render(); } });
    }));
  };
  /* prima le ricette, ognuna una riga sola che si apre e si chiude; poi gli alimenti fuori da ogni ricetta */
  for (const { id: rid, r } of P.ricetteDi(m)) {
    const tr = P.totaleRicetta(m, rid, ANAG); const dentro = P.vociRicetta(m, rid); const aperta = !!r.aperta;
    aggiungi(sec, h('div', { class: 'ric' + (aperta ? ' ric--aperta' : ''), 'data-ricetta': rid },
      h('button', { type: 'button', class: 'ric__main', 'data-k': 'ric-' + mid + '-' + rid, 'aria-label': 'Ricetta ' + r.nome + ': ' + fmt0(tr.kcal) + ' kcal, ' + (dentro.length === 1 ? '1 alimento' : dentro.length + ' alimenti') + '. Apri la ricetta', onclick: () => openRicetta(mid, rid) },
        h('span', { class: 'th th--ico ric__ico', 'aria-hidden': 'true' }, icon('chef-hat')),
        h('span', null, h('b', { text: r.nome }), h('small', { text: fmt0(tr.kcal) + ' kcal' }),
          h('small', { class: 'ric__macro', text: MACROS.slice(1).map((x) => x.short + ' ' + fmtM(x, tr[x.key])).join(' · ') + ' g' }))),
      h('button', { type: 'button', class: 'ric__apri', 'data-k': 'ric-apri-' + mid + '-' + rid, 'aria-expanded': String(aperta), 'aria-label': (aperta ? 'Chiudi' : 'Apri') + ' gli alimenti della ricetta ' + r.nome,
        onclick: () => { if (aperta) delete r.aperta; else r.aperta = true; salvaGiorno(key, 'ricetta ' + (aperta ? 'chiusa' : 'aperta') + ' ' + ddmm(key)); render(); } }, icon('chev'))));
    if (aperta) {
      if (!dentro.length) aggiungi(sec, h('p', { class: 'empty empty--ricetta', text: 'Nessun alimento: aprila e aggiungine.' }));
      for (const { id: eid, e } of dentro) rigaVoce(eid, e, true);
    }
  }
  for (const { id: eid, e } of P.vociSciolte(m)) rigaVoce(eid, e, false);
  if (alts.length) aggiungi(sec, h('div', { class: 'meal__alt' },
    h('span', { text: alts.length === 1 ? '1 alternativa' : alts.length + ' alternative' }),
    h('button', { type: 'button', class: 'pill pill--soft', 'data-k': 'cambia-' + mid, onclick: () => openAlternatives(mid) }, icon('swap'), 'Cambia')));
  return sec;
}
/* una riga che, fatta scorrere verso sinistra, mostra il cestino rosso; fino in fondo elimina. Uguale in giornata, spesa e reparti.
   o.cls: le classi della riga (di solito «sw»); o.dietro: la classe dello strato con il cestino; o.attr: altri attributi;
   o.daSola: false quando è la lista ad avviare lo scorrimento (nella spesa, che ha anche le maniglie) */
function rigaScorrevole(fronte, etichetta, elimina, o) {
  o = o || {};
  fronte.classList.add('sw-fronte');
  const riga = h('div', Object.assign({ class: o.cls || 'sw' }, o.attr || {}),
    h('div', { class: o.dietro || 'sw__dietro' }, h('button', { type: 'button', class: 'buy__cestino', tabindex: '-1', 'aria-label': etichetta, onclick: () => elimina() }, icon('trash-2'))), fronte);
  riga.elimina = elimina;
  if (o.daSola !== false) riga.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (ev.target.closest('.buy__cestino, input')) return;
    scorriRiga(riga, ev);
  });
  /* subito dopo uno scorrimento laterale, il tocco non apre la riga e non cambia la spunta */
  riga.addEventListener('click', (e) => { if (riga.dataset.scorso && !e.target.closest('.buy__cestino')) { e.preventDefault(); e.stopPropagation(); } }, true);
  return riga;
}
/* un tocco sulla quantità la trasforma in un campo con il tastierino numerico, aperto subito.
   Il fuoco va dato nello stesso tocco, altrimenti l'iPhone non apre la tastiera */
function scriviQuantita(btn, a, g, salva) {
  const n0 = P.inUnita(a, g);
  const input = h('input', { class: 'qty__in', type: 'text', inputmode: 'decimal', enterkeyhint: 'done', autocomplete: 'off', value: numeroTesto(n0), 'aria-label': 'Quantità in ' + P.siglaUnita(a, 2) });
  const box = h('span', { class: 'qty__scrivi' }, input, h('span', { class: 'qty__u', text: P.siglaUnita(a, n0) }));
  btn.replaceWith(box);
  arch.occupato(true, 'campo');
  input.focus();
  try { input.setSelectionRange(0, input.value.length); } catch (e) { /* niente */ }
  let fatto = false; const scritto0 = input.value;
  const chiudi = (tieni) => {
    if (fatto) return; fatto = true;
    arch.occupato(false, 'campo');
    const n = leggiNumero(input.value);
    /* testo non cambiato: niente da salvare (per gli alimenti a pezzi il numero mostrato è arrotondato) */
    if (tieni && input.value !== scritto0 && qtaValida(n)) salva(P.daUnita(a, n)); else render();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chiudi(true); } else if (e.key === 'Escape') { e.preventDefault(); chiudi(false); } });
  input.addEventListener('blur', () => chiudi(true));
}

/* ---------- pannelli dal basso, con il percorso ---------- */
const sheet = $('#sheet');
let sheetAperto = false;
/* il percorso dei pannelli aperti uno dall'altro, come le schede collegate di Odoo:
   [{titolo, build, tipo, sporco, salva, annulla, elimina, etichettaElimina}].
   «‹ Indietro» torna al precedente; la freccia in giù, il trascinamento e il tocco fuori chiudono tutto */
let pila = [];
const pannello = () => pila[pila.length - 1] || null;
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__pila = () => pila.map((v) => v.titolo + (v.sporco && v.sporco() ? '*' : '')); /* solo per le prove in locale */
const riduciMovimento = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
/* dopo la chiusura ridisegno la sezione: una volta sola, che arrivi o no l'evento «close» del browser */
function dopoChiusura() {
  if (!sheetAperto) return;
  sheetAperto = false; pila = [];
  document.querySelectorAll('.chiedi').forEach((x) => x.remove());
  sheet.style.transform = ''; sheet.style.transition = '';
  salvaInSospeso();
  sheetTipo = null; sheetDraw = null;
  tieniAcceso(false); /* lo schermo torna a spegnersi da solo */
  arch.occupato(false);
  if (ricaricaDopo) { ricaricaDopo = false; carica(); }
  render();
}
/* chiude tutto il percorso senza salvare: per il codice che ha già salvato */
function closeSheet() {
  if (typeof sheet.close === 'function') { try { sheet.close(); } catch (e) { sheet.removeAttribute('open'); } } else sheet.removeAttribute('open');
  dopoChiusura();
}
/* la testa del pannello: a sinistra «‹ precedente»; a destra, come in Odoo, con modifiche non salvate la nuvola per salvare
   e la X per annullarle, senza modifiche la freccia per chiudere; il cestino se la scheda si può eliminare */
function aggiornaTesta() {
  const b = $('#sheetBack'); const prima = pila[pila.length - 2];
  if (prima) { riempi(b, icon('back'), h('span', { text: prima.titolo })); b.setAttribute('aria-label', 'Indietro: ' + prima.titolo); b.hidden = false; } else b.hidden = true;
  const v = pannello(); const az = $('#sheetAz');
  const sporco = !!(v && typeof v.sporco === 'function' && v.sporco());
  const tasto = (ico, label, k, fn, cls) => h('button', { type: 'button', class: 'sheet__tasto' + (cls ? ' ' + cls : ''), 'aria-label': label, title: label, 'data-k': k, onclick: fn }, icon(ico));
  riempi(az,
    v && v.elimina ? tasto('trash-2', v.etichettaElimina || 'Elimina', 'sheet-elimina', () => v.elimina(), 'sheet__tasto--rosso') : null,
    sporco ? tasto('cloud-upload', 'Salva le modifiche', 'sheet-salva', () => salvaPannello()) : null,
    sporco ? tasto('x', 'Annulla le modifiche', 'sheet-annulla', () => annullaPannello()) : null,
    sporco ? null : tasto('chevron-down', 'Chiudi', 'sheet-chiudi', () => chiudiPannelli()));
}
/* le schede chiamano questa funzione quando cambia qualcosa: la testa mostra nuvola e X */
function segnaModifica() { aggiornaTesta(); }
/* un errore nel salvataggio di una scheda: il motivo in rosso nella scheda, che scorre fin lì; il fuoco sul campo da correggere.
   Restituisce false, il risultato di un salvataggio non riuscito */
function erroreScheda(esito, t, campo) {
  segnala(esito, 'errore', t);
  try { (campo || esito).scrollIntoView({ block: 'center' }); if (campo) campo.focus(); } catch (e) { /* niente */ }
  return false;
}
async function salvaPannello() { const v = pannello(); if (v && v.salva) await v.salva(false); aggiornaTesta(); }
/* la X: la scheda torna com'era all'apertura; una scheda nuova si chiude senza creare niente */
function annullaPannello() {
  const v = pannello(); if (!v) return;
  if (v.annulla) { v.annulla(); return; }
  mostraPannello(v, true);
}
function mostraPannello(voce, tieniScroll) {
  const y = sheet.scrollTop;
  tieniAcceso(false); /* la scheda della ricetta lo riaccende quando si disegna */
  sheetTipo = voce.tipo; sheetDraw = null; voce.sporco = null; voce.salva = null; voce.annulla = null; voce.elimina = null; voce.etichettaElimina = null;
  arch.occupato(pila.some((v) => v.tipo === 'modifica'));
  $('#sheetTitle').textContent = voce.titolo;
  aggiornaTesta();
  /* un corpo nuovo a ogni pannello: niente ascoltatori rimasti dal pannello di prima */
  const vecchio = $('#sheetBody'); const body = vecchio.cloneNode(false); vecchio.replaceWith(body);
  try { voce.build(body); } catch (e) {
    voce.sporco = null; voce.salva = null; voce.annulla = null; voce.elimina = null;
    riempi(body, segnala(h('p', { class: 'hint' }), 'errore', 'Non riesco ad aprire questa scheda: ' + ((e && e.message) || 'errore sconosciuto') + '. Forse un dato è scritto male.'));
  }
  aggiornaTesta();
  sheet.scrollTop = tieniScroll ? y : 0;
  if (!tieniScroll) try { $('#sheetTitle').focus({ preventScroll: true }); } catch (e) { /* senza focus */ }
}
/* tipo «modifica»: finché il pannello è aperto non applico dati arrivati da GitHub, per non perdere quello che stai cambiando.
   Aperto da un altro pannello entra nel percorso; opts.sostituisci prende il posto di quello aperto */
function openSheet(title, build, tipo, opts) {
  opts = opts || {};
  salvaInSospeso();
  const voce = { titolo: title, build, tipo: tipo || 'modifica' };
  if (sheetAperto && pila.length) {
    const c = pannello(); c.titolo = $('#sheetTitle').textContent || c.titolo;
    if (opts.sostituisci) pila[pila.length - 1] = voce; else pila.push(voce);
  } else pila = [voce];
  sheetAperto = true;
  mostraPannello(voce);
  if (!sheet.open) { if (typeof sheet.showModal === 'function') { try { sheet.showModal(); } catch (e) { sheet.setAttribute('open', ''); } } else sheet.setAttribute('open', ''); }
}
/* ridisegna il pannello aperto con i dati di adesso, restando dove si era */
function ridisegnaPannello() { const v = pannello(); if (sheetAperto && v) { v.titolo = $('#sheetTitle').textContent || v.titolo; mostraPannello(v, true); } }
/* torna al pannello precedente senza salvare (dopo un salvataggio); dal primo chiude */
function tornaIndietro() {
  if (pila.length <= 1) { closeSheet(); return; }
  togliPannello();
}
const togliPannello = () => { pila.pop(); mostraPannello(pannello()); render(); };
/* una domanda sopra il pannello, per esempio prima di eliminare: scelte = [{v, testo, cls}] */
function chiedi(titolo, testo, scelte) {
  return new Promise((fine) => {
    const scegli = (v) => { box.remove(); fine(v); };
    const box = h('div', { class: 'chiedi', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'chiediT', 'aria-describedby': 'chiediD' },
      h('div', { class: 'chiedi__in' },
        h('p', { class: 'chiedi__t', id: 'chiediT', text: titolo }),
        testo ? h('p', { class: 'hint', id: 'chiediD', text: testo }) : null,
        h('div', { class: 'chiedi__az' }, scelte.map((x) => h('button', { type: 'button', class: x.cls || 'pill pill--plain pill--wide', 'data-k': 'chiedi-' + x.v, onclick: () => scegli(x.v) }, x.testo)))));
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); scegli(null); } });
    sheet.appendChild(box);
    try { box.querySelector('button').focus(); } catch (e) { /* senza focus */ }
  });
}
const confermaEliminazione = (cosa, nota) => chiedi('Eliminare ' + cosa + '?', nota || 'Non si può annullare.', [
  { v: 'si', testo: 'Elimina', cls: 'pill pill--danger pill--wide' }, { v: null, testo: 'Annulla', cls: 'textbtn' }]).then((v) => v === 'si');
/* uscendo da una scheda le modifiche si salvano da sole, come in Odoo. Se c'è un errore la scheda resta aperta e lo mostra */
async function lasciaPannello(voce) {
  if (!voce || typeof voce.sporco !== 'function' || !voce.sporco()) return true;
  let ok;
  try { ok = voce.salva ? !!(await voce.salva(true)) : true; } catch (e) { avvisoErrore('Salvataggio non riuscito: ' + ((e && e.message) || 'errore sconosciuto') + '.'); ok = false; }
  aggiornaTesta();
  return ok;
}
let chiusuraInCorso = false;
/* chiusura chiesta da te: freccia, trascinamento, tocco fuori, Esc */
async function chiudiPannelli() {
  if (chiusuraInCorso || !sheetAperto) return false;
  chiusuraInCorso = true;
  try { if (!(await lasciaPannello(pannello()))) return false; closeSheet(); return true; } finally { chiusuraInCorso = false; }
}
/* «‹ Indietro» e scorrimento dal bordo: torna al pannello precedente; dal primo chiude */
async function indietroPannello() {
  if (pila.length <= 1) return chiudiPannelli();
  if (!(await lasciaPannello(pannello()))) return false;
  togliPannello(); return true;
}
/* l'evento «close» arriva dopo: se nel frattempo si è aperto un altro pannello, non va chiuso il suo percorso */
sheet.addEventListener('close', () => { if (!sheet.open) dopoChiusura(); });
sheet.addEventListener('cancel', (e) => { e.preventDefault(); if (!sheet.querySelector('.chiedi')) chiudiPannelli(); });
$('#sheetBack').addEventListener('click', () => indietroPannello());
sheet.addEventListener('click', (ev) => { if (ev.target === sheet) chiudiPannelli(); });
/* animazione verso una posizione; con «Riduci movimento» il pannello salta */
function spostaPannello(el, prop, val, poi) {
  if (riduciMovimento()) { el.style.transition = ''; el.style.transform = val ? prop + '(' + val + 'px)' : ''; if (poi) poi(); return; }
  el.style.transition = 'transform .3s cubic-bezier(.2,.9,.3,1)';
  el.style.transform = prop + '(' + val + 'px)';
  setTimeout(() => { el.style.transition = ''; if (!val) el.style.transform = ''; if (poi) poi(); }, 310);
}
/* trascinando in giù dalla parte in alto (titolo e linguetta) il pannello segue il dito: oltre metà strada, o con uno scatto, si chiude */
(function () {
  const testa = sheet.querySelector('.sheet__head');
  let y0 = null, dy = 0, tracce = [];
  testa.addEventListener('pointerdown', (ev) => {
    if ((ev.pointerType === 'mouse' && ev.button !== 0) || ev.target.closest('button, a, input') || sheet.querySelector('.chiedi')) return;
    y0 = ev.clientY; dy = 0; tracce = [[ev.timeStamp, ev.clientY]];
    try { testa.setPointerCapture(ev.pointerId); } catch (e) { /* niente */ }
    sheet.style.transition = 'none';
  });
  testa.addEventListener('pointermove', (ev) => {
    if (y0 === null) return;
    dy = Math.max(0, ev.clientY - y0);
    sheet.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
    tracce.push([ev.timeStamp, ev.clientY]); if (tracce.length > 6) tracce.shift();
  });
  const fine = (ev) => {
    if (y0 === null) return; y0 = null;
    const [t, y] = tracce[0]; const vel = (ev.clientY - y) / Math.max(1, ev.timeStamp - t);
    const alto = sheet.offsetHeight;
    if (!(dy > alto / 2 || (vel > 0.5 && dy > 30))) { spostaPannello(sheet, 'translateY', 0); return; }
    /* le modifiche si salvano prima: se non si può (errore), il pannello torna su e mostra l'errore */
    const v0 = pannello();
    lasciaPannello(v0).then((ok) => { if (ok) spostaPannello(sheet, 'translateY', alto + 40, () => { if (pannello() === v0) closeSheet(); else sheet.style.transform = ''; }); else spostaPannello(sheet, 'translateY', 0); },
      () => spostaPannello(sheet, 'translateY', 0));
  };
  testa.addEventListener('pointerup', fine);
  testa.addEventListener('pointercancel', (ev) => { if (y0 !== null) { y0 = null; spostaPannello(sheet, 'translateY', 0); } });
})();

/* tipo di giornata e serata impegnata */
function openTipo() {
  const k = state.date; const day = getDay(k);
  openSheet('Tipo di giornata', (body) => {
    const draw = () => {
      const iv = intervalliOf(day);
      riempi(body, 
        h('p', { class: 'hint', text: 'Gli obiettivi cambiano con il tipo di giornata.' }),
        h('div', { class: 'acts-grid', role: 'radiogroup', 'aria-label': 'Tipo di giornata' }, TIPI.map((t) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(tipoDi(day).id === t.id),
          onclick: () => { day.tipo = t.id; salvaGiorno(k, 'tipo ' + ddmm(k)); draw(); } }, icon(t.ico), t.name))),
        h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(!!day.serata_impegnata), onclick: () => { day.serata_impegnata = !day.serata_impegnata; salvaGiorno(k, 'serata ' + ddmm(k)); draw(); } },
          h('span', null, h('b', { text: 'Serata impegnata' }), h('small', { text: 'Per ricordarti che la sera hai poco tempo per cucinare.' })), h('span', { class: 'switch__t', 'aria-hidden': 'true' })),
        h('div', { class: 'impact', role: 'status' },
          h('b', { text: 'Obiettivo: ' + ivTxt(MK.kcal, iv.kcal) }),
          h('div', { class: 'effs' }, MACROS.slice(1).map((m) => h('span', { class: 'eff' }, macroTag(m), ' ' + ivTxt(m, iv[m.key]))))),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: openObiettivi }, 'Cambia gli obiettivi')));
    };
    draw();
  });
}

/* ---------- spaccati: tutti i valori insieme; toccandone uno si vede come si divide fra i pasti (o fra gli alimenti) ----------
   Ogni valore ha una barra semplice, a tinta unita nel suo colore: la fascia segna l'intervallo dell'obiettivo, con i segni
   del minimo e del massimo, e il punto dice dove sei. Nello spaccato del pasto non c'è obiettivo: la barra è la parte del
   pasto sul totale della giornata */
const pctTesto = (x) => Math.round(x * 100) + '%';
function barraMacro(m, v, iv, totale) {
  const scala = (iv ? Math.max(v, iv.max * 1.25) : Math.max(v, totale)) || 1;
  const pc = (x) => (Math.max(0, Math.min(1, (+x || 0) / scala)) * 100).toFixed(2) + '%';
  return h('span', { class: 'spb', style: '--mc:' + m.col, 'aria-hidden': 'true' },
    iv ? h('span', { class: 'spb__zona', style: 'left:' + pc(iv.min) + ';right:calc(100% - ' + pc(iv.max) + ')' }) : null,
    h('span', { class: 'spb__binario' }, h('span', { class: 'spb__val', style: 'width:' + pc(v) })),
    h('span', { class: 'spb__punto', style: 'left:' + pc(v) }));
}
/* la frase sotto il valore: quanto manca al minimo, nell'intervallo, quanto sei oltre il massimo */
const fraseMacro = (m, x) => (x.verso === 'sotto' ? 'mancano ' + fmtM(m, x.diff) + m.unit + ' al minimo' : x.verso === 'sopra' ? fmtM(m, x.diff) + m.unit + ' oltre il massimo' : 'nell’intervallo');
const STATO_BREVE = { dentro: 'In obiettivo', vicino: 'Vicino', lontano: 'Lontano' };
/* o = { val (valutaDi della giornata) | totaleGiorno (spaccato del pasto), tot, scelto, onPick } */
function righeMacro(o) {
  return h('div', { class: 'card sp', role: 'radiogroup', 'aria-label': 'Valore da vedere' }, MACROS.map((m, i) => {
    const v = o.tot[m.key]; const scelto = o.scelto === m.key;
    let riga2; let riga3; let barra; let etichetta;
    if (o.val) {
      const x = o.val[i];
      riga2 = [h('span', { class: 'sp__iv', text: 'Obiettivo ' + ivTxt(m, x) }), statoTag(x.stato, STATO_BREVE[x.stato])];
      riga3 = fraseMacro(m, x);
      barra = barraMacro(m, v, x);
      etichetta = m.name + ': ' + fmtM(m, v) + m.unit + ', obiettivo da ' + fmt0(x.min) + ' a ' + fmt0(x.max) + m.unit + ', ' + riga3 + '. ' + STATO[x.stato].testo;
    } else {
      const T = o.totaleGiorno[m.key]; const quota = T > 0 ? v / T : 0;
      riga2 = [h('span', { class: 'sp__iv', text: 'Sul totale della giornata: ' + fmtM(m, T) + m.unit }), h('b', { class: 'sp__pct', text: pctTesto(quota) })];
      riga3 = null;
      barra = barraMacro(m, v, null, T);
      etichetta = m.name + ': ' + fmtM(m, v) + m.unit + ', ' + pctTesto(quota) + ' della giornata (' + fmtM(m, T) + m.unit + ')';
    }
    return h('button', { type: 'button', class: 'sp__r', role: 'radio', 'aria-checked': String(scelto), 'data-k': 'sp-' + m.key, style: '--mc:' + m.col, 'aria-label': etichetta, onclick: () => o.onPick(m.key) },
      h('span', { class: 'sp__testa' }, macroTag(m), h('span', { class: 'sp__v' }, h('b', { text: fmtM(m, v) }), h('small', { text: m.unit.trim() }))),
      h('span', { class: 'sp__riga' }, riga2),
      riga3 ? h('span', { class: 'sp__frase', text: riga3 }) : null,
      barra);
  }));
}
/* l'elenco per il valore scelto: parti = [{key, vis, name, sotto, v}]; ogni riga con valore, percentuale e una barretta */
function partiMacro(m, parti, totale, onRow, dk) {
  return h('div', { class: 'card' }, parti.map((p) => {
    const v = p.v[m.key]; const quota = totale > 0 ? v / totale : 0;
    return h('button', { type: 'button', class: 'spp', 'data-k': dk + p.key, style: '--mc:' + m.col, onclick: () => onRow(p.key),
      'aria-label': p.name + ': ' + fmtM(m, v) + m.unit + ', ' + pctTesto(quota) + '. Apri' },
      p.vis, h('span', { class: 'spp__n' }, h('b', { text: p.name }), p.sotto ? h('small', { text: p.sotto }) : null),
      h('span', { class: 'spp__v' }, h('b', { text: fmtM(m, v) + m.unit }), h('small', { text: pctTesto(quota) })),
      h('span', { class: 'spp__bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + (Math.max(0, Math.min(1, quota)) * 100).toFixed(2) + '%' })));
  }));
}
function openDayBreakdown(mk) {
  if (mk) state.bdMacro = mk;
  const day = getDay(state.date);
  openSheet('Spaccato della giornata', (body) => {
    const draw = () => {
      const tot = totals(day); const iv = intervalliOf(day); const m = MK[state.bdMacro] || MK.kcal;
      const parti = pastiDi(day).map(({ id, m: pasto }) => ({ key: id, vis: h('span', { class: 'th th--ico', 'aria-hidden': 'true' }, icon(icoPasto(id, pasto))), name: pasto.nome + (pasto.libero ? ' (libero)' : ''), v: totPasto(pasto) }));
      riempi(body,
        h('p', { class: 'hint', text: 'Tocca un valore per vedere come si divide fra i pasti. La fascia sulla barra è l’intervallo dell’obiettivo, dal minimo al massimo; il punto è dove sei. Tocca un pasto per aprirlo.' }),
        righeMacro({ val: valutaDi(tot, iv), tot, scelto: m.key, onPick: (x) => { state.bdMacro = x; draw(); } }),
        h('p', { class: 'sub' }, macroTag(m), ', pasto per pasto'),
        partiMacro(m, parti, tot[m.key], (id) => openMealBreakdown(id), 'bd-'));
    };
    draw();
  });
}
/* campo numerico che accetta la virgola, come la tastiera italiana */
function numeroField(valore, label, onChange) {
  const i = h('input', { class: 'field field--num', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: finito(valore) ? numeroTesto(valore) : '', 'aria-label': label });
  i.addEventListener('change', () => {
    const n = leggiNumero(i.value);
    if (n !== null && !isFinite(n)) { i.setAttribute('aria-invalid', 'true'); return; }
    i.removeAttribute('aria-invalid'); onChange(n);
  });
  return i;
}
/* il pasto: tutti i valori del pasto con la loro parte sulla giornata; toccandone uno, come si divide fra gli alimenti */
function openMealBreakdown(mealId) {
  const k = state.date; const day = getDay(k);
  openSheet('', (body) => {
    const draw = () => {
      const m = day.pasti[mealId]; if (!isObj(m)) { closeSheet(); return; }
      $('#sheetTitle').textContent = m.nome;
      const tot = totPasto(m);
      const eaten = h('button', { type: 'button', class: 'pill pill--wide ' + (m.mangiato ? 'pill--soft' : 'pill--plain'), 'data-k': 'pasto-mangiato', 'aria-pressed': String(!!m.mangiato), onclick: () => { cambiaMangiato(k, m); draw(); } }, m.mangiato ? [icon('check'), 'Già mangiato'] : 'Già mangiato');
      const kids = [];
      if (m.libero) {
        const desc = h('input', { class: 'field', type: 'text', value: m.descrizione || '', autocomplete: 'off', 'aria-label': 'Descrizione del pasto libero' });
        desc.addEventListener('change', () => { m.descrizione = desc.value.trim(); salvaGiorno(k); });
        kids.push(h('p', { class: 'hint', text: 'Pasto libero: conta la stima dei macro, che puoi correggere qui.' }),
          h('p', { class: 'sub', text: 'Descrizione' }), desc,
          h('p', { class: 'sub', text: 'Stima' }),
          h('div', { class: 'card stima' }, MACROS.map((x) => h('label', { class: 'stima__r' }, macroTag(x), numeroField(m.stima ? m.stima[x.key] : 0, 'Stima: ' + x.name, (v) => { if (!isObj(m.stima)) m.stima = P.zero(); m.stima[x.key] = Math.max(0, v || 0); salvaGiorno(k); }), h('span', { text: x.key === 'kcal' ? 'kcal' : 'g' })))),
          h('div', { class: 'acts' }, eaten,
            h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: () => { m.libero = false; salvaGiorno(k, 'pasto ' + ddmm(k)); draw(); } }, voci(m).length ? 'Torna agli alimenti del pasto' : 'Non è più un pasto libero')));
      } else {
        const items = voci(m); const mk = MK[state.bdMacro] || MK.kcal;
        kids.push(righeMacro({ totaleGiorno: totals(day), tot, scelto: mk.key, onPick: (x) => { state.bdMacro = x; draw(); } }));
        if (items.length) {
          const parti = items.map(({ id, e }) => ({ key: id, vis: thumb(e.cibo), name: nomeDi(e.cibo), sotto: P.quantitaDi(cibo(e.cibo), e.g), v: scaleVoce(e) }));
          kids.push(h('p', { class: 'sub' }, macroTag(mk), ', alimento per alimento'), partiMacro(mk, parti, tot[mk.key], (id) => openEdit(mealId, id), 'pr-'));
        } else kids.push(h('p', { class: 'hint', text: 'Questo pasto è ancora vuoto.' }));
        kids.push(h('div', { class: 'acts' },
          h('button', { type: 'button', class: 'pill pill--wide', 'data-k': 'pasto-aggiungi', onclick: () => openAdd(mealId) }, icon('plus'), 'Aggiungi alimento'),
          h('button', { type: 'button', class: 'pill pill--plain pill--wide', 'data-k': 'pasto-ricetta', onclick: () => openNuovaRicetta(mealId) }, icon('chef-hat'), 'Nuova ricetta'),
          eaten,
          h('button', { type: 'button', class: 'pill pill--plain pill--wide', 'data-k': 'pasto-libero', onclick: () => {
            /* gli alimenti restano da parte: tornando indietro si ritrovano */
            if (!isObj(m.stima)) { const t = totPasto(m); m.stima = {}; for (const x of MACROS) m.stima[x.key] = Math.round(t[x.key]); }
            m.libero = true;
            if (typeof m.descrizione !== 'string') m.descrizione = '';
            salvaGiorno(k, 'pasto libero ' + ddmm(k)); draw();
          } }, 'Pasto libero')));
      }
      riempi(body, ...kids);
    };
    draw();
  });
}
/* alternative: le mostro con i loro macro e con un tocco le scambio */
/* gli alimenti di un pasto o di un'alternativa: prima ogni ricetta con il suo nome e i suoi alimenti, poi gli altri */
function vociNode(m) {
  const riga = ({ e }) => h('div', { class: 'alt__v' }, thumb(e.cibo), h('span', { text: nomeDi(e.cibo) }), h('b', { text: fmt0(e.g) + ' g' }));
  return h('div', { class: 'alt__voci' },
    P.ricetteDi(m).flatMap(({ id, r }) => [h('p', { class: 'alt__ric' }, icon('chef-hat'), r.nome), ...P.vociRicetta(m, id).map(riga)]),
    P.vociSciolte(m).map(riga));
}

/* ---------- ricette dentro i pasti ----------
   Come le sezioni nelle righe di un ordine di Odoo: un titolo che raggruppa alcuni alimenti del pasto. Non c'è un archivio
   di ricette: ognuna esiste solo nel suo pasto. Gli alimenti restano nel pasto («ricetta» dice in quale stanno) e contano
   come tutti gli altri */
const ricettaDi = (k, mid, rid) => { const m = getDay(k).pasti[mid]; return isObj(m) && isObj(m.ricette) && isObj(m.ricette[rid]) ? { m, r: m.ricette[rid] } : null; };
/* lo schermo resta acceso mentre la scheda della ricetta è aperta, se il browser lo permette (Wake Lock); se no, pazienza */
let luceAccesa = null; let luceVoluta = false;
async function tieniAcceso(si) {
  luceVoluta = si;
  try {
    if (si && !luceAccesa && navigator.wakeLock && document.visibilityState === 'visible') {
      const l = await navigator.wakeLock.request('screen');
      if (!luceVoluta) { l.release().catch(() => {}); return; }
      luceAccesa = l; l.addEventListener('release', () => { if (luceAccesa === l) luceAccesa = null; });
    } else if (!si && luceAccesa) { const l = luceAccesa; luceAccesa = null; await l.release(); }
  } catch (e) { luceAccesa = null; /* non permesso (risparmio energetico, browser vecchio): lo schermo si spegne come sempre */ }
}
/* eliminare una ricetta: si chiede se togliere anche i suoi alimenti o lasciarli nel pasto; subito dopo si può annullare */
async function eliminaRicettaChiedendo(k, mid, rid) {
  const x = ricettaDi(k, mid, rid); if (!x) return false;
  const n = P.vociRicetta(x.m, rid).length;
  const v = n ? await chiedi('Eliminare la ricetta «' + x.r.nome + '»?', (n === 1 ? 'Ha 1 alimento.' : 'Ha ' + n + ' alimenti.') + ' Puoi toglierli dal pasto insieme alla ricetta, oppure lasciarli nel pasto come alimenti normali.', [
    { v: 'tutto', testo: 'Elimina anche gli alimenti', cls: 'pill pill--danger pill--wide' },
    { v: 'lascia', testo: 'Lascia gli alimenti nel pasto', cls: 'pill pill--plain pill--wide' },
    { v: null, testo: 'Annulla', cls: 'textbtn' }])
    : ((await confermaEliminazione('la ricetta «' + x.r.nome + '»', 'Non ha alimenti. Subito dopo puoi ancora annullare.')) ? 'tutto' : null);
  if (!v) return false;
  const tolta = P.eliminaRicetta(x.m, rid, v === 'tutto');
  salvaGiorno(k, 'ricetta tolta ' + ddmm(k));
  avviso('Ricetta «' + tolta.ricetta.nome + '» eliminata' + (n && v === 'lascia' ? ': gli alimenti restano nel pasto.' : '.'), { etichetta: 'Annulla', fn: () => {
    const mm = getDay(k).pasti[mid]; if (!isObj(mm)) return; P.rimettiRicetta(mm, tolta); salvaGiorno(k, 'ricetta rimessa ' + ddmm(k)); render(); if (sheetDraw) sheetDraw();
  } });
  return true;
}
/* la scheda della ricetta, da sfogliare mentre cucini: titolo, tempo e dosi, ingredienti con le quantità del pasto,
   passaggi grandi da spuntare (la spunta non si salva), note */
function openRicetta(mid, rid) {
  const k = state.date; const x0 = ricettaDi(k, mid, rid); if (!x0) return;
  const fatti = new Set();
  openSheet(x0.r.nome, (body) => {
    const voce = pannello();
    const draw = () => {
      const x = ricettaDi(k, mid, rid);
      if (!x) { riempi(body, h('p', { class: 'hint', text: 'Questa ricetta non c’è più.' })); tieniAcceso(false); return; }
      const { m, r } = x; $('#sheetTitle').textContent = r.nome; voce.titolo = r.nome;
      tieniAcceso(true);
      const dentro = P.vociRicetta(m, rid); const t = P.totaleRicetta(m, rid, ANAG);
      const info = [r.tempo_min ? h('span', null, icon('clock'), r.tempo_min + ' min') : null, r.dosi ? h('span', null, icon('users'), /^\d+([.,]\d+)?$/.test(r.dosi) ? (+r.dosi.replace(',', '.') === 1 ? '1 dose' : r.dosi + ' dosi') : r.dosi) : null].filter(Boolean);
      const passaggi = Array.isArray(r.passaggi) ? r.passaggi : [];
      riempi(body,
        info.length ? h('p', { class: 'ricetta__info' }, info) : null,
        macroRiga(t),
        h('p', { class: 'sub', text: 'Ingredienti, ' + toMeal(mid, m) }),
        dentro.length ? h('div', { class: 'card' }, dentro.map(({ id, e }) => h('button', { type: 'button', class: 'ing', 'data-k': 'ing-' + id, onclick: () => openEdit(mid, id) },
          thumb(e.cibo), h('span', { class: 'ing__n', text: nomeDi(e.cibo) }), h('b', { class: 'ing__q', text: P.quantitaDi(cibo(e.cibo), e.g) }))))
          : h('p', { class: 'hint', text: 'Ancora nessun alimento in questa ricetta.' }),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--plain pill--wide', 'data-k': 'ric-aggiungi', onclick: () => openAdd(mid, false, rid) }, icon('plus'), 'Aggiungi un alimento')),
        h('p', { class: 'sub', text: 'Passaggi' }),
        passaggi.length ? h('ol', { class: 'passi' }, passaggi.map((testo, i) => h('li', null, h('button', { type: 'button', class: 'passo' + (fatti.has(i) ? ' passo--fatto' : ''), role: 'checkbox', 'aria-checked': String(fatti.has(i)), 'data-k': 'passo-' + i,
          onclick: () => { if (fatti.has(i)) fatti.delete(i); else fatti.add(i); draw(); } }, h('span', { class: 'passo__n', 'aria-hidden': 'true' }, fatti.has(i) ? icon('check') : String(i + 1)), h('span', { class: 'passo__t', text: testo })))))
          : h('p', { class: 'hint', text: 'Nessun passaggio scritto. Li aggiungi con «Modifica la ricetta».' }),
        r.note ? [h('p', { class: 'sub', text: 'Note' }), h('p', { class: 'ricetta__note', text: r.note })] : null,
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', 'data-k': 'ric-modifica', onclick: () => openModificaRicetta(mid, rid) }, 'Modifica la ricetta')));
    };
    voce.elimina = async () => { if (await eliminaRicettaChiedendo(k, mid, rid)) tornaIndietro(); };
    voce.etichettaElimina = 'Elimina la ricetta';
    sheetDraw = draw;
    draw();
  }, 'vista');
}
/* modificare una ricetta: nome, tempo, dosi, passaggi (da scrivere e riordinare con la maniglia) e note.
   Salvataggio come nel resto dell'app: nuvola per salvare, X per annullare, uscendo si salva da solo */
function openModificaRicetta(mid, rid, nuova) {
  const k = state.date; const x0 = ricettaDi(k, mid, rid); if (!x0) return;
  openSheet(nuova ? 'Nuova ricetta' : 'Modifica la ricetta', (body) => {
    const voce = pannello();
    const prima = { nome: x0.r.nome, tempo_min: x0.r.tempo_min || null, dosi: x0.r.dosi || '', note: x0.r.note || '', passaggi: Array.isArray(x0.r.passaggi) ? x0.r.passaggi.slice() : [] };
    const b = clona(prima); if (!b.passaggi.length) b.passaggi.push('');
    const pulita = () => ({ nome: b.nome.trim(), tempo_min: b.tempo_min || null, dosi: String(b.dosi || '').trim(), note: b.note.trim(), passaggi: b.passaggi.map((x) => x.trim()).filter(Boolean) });
    let era = false;
    const sporco = () => nuova || JSON.stringify(pulita()) !== JSON.stringify(prima);
    const cambia = () => { const s = sporco(); if (s !== era) { era = s; segnaModifica(); } };
    const esito = h('p', { class: 'hint', role: 'status' });
    const nome = h('input', { class: 'field', type: 'text', value: b.nome, autocomplete: 'off', autocapitalize: 'sentences', 'aria-label': 'Nome della ricetta', 'data-k': 'ric-nome', placeholder: 'Per esempio: Burrito di tacchino' });
    nome.addEventListener('input', () => { b.nome = nome.value; cambia(); });
    const tempo = numeroField(b.tempo_min, 'Tempo in minuti', (v) => { b.tempo_min = v && v > 0 ? Math.round(v) : null; cambia(); });
    const dosi = h('input', { class: 'field', type: 'text', value: b.dosi, autocomplete: 'off', 'aria-label': 'Dosi', 'data-k': 'ric-dosi', placeholder: 'Per esempio: 2' });
    dosi.addEventListener('input', () => { b.dosi = dosi.value; cambia(); });
    const note = h('textarea', { class: 'field area area--note', rows: '3', 'aria-label': 'Note', 'data-k': 'ric-note' }); note.value = b.note;
    note.addEventListener('input', () => { b.note = note.value; cambia(); });
    const lista = h('ol', { class: 'passi-mod' });
    const altezza = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
    const drawPassi = (fuoco) => {
      riempi(lista, b.passaggi.map((testo, i) => {
        const t = h('textarea', { class: 'field passo__in', rows: '1', 'aria-label': 'Passaggio ' + (i + 1), 'data-k': 'passo-in-' + i, placeholder: 'Che cosa fare' }); t.value = testo;
        t.addEventListener('input', () => { b.passaggi[i] = t.value; altezza(t); cambia(); });
        dopoRender.push(() => altezza(t)); requestAnimationFrame(() => altezza(t));
        return h('li', { class: 'passo-mod', 'data-i': String(i) },
          h('button', { type: 'button', class: 'grip', 'data-k': 'grip-passo-' + i, 'aria-label': 'Sposta il passaggio ' + (i + 1) + '. Trascina, oppure usa le frecce su e giù' }, icon('menu')),
          h('span', { class: 'passo__n', 'aria-hidden': 'true', text: String(i + 1) }), t,
          h('button', { type: 'button', class: 'passo__via', 'data-k': 'passo-via-' + i, 'aria-label': 'Togli il passaggio ' + (i + 1), onclick: () => { b.passaggi.splice(i, 1); if (!b.passaggi.length) b.passaggi.push(''); drawPassi(); cambia(); } }, icon('x')));
      }));
      if (fuoco !== undefined) { const t = lista.querySelector('[data-k="passo-in-' + fuoco + '"]'); if (t) t.focus(); }
    };
    /* il nuovo ordine dei passaggi è quello delle righe sullo schermo */
    const ordine = () => { b.passaggi = [...lista.querySelectorAll('.passo-mod')].map((li) => b.passaggi[+li.dataset.i]); drawPassi(); cambia(); };
    lista.addEventListener('pointerdown', (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      const g = ev.target.closest('.grip'); if (!g) return;
      ev.stopPropagation(); ev.preventDefault();
      trascinaElemento(g, ev, g.closest('.passo-mod'), lista, {
        dove: (y) => ({ padre: lista, prima: [...lista.querySelectorAll('.passo-mod:not(.in-volo)')].find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null }),
        animabili: (el) => [...lista.querySelectorAll('.passo-mod')].filter((x) => x !== el),
        fine: ordine,
      });
    }, true);
    lista.addEventListener('keydown', (ev) => {
      const g = ev.target.closest('.grip'); if (!g || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
      ev.preventDefault();
      const i = +g.closest('.passo-mod').dataset.i; const j = i + (ev.key === 'ArrowUp' ? -1 : 1);
      if (j < 0 || j >= b.passaggi.length) return;
      [b.passaggi[i], b.passaggi[j]] = [b.passaggi[j], b.passaggi[i]]; drawPassi(); cambia();
      const n = lista.querySelector('[data-k="grip-passo-' + j + '"]'); if (n) n.focus();
    });
    voce.sporco = sporco;
    voce.salva = async (daUscita) => {
      const v = pulita();
      if (!v.nome) return erroreScheda(esito, 'Scrivi il nome della ricetta.', nome);
      const x = ricettaDi(k, mid, rid); if (!x) return erroreScheda(esito, 'Questa ricetta non c’è più.');
      const r = x.r; r.nome = v.nome;
      for (const [c, val] of [['tempo_min', v.tempo_min], ['dosi', v.dosi], ['note', v.note]]) { if (val) r[c] = val; else delete r[c]; }
      if (v.passaggi.length) r.passaggi = v.passaggi; else delete r.passaggi;
      salvaGiorno(k, 'ricetta ' + v.nome + ' ' + ddmm(k));
      Object.assign(prima, v); nuova = false; era = false; segnala(esito, 'ok', '');
      if (!daUscita) { avviso('Ricetta «' + v.nome + '» salvata.'); tornaIndietro(); }
      return true;
    };
    /* una ricetta appena creata e annullata con la X non resta */
    if (nuova) voce.annulla = () => { const x = ricettaDi(k, mid, rid); if (x) { P.eliminaRicetta(x.m, rid, false); salvaGiorno(k); } nuova = false; era = false; voce.sporco = () => false; tornaIndietro(); };
    voce.elimina = async () => { if (await eliminaRicettaChiedendo(k, mid, rid)) { nuova = false; voce.sporco = () => false; chiudiPannelli(); } };
    voce.etichettaElimina = 'Elimina la ricetta';
    drawPassi();
    aggiungi(body,
      h('p', { class: 'sub', text: 'Nome' }), nome,
      h('div', { class: 'card stima' }, h('label', { class: 'stima__r' }, h('span', { text: 'Tempo' }), tempo, h('span', { text: 'min' }))),
      h('p', { class: 'sub', text: 'Dosi' }), dosi,
      h('p', { class: 'sub', text: 'Passaggi' }), lista,
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--plain', 'data-k': 'passo-nuovo', onclick: () => { b.passaggi.push(''); drawPassi(b.passaggi.length - 1); cambia(); } }, icon('plus'), 'Aggiungi un passaggio')),
      h('p', { class: 'hint', text: 'Trascina un passaggio con la maniglia per cambiarne il posto.' }),
      h('p', { class: 'sub', text: 'Note' }), note, esito);
    if (nuova) setTimeout(() => { try { nome.focus(); } catch (e) { /* niente */ } }, 50);
  }, 'modifica');
}
/* «Nuova ricetta» nel pasto: chiede il nome, poi si aggiungono gli alimenti dentro */
function openNuovaRicetta(mid) {
  const k = state.date; const m = getDay(k).pasti[mid]; if (!isObj(m)) return;
  openSheet('Nuova ricetta', (body) => {
    const nome = h('input', { class: 'field', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next', 'aria-label': 'Nome della ricetta', 'data-k': 'ric-nuova-nome', placeholder: 'Per esempio: Burrito di tacchino' });
    const esito = h('p', { class: 'hint', role: 'status' });
    const crea = () => {
      const n = nome.value.trim(); if (!n) { erroreScheda(esito, 'Scrivi il nome della ricetta.', nome); return; }
      const mm = getDay(k).pasti[mid]; if (!isObj(mm)) return;
      const rid = nuovoId('r'); if (!isObj(mm.ricette)) mm.ricette = {};
      mm.ricette[rid] = { nome: n, aperta: true };
      salvaGiorno(k, 'ricetta nuova ' + n + ' ' + ddmm(k));
      avviso('Ricetta «' + n + '» creata: ora aggiungi i suoi alimenti.');
      openAdd(mid, true, rid);
    };
    nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); crea(); } });
    aggiungi(body, h('p', { class: 'hint', text: 'Una ricetta raggruppa alcuni alimenti di questo pasto sotto un titolo, con i passaggi per prepararla. Esiste solo in questo pasto.' }),
      h('p', { class: 'sub', text: 'Nome' }), nome, esito,
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', 'data-k': 'ric-crea', onclick: crea }, 'Crea e aggiungi gli alimenti')));
    setTimeout(() => { try { nome.focus(); } catch (e) { /* niente */ } }, 50);
  });
}
function macroRiga(t, rif) {
  return h('div', { class: 'effs' }, MACROS.map((x) => h('span', { class: 'eff' }, macroTag(x, x.key === 'kcal' ? 'kcal' : lc(x.name)), ' ' + fmtM(x, t[x.key]) + (x.key === 'kcal' ? '' : ' g') + (rif ? ' (' + signed(t[x.key] - rif[x.key]) + ')' : ''))));
}
function openAlternatives(mealId) {
  const k = state.date; const day = getDay(k);
  openSheet('Cambia il pasto', (body) => {
    const draw = () => {
      const m = day.pasti[mealId]; if (!isObj(m)) return;
      const ora = P.totaleVoci(m.alimenti, ANAG);
      const kids = [h('p', { class: 'hint', text: m.nome + ': scegli cosa mangiare. Il pasto attuale diventa un’alternativa, così puoi sempre tornare indietro.' }),
        h('div', { class: 'card alt alt--ora' }, h('p', { class: 'alt__t', text: 'Adesso' }), vociNode(m), macroRiga(ora))];
      alternativeDi(m).forEach(([aid, a], i) => {
        const t = P.totaleVoci(a.alimenti, ANAG);
        kids.push(h('div', { class: 'card alt' }, h('p', { class: 'alt__t', text: 'Alternativa ' + (i + 1) }), vociNode(a), macroRiga(t, ora),
          h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', onclick: () => {
            P.scambiaAlternativa(m, a); /* con le loro ricette */
            salvaGiorno(k, 'alternativa ' + ddmm(k)); avviso('Fatto: ' + lc(m.nome) + ' cambiato.'); draw();
          } }, 'Scegli questa'))));
      });
      riempi(body, ...kids);
    };
    draw();
  });
}

/* un pasto in più, solo per questa giornata */
function openAddMeal() {
  const k = state.date; const day = getDay(k);
  openSheet('Aggiungi un pasto', (body) => {
    let pick = EXTRA_MEALS[0];
    const name = h('input', { class: 'field', type: 'text', value: pick.name, autocomplete: 'off', 'aria-label': 'Nome del pasto' });
    const grid = h('div', { class: 'quick quick--3' });
    const drawGrid = () => riempi(grid, ...EXTRA_MEALS.map((x) => h('button', { type: 'button', class: x === pick ? 'on' : '', onclick: () => { pick = x; name.value = x.name; drawGrid(); } }, icon(x.ico), x.name)));
    name.addEventListener('input', () => { pick = EXTRA_MEALS.find((x) => norm(x.name) === norm(name.value.trim())) || null; drawGrid(); });
    drawGrid();
    aggiungi(body, h('p', { class: 'hint', text: 'Per un pasto fuori programma. Vale solo per questa giornata. Un pasto con un nome tuo va in fondo alla giornata.' }), grid,
      h('p', { class: 'sub', text: 'Nome' }), name,
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', onclick: () => {
        const nm = name.value.trim() || 'Altro pasto'; const id = nuovoId('x');
        if (!isObj(day.pasti)) day.pasti = {};
        /* l'orario non si vede più: serve solo a mettere i pasti in ordine */
        day.pasti[id] = { nome: nm, ico: pick ? pick.ico : 'utensils', ora: pick ? pick.time : '23:59', mangiato: false, extra: true, alimenti: {} };
        salvaGiorno(k, 'pasto ' + nm + ' ' + ddmm(k));
        openAdd(id, true);
      } }, 'Aggiungi e scegli gli alimenti')));
  });
}

/* aggiunta di alimenti: si cerca e si tocca «+». Con ricetta (il suo id) gli alimenti entrano in quella ricetta del pasto */
function openAdd(mealId, sostituisci, ricetta) {
  const k = state.date; const day = getDay(k); const m = day.pasti[mealId]; if (!isObj(m)) return;
  const ric = ricetta && isObj(m.ricette) && isObj(m.ricette[ricetta]) ? m.ricette[ricetta] : null;
  const dove = ric ? 'nella ricetta «' + ric.nome + '»' : toMeal(mealId, m);
  const nuovaVoce = (cibo, g) => (ric ? { cibo, g, ricetta } : { cibo, g });
  /* creato il nuovo alimento, entra nel pasto e si torna alla ricerca */
  const creaENelPasto = (nome) => openAlimento(null, { nome, poi: (id, naviga) => {
    const mm = getDay(k).pasti[mealId]; if (!isObj(mm)) { if (naviga) tornaIndietro(); return; }
    if (!isObj(mm.alimenti)) mm.alimenti = {};
    mm.alimenti[nuovoId()] = nuovaVoce(id, +ANAG[id].porzione_g || 100); salvaGiorno(k);
    avviso('«' + ANAG[id].nome + '» creato e aggiunto ' + dove + '.'); if (naviga) tornaIndietro();
  } });
  openSheet(ric ? 'Aggiungi a «' + ric.nome + '»' : 'Aggiungi ' + toMeal(mealId, m), (body) => {
    if (!Object.keys(ANAG).length) {
      aggiungi(body, h('p', { class: 'lead', text: 'L’anagrafica è ancora vuota. Crea qui il primo alimento: lo aggiungo subito al pasto. Oppure importa il piano della settimana.' }),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', onclick: () => creaENelPasto('') }, '+ Nuovo alimento'),
          h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: () => { closeSheet(); go('importa'); } }, 'Importa il piano')));
      return;
    }
    const input = h('input', { class: 'field', type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Cerca: nome, marca o reparto', 'aria-label': 'Cerca un alimento', 'data-k': 'add-cerca' });
    const listBox = h('div');
    const add = (food, g) => { const mm = getDay(k).pasti[mealId]; if (!isObj(mm)) return; if (!isObj(mm.alimenti)) mm.alimenti = {}; mm.alimenti[nuovoId()] = nuovaVoce(food, g); salvaGiorno(k); };
    const draw = () => {
      const q = input.value.trim();
      const ids = P.cerca(q, ANAG);
      riempi(listBox, h('div', { class: 'card' }, ids.length ? ids.map((id) => {
        const f = ANAG[id]; const porz = +f.porzione_g || 100; const qt = P.quantitaDi(f, porz);
        const piu = h('button', { type: 'button', class: 'piu', 'data-k': 'add-' + id, 'aria-label': 'Aggiungi «' + f.nome + '», ' + qt }, icon('plus'));
        piu.addEventListener('click', () => {
          add(id, porz); riempi(piu, icon('check')); piu.classList.add('piu--fatto'); piu.setAttribute('aria-label', '«' + f.nome + '» aggiunto');
          avviso('«' + f.nome + '» aggiunto ' + dove + ': ' + qt + '.');
          setTimeout(() => { riempi(piu, icon('plus')); piu.classList.remove('piu--fatto'); piu.setAttribute('aria-label', 'Aggiungi «' + f.nome + '», ' + qt); }, 1200);
        });
        return h('div', { class: 'pick pick--add' }, thumb(id), h('span', null, f.nome, h('small', { text: 'Porzione abituale: ' + qt + ' · ' + fmt0(scale(id, porz).kcal) + ' kcal' })), piu);
      }) : h('p', { class: 'empty empty--0', text: 'Nessun alimento trovato.' })));
      /* il pulsante per creare sta in alto, subito sotto la ricerca: con il testo cercato diventa «Crea «…»» */
      riempi(creaBox, h('button', { type: 'button', class: 'textbtn textbtn--sm', 'data-k': 'add-crea', onclick: () => creaENelPasto(q) }, q ? 'Crea «' + q + '»' : '+ Nuovo alimento'));
    };
    const creaBox = h('div', { class: 'acts acts--crea' });
    input.addEventListener('input', draw);
    aggiungi(body, input, creaBox, h('p', { class: 'hint', text: 'Tocca + per aggiungere la porzione abituale. La quantità la correggi poi nella giornata.' }), listBox);
    draw();
  }, 'modifica', { sostituisci: !!sostituisci });
}

/* nella scheda di un alimento del pasto: in quale ricetta sta. Spostarlo dentro o fuori da una ricetta vale subito */
function sceltaRicetta(k, mid, m, en) {
  const ricette = P.ricetteDi(m); if (!ricette.length) return null;
  const ora = en.ricetta && ricette.some((x) => x.id === en.ricetta) ? en.ricetta : '';
  const sel = h('select', { class: 'field', 'aria-label': 'Ricetta', 'data-k': 'edit-ricetta' },
    h('option', { value: '', selected: ora ? null : true }, 'Nessuna: alimento del pasto'),
    ricette.map(({ id, r }) => h('option', { value: id, selected: ora === id ? true : null }, r.nome)));
  sel.addEventListener('change', () => {
    if (sel.value) en.ricetta = sel.value; else delete en.ricetta;
    salvaGiorno(k, 'ricetta ' + ddmm(k));
    const r = sel.value ? m.ricette[sel.value] : null;
    avviso(r ? 'Ora sta nella ricetta «' + r.nome + '».' : 'Ora è un alimento del pasto, fuori dalle ricette.');
  });
  return h('div', null, h('p', { class: 'sub', text: 'Ricetta' }), sel, h('p', { class: 'hint', text: 'Sposta l’alimento in una ricetta del pasto, o fuori.' }));
}
/* un alimento di un pasto: il pannello dell'alimento con la quantità */
function openEdit(mealId, eid) {
  const k = state.date; const m = getDay(k).pasti[mealId];
  const en = isObj(m) && isObj(m.alimenti) ? m.alimenti[eid] : null; if (!isObj(en) || !en.cibo) return;
  openAlimento(en.cibo, { pasto: { k, mealId, eid } });
}

/* ---------- importa ---------- */
function nuovaImportazione() { return { testo: '', A: null, risposte: {}, foto: {}, sostituisci: null, lavoro: false }; }
function analizzaImportazione() {
  const I = state.imp;
  I.A = P.analizza(I.testo, { alimenti: ANAG, tipi: TIPI.map((t) => t.id) }); I.risposte = {}; I.sostituisci = null;
  /* le foto: provo subito a scaricarle, così il riepilogo dice cosa succederà */
  const links = new Set();
  for (const n of I.A.nuovi) if (n.foto) links.add(n.foto);
  for (const src of links) if (!I.foto[src]) {
    I.foto[src] = { stato: 'attesa' };
    I.foto[src].promessa = provaFoto(src).then((r) => { Object.assign(I.foto[src], r); if (current() === 'importa' && state.imp === I) render(); });
  }
}
const giorniPieni = (A) => A.giorni.map((g) => g.data).filter((d) => P.haContenuto(giornoSalvato(d) || {}));
function anteprima(I) {
  const st = P.stato(I.A, I.risposte);
  if (!st.pronto) return null;
  try { return P.costruisci(I.A, I.risposte, { alimenti: ANAG }); } catch (e) { return null; }
}
const STATO_FOTO = { attesa: 'Scarico la foto…', salvata: 'Foto salvata nell’app', 'dal-sito': 'Foto presa dal sito: si vede solo con la rete', 'non-trovata': 'Foto non trovata: resta l’iniziale' };
function fotoAnteprima(src, I) {
  const f = I.foto[src];
  if (f && f.dati) return h('img', { class: 'th', src: f.dati, alt: '' });
  if (f && f.stato === 'dal-sito') return h('img', { class: 'th', src, alt: '', referrerpolicy: 'no-referrer' });
  return null;
}
function viewImporta() {
  if (!state.imp) state.imp = nuovaImportazione();
  const I = state.imp;
  const root = h('div');
  aggiungi(root, testata('Importa', 'Il piano dei giorni che scegli', null,
    bottoneIndietro()));
  const area = h('textarea', { class: 'field area', rows: '8', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: 'Incolla qui il piano che ti ha dato Claude', 'aria-label': 'Testo del piano', 'data-k': 'imp-testo' });
  area.value = I.testo;
  area.addEventListener('input', () => { I.testo = area.value; });
  const fileIn = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files && fileIn.files[0]; fileIn.value = '';
    if (!f) return;
    if (f.size > 2e6) { avviso('Il file è troppo grande per essere un piano.'); return; }
    try { I.testo = await f.text(); } catch (e) { avvisoErrore('Non riesco a leggere il file.'); return; }
    analizzaImportazione(); render();
  });
  aggiungi(root, h('section', { class: 'sect' },
    h('p', { class: 'lead lead--top' }, 'Ogni settimana prepari il piano in una chat con Claude, seguendo ', h('a', { href: LINK_FORMATO, target: '_blank', rel: 'noopener' }, 'il formato del piano'), '. Poi incolli qui il testo che ti dà, oppure scegli il file.'),
    area, fileIn,
    h('div', { class: 'acts' },
      h('button', { type: 'button', class: 'pill', 'data-k': 'imp-controlla', onclick: () => { I.testo = area.value; analizzaImportazione(); render(); } }, 'Controlla'),
      h('button', { type: 'button', class: 'pill pill--plain', onclick: () => fileIn.click() }, 'Scegli un file'),
      I.testo ? h('button', { type: 'button', class: 'pill pill--plain', onclick: () => { state.imp = nuovaImportazione(); render(); } }, 'Svuota') : null)));
  if (I.A) aggiungi(root, riepilogo(I));
  return root;
}
function riepilogo(I) {
  const A = I.A; const out = h('div', { class: 'riep' });
  const st = P.stato(A, I.risposte);
  const C = anteprima(I);
  aggiungi(out, h('h2', { class: 'riep__h', text: 'Riepilogo' }));
  if (A.dal) aggiungi(out, h('p', { class: 'lead', text: (A.dal === A.al ? 'Il ' + dayMonth(A.dal) : 'Dal ' + dayMonth(A.dal) + ' al ' + dayMonth(A.al)) + ': ' + A.giorni.length + (A.giorni.length === 1 ? ' giorno' : ' giorni') + ', ' + A.nuovi.length + (A.nuovi.length === 1 ? ' alimento nuovo' : ' alimenti nuovi') + (A.ricette.length ? ', ' + (A.ricette.length === 1 ? '1 ricetta' : A.ricette.length + ' ricette') : '') + '. Non ho ancora salvato niente.' }));
  if (st.errori.length) aggiungi(out, h('div', { class: 'card info info--err', role: 'alert' }, h('p', { class: 'info__t info__t--ico' }, icon('triangle-alert'), st.errori.length === 1 ? 'Un errore da correggere' : st.errori.length + ' errori da correggere'),
    h('ul', { class: 'elenco' }, st.errori.map((e) => h('li', { text: e }))),
    h('p', { class: 'hint', text: 'Chiedi a Claude di correggere il piano e incollalo di nuovo.' })));
  if (A.domande.length) {
    aggiungi(out, h('p', { class: 'sub', text: 'Da confermare' }));
    aggiungi(out, h('div', { class: 'card' }, A.domande.map((d) => {
      const r = I.risposte[d.chiave];
      return h('div', { class: 'dom' }, h('div', { class: 'dom__t' }, thumb(d.candidato), h('p', null, '«' + d.nome + '» è lo stesso alimento di «' + nomeDi(d.candidato) + '»?')),
        h('div', { class: 'conf__v' },
          h('button', { type: 'button', class: 'pill pill--plain', 'aria-pressed': String(r === true), 'data-k': 'dom-si-' + d.chiave, onclick: () => { I.risposte[d.chiave] = true; render(); } }, 'Sì, è lo stesso'),
          h('button', { type: 'button', class: 'pill pill--plain', 'aria-pressed': String(r === false), 'data-k': 'dom-no-' + d.chiave, onclick: () => { I.risposte[d.chiave] = false; render(); } }, d.haValori ? 'No, è nuovo' : 'No, è diverso')));
    })));
  }
  /* la settimana, giorno per giorno: calorie del piano contro l'obiettivo */
  if (A.giorni.length) {
    const anag = C ? Object.assign({}, ANAG, C.alimentiNuovi) : null;
    aggiungi(out, h('p', { class: 'sub', text: A.date.length === 1 ? 'Il giorno del piano' : 'Giorni del piano: ' + A.date.length }), h('div', { class: 'card' }, A.giorni.map((g) => {
      const t = TIPI.find((x) => x.id === g.tipo);
      let dett = null;
      if (C && C.giorni[g.data]) {
        const day = C.giorni[g.data]; const tot = P.totaleGiorno(day, anag); const iv = intervalliOf(day); const val = valutaDi(tot, iv);
        const lont = P.lontani(val); const vic = val.filter((x) => x.stato === 'vicino');
        dett = h('span', { class: 'rg__k' + (lont.length ? ' rg__k--fuori' : '') }, fmt0(tot.kcal) + ' kcal',
          h('small', null, lont.length ? statoTag('lontano', 'Lontano: ' + testoStati(lont)) : vic.length ? statoTag('vicino', 'Vicino: ' + nomiStati(vic)) : statoTag('dentro', 'In obiettivo')));
      }
      const liberi = Object.values(g.pasti).filter((m) => m.libero).length; const alt = Object.values(g.pasti).reduce((n, m) => n + (m.alternative ? m.alternative.length : 0), 0);
      return h('div', { class: 'rg' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(t ? t.ico : 'circle-help')),
        h('span', { class: 'rg__n' }, h('b', { text: giornoBreve(g.data) }), h('small', { text: [t ? t.name : g.tipo, g.serata ? 'serata impegnata' : '', liberi ? (liberi === 1 ? '1 pasto libero' : liberi + ' pasti liberi') : '', alt ? (alt === 1 ? '1 alternativa' : alt + ' alternative') : ''].filter(Boolean).join(' · ') })), dett);
    })));
  }
  /* le ricette trovate nei pasti e nelle alternative */
  if (A.ricette.length) {
    const nomePasto = (pid) => (P.PASTI.find((x) => x.id === pid) || { nome: pid }).nome;
    aggiungi(out, h('p', { class: 'sub', text: 'Ricette' }), h('div', { class: 'card' }, A.ricette.map((r) => h('div', { class: 'rg' },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, icon('chef-hat')),
      h('span', { class: 'rg__n' }, h('b', { text: r.nome }), h('small', { text: [giornoBreve(r.data) + ', ' + lc(nomePasto(r.pasto)) + (r.alternativa ? ' (alternativa ' + r.alternativa + ')' : ''),
        r.alimenti === 1 ? '1 alimento' : r.alimenti + ' alimenti', r.passaggi ? (r.passaggi === 1 ? '1 passaggio' : r.passaggi + ' passaggi') : 'senza passaggi'].join(' · ') }))))));
  }
  if (A.nuovi.length) {
    aggiungi(out, h('p', { class: 'sub', text: 'Alimenti nuovi' }), h('div', { class: 'card' }, A.nuovi.map((n) => {
      const d = A.domande.find((x) => x.chiave === 'n' + n.idx);
      const gia = n.esito.tipo === 'codice' || n.esito.tipo === 'nome' || (d && I.risposte[d.chiave] === true);
      const idEs = n.esito.id || (d && n.esito.candidato);
      const vis = fotoAnteprima(n.foto, I) || (gia && idEs ? thumb(idEs) : h('span', { class: 'th th--ini', 'aria-hidden': 'true', text: n.nome.charAt(0).toUpperCase() }));
      const v = n.per_100g;
      return h('div', { class: 'nv' }, vis, h('div', { class: 'nv__t' },
        h('b', { text: n.nome }),
        h('small', { text: gia ? 'Già in anagrafica come «' + nomeDi(idEs) + '»' + (n.esito.tipo === 'codice' ? ' (stesso codice a barre)' : '') + ': completo solo quello che manca.' : 'Per 100 g: ' + testoMacro(v, ', ') }),
        gia ? null : h('small', { text: 'Porzione ' + fmt0(n.porzione_g) + ' g' + (n.confezione_g ? ' · confezione ' + fmt0(n.confezione_g) + ' g' : '') + ' · ' + (n.reparto || n.repartoProposto || 'Altro') + (n.codice ? ' · codice ' + n.codice : '') }),
        n.foto ? h('small', { text: STATO_FOTO[(I.foto[n.foto] || {}).stato] || '' }) : null));
    })));
  }
  const ric = A.riferimenti.filter((r) => r.esito.tipo === 'codice' || r.esito.tipo === 'nome');
  if (ric.length) aggiungi(out, h('p', { class: 'sub', text: 'Alimenti riconosciuti' }), h('div', { class: 'card' }, ric.map((r) => h('div', { class: 'pick pick--ro' }, thumb(r.esito.id),
    h('span', null, nomeDi(r.esito.id), h('small', { text: r.esito.tipo === 'codice' ? 'dal codice a barre' + (P.chiaveNome(r.nome) !== P.chiaveNome(nomeDi(r.esito.id)) ? ' (nel piano: «' + r.nome + '»)' : '') : 'dal nome' })), h('span', { text: r.usi === 1 ? '1 volta' : r.usi + ' volte' })))));
  const avvisi = A.avvisi.concat(C ? C.avvisi : []);
  if (avvisi.length) aggiungi(out, h('p', { class: 'sub', text: 'Avvisi' }), h('div', { class: 'card info' }, h('ul', { class: 'elenco' }, avvisi.map((e) => h('li', { text: e })))));
  if (st.pronto && C) {
    const pieni = giorniPieni(A);
    const btn = h('button', { type: 'button', class: 'pill pill--wide', 'data-k': 'imp-salva', disabled: I.lavoro || (pieni.length && I.sostituisci !== true) ? true : null, onclick: () => salvaPiano(I) }, I.lavoro ? 'Salvo…' : pieni.length ? (pieni.length === 1 ? 'Sostituisci quel giorno e salva' : 'Sostituisci quei giorni e salva') : 'Salva il piano');
    if (pieni.length) aggiungi(out, h('div', { class: 'card info' },
      h('p', { class: 'info__t', text: (pieni.length === 1 ? 'Un giorno del piano ha' : pieni.length + ' giorni del piano hanno') + ' già dei pasti' }),
      h('p', { class: 'hint', text: (pieni.length === 1 ? 'È ' : 'Sono ') + andJoin(pieni.map((d) => lc(weekdayName(d)) + ' ' + dateOf(d).getDate())) + '. Vuoi ' + (pieni.length === 1 ? 'sostituirlo' : 'sostituirli') + ' con il piano nuovo? Cambiano solo ' + (pieni.length === 1 ? 'quel giorno' : 'quei giorni') + '; i pasti già segnati come mangiati restano com’erano.' }),
      h('div', { class: 'conf__v' },
        h('button', { type: 'button', class: 'pill pill--plain', 'aria-pressed': String(I.sostituisci === true), onclick: () => { I.sostituisci = true; render(); } }, 'Sì, sostituisci'),
        h('button', { type: 'button', class: 'pill pill--plain', 'aria-pressed': String(I.sostituisci === false), onclick: () => { I.sostituisci = false; render(); } }, 'No, lascia stare'))));
    if (I.sostituisci === false) aggiungi(out, h('p', { class: 'lead', text: 'Va bene: non salvo niente.' }));
    else aggiungi(out, h('div', { class: 'acts' }, btn));
  } else if (!st.errori.length && st.senzaRisposta.length) aggiungi(out, h('p', { class: 'lead', text: 'Rispondi alle domande qui sopra per poter salvare.' }));
  return out;
}
async function salvaPiano(I) {
  if (I.lavoro) return;
  I.lavoro = true; render();
  try {
    await Promise.all(Object.values(I.foto).map((f) => f.promessa).filter(Boolean));
    const C = P.costruisci(I.A, I.risposte, { alimenti: ANAG });
    const A = I.A;
    /* alimenti: i nuovi con fonte «importazione», e quello che manca a quelli già presenti */
    for (const [id, rec] of Object.entries(C.alimentiNuovi)) db.alimenti.alimenti[id] = rec;
    for (const [id, c] of Object.entries(C.completamenti)) Object.assign(db.alimenti.alimenti[id], c);
    let tuttoOk = salvaAlimenti('piano dal ' + ddmm(A.dal) + ': alimenti');
    const conFoto = Object.entries(C.alimentiNuovi).filter(([, r]) => r.foto).concat(Object.entries(C.completamenti).filter(([, c]) => c.foto));
    for (const [id, r] of conFoto) { const f = I.foto[r.foto]; if (f && f.dati && !salvaFile('foto/' + id + '.json', { schema: 2, immagine: f.dati, da: r.foto }, 'foto')) tuttoOk = false; }
    /* giornate: sostituisco, ma i pasti già mangiati restano */
    const mesi = new Set();
    for (const [k, day] of Object.entries(C.giorni)) { const vecchio = giornoSalvato(k); scriviGiorno(k, vecchio ? P.sostituisci(vecchio, day) : day); mesi.add(meseDi(k)); }
    for (const mk of mesi) if (!salvaFile('giornate/' + mk + '.json', db.mesi[mk], 'piano dal ' + ddmm(A.dal))) tuttoOk = false;
    if (!salvaFile('settimane/' + A.dal + '.json', C.settimana, 'piano dal ' + ddmm(A.dal))) tuttoOk = false;
    /* i piani di prima che coprivano alcuni di questi giorni perdono le schiscette di quei giorni */
    for (const [dal, s] of Object.entries(db.settimane)) {
      if (dal === A.dal || !(s.dal <= A.al && s.al >= A.dal)) continue;
      const t = P.togliGiorniDaPreparazioni(s, A.date);
      if (t.cambiato && !salvaFile('settimane/' + dal + '.json', t.settimana, 'piano dal ' + ddmm(dal) + ': preparazioni')) tuttoOk = false;
    }
    carica();
    rigeneraSpesa(A.dal, A.al, true);
    state.imp = null; state.settimana = mondayOf(A.dal);
    if (!tuttoOk) { avvisoErrore('Il piano è salvato solo in parte: la memoria del telefono è piena. Libera spazio (per esempio togliendo foto) e importalo di nuovo.'); go('settimana'); return; }
    avviso('Piano salvato: ' + (Object.keys(C.giorni).length === 1 ? '1 giorno' : Object.keys(C.giorni).length + ' giorni') + (Object.keys(C.alimentiNuovi).length ? ', ' + Object.keys(C.alimentiNuovi).length + ' alimenti nuovi' : '') + '. Lista della spesa aggiornata.');
    go('settimana');
  } catch (e) {
    I.lavoro = false; avviso(e.message || 'Non sono riuscito a salvare il piano'); render();
  }
}
function pianoRecente() {
  return Object.values(db.settimane).sort((a, b) => String(b.importato || '').localeCompare(String(a.importato || '')) || b.dal.localeCompare(a.dal))[0] || null;
}
function rigeneraSpesa(dal, al, nuovo) {
  const date = P.dateTra(dal, al).filter((k) => giornoSalvato(k));
  db.spesa = P.aggiornaSpesa(db.spesa, P.righeSpesa(date.map(giornoSalvato), ANAG, date), dal, !!nuovo);
  salvaSpesa('spesa dal piano');
}

/* ---------- settimana ---------- */
function viewWeek() {
  const root = h('div'); const t = todayKey(); const mon = state.settimana; const week = Array.from({ length: 7 }, (_, i) => shiftKey(mon, i));
  const label = mon === mondayOf(t) ? 'Questa settimana' : mon === shiftKey(mondayOf(t), 7) ? 'Settimana prossima' : mon === shiftKey(mondayOf(t), -7) ? 'Settimana scorsa' : '';
  aggiungi(root, testata('Settimana', 'Piano e preparazioni', h('button', { type: 'button', class: 'oggi', 'data-k': 'vai-importa', onclick: () => go('importa') }, icon('download'), 'Importa')));
  aggiungi(root, h('div', { class: 'wnav' },
    h('button', { type: 'button', class: 'round', 'data-k': 'w-prima', 'aria-label': 'Settimana prima', onclick: () => { state.settimana = shiftKey(mon, -7); render(); } }, icon('back')),
    h('div', { class: 'wnav__t' }, h('b', { text: rangeTxt(week[0], week[6]) }), label ? h('small', { text: label }) : null),
    h('button', { type: 'button', class: 'round', 'data-k': 'w-dopo', 'aria-label': 'Settimana dopo', onclick: () => { state.settimana = shiftKey(mon, 7); render(); } }, icon('chev'))));

  const card = h('div', { class: 'card' });
  for (const k of week) {
    const s = statusOf(k); const tipo = tipoDi(s.day);
    const info = [tipo.name, s.day.serata_impegnata ? 'serata impegnata' : ''].filter(Boolean).join(' · ');
    aggiungi(card, h('button', { type: 'button', class: 'day' + (s.pieno && !s.ok ? ' day--fuori' : ''), 'data-k': 'day-' + k, onclick: () => { state.date = k; state.indietro = 'settimana'; go('oggi'); } },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(tipo.ico)),
      h('span', { class: 'day__n' }, h('span', { class: 'day__name', text: weekdayName(k) + ' ' + dateOf(k).getDate() + (k === t ? ', oggi' : '') }), h('span', { class: 'day__type', text: info })),
      h('span', { class: 'day__kcal' }, s.pieno ? [h('b', { text: fmt0(s.tot.kcal) + ' kcal' }), 'su ' + ivTxt(MK.kcal, s.iv.kcal)] : h('span', { text: 'Nessun piano' })),
      s.pieno ? h('span', { class: 'day__st' + (s.ok ? '' : ' day__st--fuori') }, !s.ok ? statoTag('lontano', 'Lontano: ' + testoStati(s.lontani))
        : s.vicini.length ? statoTag('vicino', 'Vicino, va bene così: ' + nomiStati(s.vicini)) : statoTag('dentro', 'Tutto in obiettivo')) : null));
  }
  aggiungi(root, h('section', { class: 'sect' }, card), h('p', { class: 'lead', text: 'Tocca un giorno per aprirlo. In evidenza solo i giorni con almeno un valore lontano dall’intervallo: «vicino» va bene così.' }));

  /* sessioni di preparazione: quelle in cui si cucina in questa settimana e quelle che preparano schiscette di questa
     settimana, anche se il piano comincia o finisce nella settimana prima o dopo */
  const dentro = (d) => d >= week[0] && d <= week[6];
  const sessioni = Object.values(db.settimane).flatMap((s) => P.calcolaPreparazioni(s, getDay, ANAG))
    .filter((s) => dentro(s.data) || s.piatti.some((x) => x.schiscette.some((b) => dentro(b.data)))).sort((a, b) => a.data.localeCompare(b.data));
  if (sessioni.length) {
    aggiungi(root, h('section', { class: 'sect' }, h('div', { class: 'sect__head' }, h('h2', { text: 'Preparazioni' })),
      sessioni.map((s) => h('div', { class: 'card prep' },
        h('p', { class: 'prep__t' }, h('b', { text: weekdayName(s.data) + ' ' + dayMonth(s.data) }), s.titolo ? ' · ' + s.titolo : ''),
        s.piatti.map((x) => h('div', { class: 'prep__p' },
          h('p', { class: 'prep__n', text: x.nome }),
          h('p', { class: 'sub sub--in', text: 'Da cucinare in tutto' }),
          x.totali.length ? h('div', null, x.totali.map((q) => h('div', { class: 'alt__v' }, thumb(q.cibo), h('span', { text: nomeDi(q.cibo) }), h('b', { text: P.quantita(q.g) })))) : h('p', { class: 'hint', text: 'Niente da cucinare: i pasti sono cambiati.' }),
          h('p', { class: 'sub sub--in', text: x.schiscette.length === 1 ? 'Una schiscetta' : x.schiscette.length + ' schiscette' }),
          h('ul', { class: 'schisc' }, x.schiscette.map((b) => h('li', { class: b.mangiato ? 'fatto' : '' },
            h('b', { text: giornoCorto(b.data) + ', ' + (P.PASTI.find((p) => p.id === b.pasto) || { nome: String(b.pasto || 'pasto') }).nome.toLowerCase() + (b.mangiato ? ' (già mangiato)' : '') }),
            h('span', { text: b.alimenti.length ? b.alimenti.map((a) => nomeDi(a.cibo) + ' ' + P.quantita(a.g)).join(' · ') : 'niente' }))))))))));
  }
  return root;
}

/* ---------- lista della spesa: righe di testo libere, nelle sezioni del supermercato ----------
   Gesti come nelle app Apple: la maniglia a sinistra trascina subito la riga, anche in un altro reparto; far scorrere una riga
   a sinistra mostra il cestino; «Modifica» serve solo a selezionare più righe da eliminare */
let spesaSelezione = null; /* null, oppure l'insieme delle righe selezionate con «Modifica» */
let rigaAperta = null;     /* la riga aperta con lo scorrimento laterale: una sola alla volta */
const LARGO_CESTINO = 76;
function chiudiRigaAperta() {
  const r = rigaAperta; rigaAperta = null;
  if (!r) return;
  const f = r.querySelector('.sw-fronte'); if (f) { f.style.transition = 'transform .2s ease'; f.style.transform = ''; }
  r.classList.remove('aperta');
}
function eliminaRighe(ids) {
  const r = P.togliRighe(db.spesa, ids); if (!r.tolte.length) return;
  db.spesa = r.spesa; salvaSpesa(r.tolte.length === 1 ? 'spesa: riga tolta' : 'spesa: righe tolte'); render();
  avviso(r.tolte.length === 1 ? 'Riga eliminata.' : r.tolte.length + ' righe eliminate.', { etichetta: 'Annulla', fn: () => { db.spesa = P.rimettiRighe(db.spesa, r.tolte); salvaSpesa('spesa: righe rimesse'); render(); } });
}
/* una riga è collegata quando viene dal piano e l'alimento è ancora in anagrafica: il tocco apre la sua scheda con la foto */
const rigaCollegata = (r) => !!(isObj(r) && r.dal_piano && r.cibo && ANAG[r.cibo]);
function rigaSpesa(id, r, k) {
  const v = P.vistaRiga(r, ANAG); const coll = rigaCollegata(r);
  const testo = h('span', { class: 'buy__testo' }, h('span', { text: v.titolo }), v.sotto ? h('small', { text: v.sotto }) : null);
  if (spesaSelezione) {
    const sel = spesaSelezione.has(id);
    return h('button', { type: 'button', class: 'buy buy--sel' + (sel ? ' scelta' : ''), role: 'checkbox', 'aria-checked': String(sel), 'data-k': 'sel-' + id,
      onclick: () => { if (sel) spesaSelezione.delete(id); else spesaSelezione.add(id); render(); } },
      h('span', { class: 'cerchio', 'aria-hidden': 'true' }, icon('check')), testo);
  }
  const box = h('input', { type: 'checkbox', checked: !!r.fatta, 'data-k': 'sp-' + id, 'aria-label': v.titolo });
  /* la vista è una copia: la spunta va scritta nella lista vera */
  box.addEventListener('change', () => {
    const vera = db.spesa.righe[id];
    if (vera) { vera.fatta = box.checked; if (box.checked) vera.fatta_il = new Date().toISOString(); else delete vera.fatta_il; salvaSpesa(); }
    const prima = posizioniRighe(); render(); scivolaRighe(prima);
  });
  const fronte = h('div', { class: 'buy__fronte' },
    h('button', { type: 'button', class: 'grip', 'data-k': 'grip-' + k, 'aria-label': 'Sposta «' + v.titolo + '». Trascina, oppure usa le frecce su e giù' }, icon('menu')),
    box,
    testoRigaSpesa(id, coll, v, testo));
  return rigaScorrevole(fronte, 'Elimina «' + v.titolo + '»', () => eliminaRighe([id]),
    { cls: 'buy' + (r.fatta ? ' buy--fatta' : ''), dietro: 'buy__dietro', attr: { 'data-riga': k, 'data-id': id }, daSola: false });
}
/* il testo della riga: scritta a mano è un campo di testo (campoRigaTua); collegata a un alimento, il tocco apre il suo pannello
   e la pressione lunga modifica il testo nella riga */
function testoRigaSpesa(id, coll, v, testo) {
  if (!coll) return campoRigaTua(id, v.titolo);
  const btn = h('button', { type: 'button', class: 'buy__t', 'data-k': 'riga-' + id,
    'aria-label': 'Apri «' + v.titolo + '»' + (v.sotto ? '. ' + v.sotto : '') + '. Tieni premuto per cambiare il testo' }, testo);
  let timer = null, lungo = false, x0 = 0, y0 = 0;
  const ferma = () => { if (timer) { clearTimeout(timer); timer = null; } btn.classList.remove('buy__t--premuto'); };
  const apriModifica = () => { ferma(); lungo = false; modificaNellaRiga(id, btn); };
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    if (lungo) { apriModifica(); return; } /* col mouse: la pressione lunga finisce con il clic */
    if (btn.closest('.buy') && btn.closest('.buy').dataset.scorso) return;
    openAlimento(db.spesa.righe[id].cibo, { riga: id });
  });
  btn.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lungo = false; x0 = e.clientX; y0 = e.clientY; ferma();
    timer = setTimeout(() => { timer = null; lungo = true; btn.classList.add('buy__t--premuto'); }, 500);
  });
  btn.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) ferma(); });
  btn.addEventListener('pointercancel', () => { ferma(); lungo = false; });
  /* su iPhone la tastiera si apre solo dentro il gesto: il campo nasce quando alzi il dito */
  btn.addEventListener('touchend', (e) => { if (lungo) { e.preventDefault(); apriModifica(); } else ferma(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return btn;
}
/* una riga scritta a mano è già un campo di testo, con l'aspetto di testo normale, come nei Promemoria: il tocco apre la tastiera
   sul testo che c'è, con il cursore in fondo. Niente scambi di elementi al tocco, che su iPhone facevano sparire il testo.
   Invio o un tocco fuori salvano, Esc annulla, lasciata vuota torna il testo di prima */
function campoRigaTua(id, testo) {
  const r0 = db.spesa.righe[id];
  /* un'area di testo di una riga che cresce: il testo occupa tutta la larghezza e va a capo, quando lo leggi e quando lo modifichi */
  const input = h('textarea', { class: 'buy__campo' + (isObj(r0) && r0.fatta ? ' buy__campo--fatta' : ''), rows: '1', value: testo, autocomplete: 'off', autocapitalize: 'sentences', autocorrect: 'on', spellcheck: 'true', enterkeyhint: 'done', 'aria-label': 'Riga della spesa: ' + testo, 'data-k': 'riga-' + id });
  const inFondo = () => { try { const n = input.value.length; if (input.selectionStart !== n || input.selectionEnd !== n) input.setSelectionRange(n, n); } catch (e) { /* niente */ } };
  const adatta = () => { if (!input.isConnected) return; input.style.height = 'auto'; input.style.height = input.scrollHeight + 'px'; };
  input.addEventListener('input', () => { if (/\n/.test(input.value)) input.value = input.value.replace(/\s*\n+\s*/g, ' '); adatta(); });
  let t0 = 0; let annulla = false;
  input.addEventListener('focus', () => { t0 = Date.now(); annulla = false; arch.occupato(true, 'campo'); inFondo(); setTimeout(inFondo, 0); });
  /* il tocco mette il cursore dove cade il dito, dopo il fuoco: lo riporto in fondo subito dopo il tocco che ha aperto la riga */
  const dopoTocco = () => { if (Date.now() - t0 < 600) { inFondo(); setTimeout(inFondo, 0); } };
  input.addEventListener('select', dopoTocco); input.addEventListener('mouseup', dopoTocco); input.addEventListener('touchend', () => setTimeout(dopoTocco, 0)); input.addEventListener('click', dopoTocco);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    else if (e.key === 'Escape') { e.preventDefault(); annulla = true; input.blur(); }
  });
  input.addEventListener('blur', () => {
    arch.occupato(false, 'campo');
    const v = input.value.trim(); const vera = db.spesa.righe[id];
    if (annulla || !v || v === testo || !isObj(vera)) { input.value = testo; adatta(); return; }
    /* niente ridisegno: il campo mostra già il testo nuovo, e un ridisegno toglierebbe il fuoco alla riga che stai toccando dopo */
    vera.testo = v; testo = v; salvaSpesa();
    input.setAttribute('aria-label', 'Riga della spesa: ' + v);
    const box = input.closest('.buy') && input.closest('.buy').querySelector('input[type=checkbox]'); if (box) box.setAttribute('aria-label', v);
  });
  return input;
}
/* modifica del testo di una riga collegata, con la pressione lunga: Invio o un tocco fuori salvano, Esc annulla,
   lasciata vuota torna il testo di prima */
function modificaNellaRiga(id, btn) {
  const r = db.spesa.righe[id]; if (!isObj(r) || !btn.isConnected) return;
  const prima = P.vistaRiga(r, ANAG).titolo;
  const input = h('input', { class: 'buy__in', type: 'text', value: prima, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', 'aria-label': 'Testo della riga', 'data-k': 'riga-in' });
  btn.replaceWith(input);
  arch.occupato(true, 'campo'); /* niente dati da GitHub mentre scrivi: il ridisegno toglierebbe il campo */
  /* il testo resta e il cursore va in fondo, senza selezione: iOS a volte seleziona tutto subito dopo il fuoco, quindi lo rimetto */
  const inFondo = () => { try { const n = input.value.length; if (input.selectionStart !== n || input.selectionEnd !== n) input.setSelectionRange(n, n); } catch (e) { /* niente */ } };
  try { input.focus(); } catch (e) { /* niente */ }
  inFondo(); requestAnimationFrame(inFondo); setTimeout(inFondo, 0); setTimeout(inFondo, 120);
  const t0 = Date.now(); input.addEventListener('select', () => { if (Date.now() - t0 < 600) inFondo(); });
  let fatto = false;
  const chiudi = (tieni) => {
    if (fatto) return; fatto = true;
    arch.occupato(false, 'campo');
    const v = input.value.trim(); const vera = db.spesa.righe[id];
    /* vuota: torna il testo di prima */
    if (!tieni || !v || v === prima || !isObj(vera)) { render(); return; }
    vera.testo = v;
    if (vera.dal_piano) {
      /* diventa una riga tua: resta nella stessa sezione, subito dopo il posto dell'alimento */
      const sez = P.sezioneDi(vera, ANAG); const l = db.spesa.posti[sez] || (db.spesa.posti[sez] = []);
      const i = l.indexOf('c:' + vera.cibo); l.splice(i >= 0 ? i + 1 : l.length, 0, 'r:' + id);
      vera.dal_piano = false; vera.sezione = sez; delete vera.cibo; delete vera.g; delete vera.pasti;
      avviso('Ora è una riga tua: rigenerando dal piano non cambia più.');
    }
    salvaSpesa(); render();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chiudi(true); } else if (e.key === 'Escape') { e.preventDefault(); chiudi(false); } });
  input.addEventListener('blur', () => chiudi(true));
}
function viewSpesaPagina() {
  const root = h('div');
  aggiungi(root, testata('Spesa', 'Nell’ordine dei reparti del supermercato'), viewSpesa());
  return root;
}
function pulisciSpesaOra() {
  if (!db.spesa) return;
  const r = P.pulisciSpesa(db.spesa, Date.now());
  if (!r.cambiato) return;
  db.spesa = r.spesa; salvaSpesa(r.tolte.length ? (r.tolte.length === 1 ? 'spesa: tolta una riga spuntata da un’ora' : 'spesa: tolte ' + r.tolte.length + ' righe spuntate da un’ora') : 'spesa: ora delle spunte');
  return r.tolte.length > 0;
}
/* ogni minuto, con l'app aperta: le righe spuntate da un'ora spariscono anche senza cambiare pagina. Non mentre stai
   facendo qualcosa (un pannello aperto, un campo in scrittura, un trascinamento, la selezione, una riga aperta):
   il ridisegno lo interromperebbe. Ci riprovo al minuto dopo */
function controllaSpunte() {
  if (document.visibilityState !== 'visible' || sheetAperto || spesaSelezione || rigaAperta || !arch.libero()) return;
  if (pulisciSpesaOra() && vistaPrima === 'spesa') render();
}
/* FLIP: le righe che cambiano posto dopo un ridisegno scivolano dalla posizione di prima */
function posizioniRighe() { const m = new Map(); document.querySelectorAll('.spesa [data-riga]').forEach((e) => m.set(e.dataset.riga, e.getBoundingClientRect().top)); return m; }
function scivolaRighe(prima) {
  document.querySelectorAll('.spesa [data-riga]').forEach((e) => {
    const t = prima.get(e.dataset.riga); if (t === undefined) return;
    const d = t - e.getBoundingClientRect().top; if (!d) return;
    e.style.transition = 'none'; e.style.transform = 'translateY(' + d + 'px)'; e.style.zIndex = '2';
    requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transition = 'transform .3s ease'; e.style.transform = ''; setTimeout(() => { e.style.zIndex = ''; }, 320); }));
  });
}
function viewSpesa() {
  const out = h('section', { class: 'sect' });
  const vista = P.vistaSpesa(db.spesa, ANAG);
  const righe = vista.flatMap((v) => v.righe);
  const fatte = righe.filter(([, r]) => r.fatta).length; const ultimo = pianoRecente();
  if (spesaSelezione) for (const id of [...spesaSelezione]) if (!db.spesa.righe[id]) spesaSelezione.delete(id);
  aggiungi(out, h('div', { class: 'spesa__head' },
    h('p', { class: 'spesa__n', text: spesaSelezione ? (spesaSelezione.size === 1 ? '1 riga selezionata' : spesaSelezione.size + ' righe selezionate') : righe.length ? (righe.length - fatte) + ' da prendere' + (fatte ? ', ' + fatte + (fatte === 1 ? ' presa' : ' prese') : '') : 'Lista vuota' }),
    righe.length ? h('button', { type: 'button', class: 'textbtn', 'data-k': 'spesa-modifica', onclick: () => { spesaSelezione = spesaSelezione ? null : new Set(); chiudiRigaAperta(); render(); } }, spesaSelezione ? 'Fine' : 'Modifica') : null));
  if (spesaSelezione) {
    aggiungi(out, h('div', { class: 'sel__scorciatoie' },
      h('button', { type: 'button', class: 'pill pill--plain', 'data-k': 'sel-tutte', onclick: () => { righe.forEach(([id]) => spesaSelezione.add(id)); render(); } }, 'Seleziona tutte'),
      h('button', { type: 'button', class: 'pill pill--plain', 'data-k': 'sel-spuntate', onclick: () => { righe.forEach(([id, r]) => { if (r.fatta) spesaSelezione.add(id); }); render(); } }, 'Seleziona le spuntate'),
      spesaSelezione.size ? h('button', { type: 'button', class: 'pill pill--plain', onclick: () => { spesaSelezione.clear(); render(); } }, 'Deseleziona') : null));
  } else {
    const input = h('input', { class: 'field', type: 'text', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Aggiungi una riga: detersivo, caffè…', 'aria-label': 'Nuova riga della lista della spesa', 'data-k': 'spesa-nuova' });
    const nuova = () => { const v = input.value.trim(); if (!v) return; db.spesa = P.aggiungiRiga(db.spesa, nuovoId('m'), v); salvaSpesa(); render(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nuova(); } });
    aggiungi(out, h('div', { class: 'addrow' }, input, h('button', { type: 'button', class: 'pill pill--tint', onclick: nuova }, 'Aggiungi')));
  }
  const lista = h('div', { class: 'spesa' + (spesaSelezione ? ' spesa--sel' : '') });
  /* tutti i reparti, nell'ordine di Alimenti → Reparti; uno vuoto mostra solo il nome, ma accetta le righe trascinate */
  for (const v of vista) {
    aggiungi(lista, h('section', { class: 'sez', 'data-sez': v.sezione },
      h('div', { class: 'sez__head' }, h('h3', { class: 'sez__t', text: v.sezione })),
      h('div', { class: 'card sez__righe' }, v.righe.map(([id, r, k]) => rigaSpesa(id, r, k)))));
  }
  if (!righe.length) aggiungi(out, h('p', { class: 'lead', text: 'La lista è vuota. Quando importi un piano, qui compaiono gli alimenti del piano; puoi aggiungere anche righe tue.' }));
  else aggiungi(out, lista);
  if (spesaSelezione) {
    const n = spesaSelezione.size;
    aggiungi(out, h('div', { class: 'barra-sel' },
      h('span', { text: n ? (n === 1 ? '1 selezionata' : n + ' selezionate') : 'Tocca le righe da eliminare' }),
      h('button', { type: 'button', class: 'textbtn textbtn--danger', 'data-k': 'sel-elimina', disabled: n ? null : true, onclick: () => confermaElimina([...spesaSelezione]) }, 'Elimina' + (n ? ' (' + n + ')' : ''))));
  } else if (righe.length) {
    gesti(lista);
    aggiungi(out, h('p', { class: 'hint', text: 'Tocca un alimento per aprirlo, una riga tua per cambiarne il testo; tieni premuto un alimento per cambiare il testo della riga. Trascina una riga con la maniglia per spostarla, anche in un altro reparto, pure se è vuoto; l’ordine dei reparti si cambia in Alimenti → Reparti. Fai scorrere una riga verso sinistra per eliminarla. Le righe spuntate scendono in fondo e si cancellano da sole un’ora dopo.' }));
    if (ultimo) aggiungi(out, h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--plain', onclick: () => { rigeneraSpesa(ultimo.dal, ultimo.al); avviso('Righe dal piano rigenerate. Le tue sono rimaste, e l’ordine pure.'); render(); } }, icon('refresh-cw'), 'Rigenera dal piano')),
      h('p', { class: 'lead', text: 'Le righe con i pasti sotto vengono dal piano dal ' + dayMonth(ultimo.dal) + ' al ' + dayMonth(ultimo.al) + ': totale del piano, senza pasti liberi, alternative e pasti già mangiati. Rigenerando cambiano solo quelle; quelle che hai eliminato tornano solo con un piano nuovo.' }));
  }
  return out;
}
function confermaElimina(ids) {
  if (!ids.length) return;
  openSheet(ids.length === 1 ? 'Eliminare la riga?' : 'Eliminare ' + ids.length + ' righe?', (body) => {
    aggiungi(body, h('p', { class: 'hint', text: 'Le righe spariscono dalla lista della spesa. Subito dopo puoi ancora annullare.' }),
      h('div', { class: 'acts' },
        h('button', { type: 'button', class: 'pill pill--danger pill--wide', 'data-k': 'conferma-elimina', onclick: () => { spesaSelezione = null; closeSheet(); eliminaRighe(ids); } }, ids.length === 1 ? 'Elimina la riga' : 'Elimina ' + ids.length + ' righe'),
        h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: closeSheet }, 'Annulla')));
  }, 'info');
}
/* dopo uno spostamento di righe l'ordine che si vede diventa quello ricordato. L'ordine dei reparti qui non cambia (si cambia in Alimenti → Reparti); una riga collegata
   spostata in un altro reparto cambia anche il reparto nella scheda dell'alimento, con un avviso e «Annulla» */
function applicaOrdine(lista) {
  const primaSpesa = clona(db.spesa);
  const disposizione = [...lista.querySelectorAll('.sez')].map((x) => ({ sezione: x.dataset.sez, chiavi: [...x.querySelectorAll('[data-riga]')].map((b) => b.dataset.riga) }));
  const r = P.ordinaSpesa(db.spesa, disposizione, ANAG);
  const cambiato = JSON.stringify(r.spesa) !== JSON.stringify(primaSpesa);
  db.spesa = r.spesa;
  const primaReparti = {};
  for (const { cibo: c, sezione } of r.alimentiSpostati) if (isObj(db.alimenti.alimenti[c])) { primaReparti[c] = db.alimenti.alimenti[c].reparto; db.alimenti.alimenti[c].reparto = sezione; }
  if (cambiato) salvaSpesa('spesa: ordine');
  if (r.alimentiSpostati.length) {
    salvaAlimenti('reparto: ' + r.alimentiSpostati.map((x) => nomeDi(x.cibo)).join(', ')); deriva();
    const x = r.alimentiSpostati[0];
    avviso((r.alimentiSpostati.length === 1 ? '«' + nomeDi(x.cibo) + '» ora è in «' + x.sezione + '», anche nella sua scheda.' : r.alimentiSpostati.length + ' alimenti hanno cambiato reparto, anche nella loro scheda.'), { etichetta: 'Annulla', fn: () => {
      db.spesa = primaSpesa;
      for (const [c, rep] of Object.entries(primaReparti)) if (isObj(db.alimenti.alimenti[c])) { if (rep === undefined) delete db.alimenti.alimenti[c].reparto; else db.alimenti.alimenti[c].reparto = rep; }
      salvaAlimenti('reparto rimesso'); salvaSpesa('spesa: ordine rimesso'); deriva(); render();
    } });
  }
  return r;
}
/* le altre righe scivolano per fare posto (animazione FLIP) */
function animaSpostamento(els, fn) {
  const prima = new Map(els.map((e) => [e, e.getBoundingClientRect().top]));
  fn();
  for (const e of els) {
    const d = prima.get(e) - e.getBoundingClientRect().top;
    if (!d) continue;
    e.style.transition = 'none'; e.style.transform = 'translateY(' + d + 'px)';
    requestAnimationFrame(() => { e.style.transition = 'transform .15s ease'; e.style.transform = ''; });
  }
}
/* riordinare con le frecce su e giù sulla maniglia: sposta(g, su) muove l'elemento (false se non si può), salva(g) registra
   l'ordine; dopo il ridisegno il fuoco torna sulla stessa maniglia */
function riordinaConFrecce(lista, sposta, salva) {
  lista.addEventListener('keydown', (ev) => {
    const g = ev.target.closest('.grip'); if (!g || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
    ev.preventDefault();
    if (sposta(g, ev.key === 'ArrowUp') === false) return;
    const chiave = g.getAttribute('data-k');
    salva(g); render();
    const n = document.querySelector('[data-k="' + CSS.escape(chiave) + '"]'); if (n) n.focus();
  });
}
/* trascinamento dalla maniglia, uguale per la spesa e per i reparti: parte subito, l'elemento si solleva e resta sotto il dito,
   le altre righe fanno posto, vicino ai bordi la pagina scorre. Si salva una volta, alla fine.
   o.dove(y) = {padre, prima}: dove va il posto; o.animabili(el): gli elementi che scivolano; o.fine(): salva il nuovo ordine */
function trascinaElemento(g, ev, el, lista, o) {
  /* misuro prima di cambiare qualsiasi cosa: l'elemento si stacca esattamente dov'è */
  const r0 = el.getBoundingClientRect();
  const dy = ev.clientY - r0.top; const y0 = ev.clientY; let y = ev.clientY; let rullo = null; let mosso = false; let finito = false;
  const posto = h('div', { class: 'segnaposto' }); posto.style.height = r0.height + 'px';
  el.after(posto);
  Object.assign(el.style, { position: 'fixed', left: r0.left + 'px', top: r0.top + 'px', width: r0.width + 'px', zIndex: 40 });
  el.classList.add('in-volo'); lista.classList.add('trascino');
  arch.occupato(true, 'trascina'); /* niente aggiornamenti da GitHub a metà trascinamento */
  try { g.setPointerCapture(ev.pointerId); } catch (e) { /* niente */ }
  const colloca = () => {
    el.style.top = (y - dy) + 'px';
    const { padre, prima } = o.dove(y);
    if (posto.parentElement === padre && posto.nextElementSibling === prima) return;
    animaSpostamento(o.animabili(el), () => padre.insertBefore(posto, prima));
  };
  /* la velocità dipende dal tempo passato, non dai fotogrammi: uguale su ogni telefono */
  let tPrima = performance.now();
  const scorri = (t) => {
    /* un ridisegno ha tolto la maniglia: il trascinamento finisce, invece di far scorrere la pagina all'infinito */
    if (!g.isConnected) { fine(); return; }
    const dt = Math.min(100, (t || performance.now()) - tPrima); tPrima = t || performance.now();
    const alto = 90; const dock = document.querySelector('.dock__in'); const basso = (dock ? dock.getBoundingClientRect().top : window.innerHeight) - 30;
    /* scorre solo dopo che il dito si è mosso: se la riga parte vicino al dock, la pagina sta ferma */
    const v = !mosso ? 0 : y < alto ? -((alto - y) / 5) : y > basso ? (y - basso) / 5 + 2 : 0;
    if (v) { window.scrollBy(0, Math.round(v * dt / 16)); colloca(); }
    rullo = requestAnimationFrame(scorri);
  };
  rullo = requestAnimationFrame(scorri);
  const muovi = (e) => { y = e.clientY; if (Math.abs(y - y0) > 6) mosso = true; colloca(); };
  function fine() {
    if (finito) return; finito = true;
    cancelAnimationFrame(rullo);
    g.removeEventListener('pointermove', muovi); g.removeEventListener('pointerup', fine); g.removeEventListener('pointercancel', fine);
    posto.replaceWith(el); el.removeAttribute('style'); el.classList.remove('in-volo'); lista.classList.remove('trascino');
    try { if (mosso && lista.isConnected) o.fine(); render(); } finally { arch.occupato(false, 'trascina'); }
  }
  g.addEventListener('pointermove', muovi); g.addEventListener('pointerup', fine); g.addEventListener('pointercancel', fine);
}
function gesti(lista) {
  lista.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const g = ev.target.closest('.grip');
    if (g) { chiudiRigaAperta(); trascina(lista, g, ev); return; }
    const riga = ev.target.closest('.buy');
    if (riga && !ev.target.closest('.buy__cestino')) scorriRiga(riga, ev);
  });
  riordinaConFrecce(lista, (g, su) => {
    const el = g.closest('.buy'); const cont = el.parentElement; const fratello = su ? el.previousElementSibling : el.nextElementSibling;
    if (fratello && fratello.classList.contains('buy')) { if (su) cont.insertBefore(el, fratello); else cont.insertBefore(fratello, el); return true; }
    /* in cima o in fondo alla sezione: passa alla sezione accanto */
    const s1 = su ? el.closest('.sez').previousElementSibling : el.closest('.sez').nextElementSibling;
    if (!s1) return false;
    const c1 = s1.querySelector('.sez__righe');
    if (su) c1.appendChild(el); else c1.insertBefore(el, c1.firstChild);
    return true;
  }, (g) => {
    const r = applicaOrdine(lista); const dove = g.closest('.sez');
    if (!r.alimentiSpostati.length) avviso('Spostato in «' + (dove ? dove.dataset.sez : '') + '».');
  });
}
/* trascinamento di una riga della spesa: va nel reparto sotto il dito, o nel più vicino (un reparto vuoto è alto solo quanto il suo nome) */
function trascina(lista, g, ev) {
  ev.preventDefault();
  trascinaElemento(g, ev, g.closest('.buy'), lista, {
    dove: (y) => {
      const sezioni = [...lista.querySelectorAll('.sez')];
      let dest = sezioni.find((x) => { const b = x.getBoundingClientRect(); return y >= b.top && y <= b.bottom; });
      if (!dest) dest = sezioni.reduce((m, x) => { const b = x.getBoundingClientRect(); const d = y < b.top ? b.top - y : y - b.bottom; return d < m.d ? { x, d } : m; }, { x: sezioni[0], d: Infinity }).x;
      const padre = dest.querySelector('.sez__righe');
      const righe = [...padre.querySelectorAll('.buy:not(.in-volo)')];
      return { padre, prima: righe.find((x) => { const b = x.getBoundingClientRect(); return y < b.top + b.height / 2; }) || null };
    },
    /* la sezione che contiene la riga tenuta non si anima: una trasformazione su di lei sposterebbe la riga dal dito */
    animabili: (el) => [...lista.querySelectorAll('.buy:not(.in-volo), .sez')].filter((e) => !e.contains(el)),
    fine: () => applicaOrdine(lista),
  });
}
/* scorrimento laterale: parte solo se il movimento è soprattutto orizzontale; fino in fondo elimina */
function scorriRiga(riga, ev) {
  const fronte = riga.querySelector('.sw-fronte'); if (!fronte) return;
  const base = riga === rigaAperta ? -LARGO_CESTINO : 0;
  const W = riga.offsetWidth; let dx = base;
  gestoOrizzontale(ev, {
    inizia: () => { fronte.style.transition = 'none'; },
    verticale: () => { if (base) chiudiRigaAperta(); },
    muovi: (mx) => {
      dx = Math.min(0, base + mx);
      fronte.style.transform = 'translateX(' + dx + 'px)';
      riga.classList.toggle('in-fondo', -dx > W * 0.6);
    },
    fine: (modo) => {
      if (modo === null) { if (base) { chiudiRigaAperta(); segnaScorso(riga); } return; }
      segnaScorso(riga);
      fronte.style.transition = 'transform .2s ease';
      if (-dx > W * 0.6) { rigaAperta = null; fronte.style.transform = 'translateX(-100%)'; setTimeout(() => riga.elimina(), 180); }
      else if (-dx > LARGO_CESTINO / 2) { fronte.style.transform = 'translateX(-' + LARGO_CESTINO + 'px)'; riga.classList.add('aperta'); riga.classList.remove('in-fondo'); rigaAperta = riga; }
      else { fronte.style.transform = ''; riga.classList.remove('aperta', 'in-fondo'); if (rigaAperta === riga) rigaAperta = null; }
    },
  });
}
/* toccando altrove o scorrendo la pagina, la riga aperta si richiude */
document.addEventListener('pointerdown', (e) => { if (rigaAperta && !rigaAperta.contains(e.target)) chiudiRigaAperta(); }, true);
window.addEventListener('scroll', () => { if (rigaAperta) chiudiRigaAperta(); }, { passive: true });
/* ---------- alimenti ---------- */
function viewAlimenti() {
  const root = h('div'); const ids = Object.keys(ANAG);
  aggiungi(root, testata('Alimenti', state.alimTab === 'reparti' ? 'Reparti del supermercato, nel loro ordine' : ids.length ? (ids.length === 1 ? '1 alimento' : ids.length + ' alimenti') + ' in anagrafica' : 'Anagrafica vuota'),
    h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Cosa vedere' }, [['alimenti', 'Alimenti'], ['reparti', 'Reparti']].map(([k, l]) =>
      h('button', { type: 'button', role: 'radio', 'data-k': 'alim-tab-' + k, 'aria-checked': String(state.alimTab === k), onclick: () => { state.alimTab = k; render(); } }, l))));
  if (state.alimTab === 'reparti') { aggiungi(root, viewReparti()); return root; }
  const crea = h('button', { type: 'button', class: 'pill pill--wide', 'data-k': 'alim-nuovo', onclick: () => openAlimento(null) }, '+ Nuovo alimento');
  if (!ids.length) {
    aggiungi(root, h('div', { class: 'card info vuoto' }, h('p', { class: 'info__t', text: 'Nessun alimento' }),
      h('p', { class: 'hint', text: 'Puoi crearli a mano, con i valori della tabella nutrizionale e una foto, oppure lasciare che li crei l’importazione del piano.' }),
      h('div', { class: 'acts' }, crea, h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: () => go('importa') }, 'Importa il piano'))));
    return root;
  }
  const cerca = h('input', { class: 'field', type: 'search', value: state.cerca, autocomplete: 'off', placeholder: 'Cerca: nome, marca o reparto', 'aria-label': 'Cerca un alimento', 'data-k': 'cerca' });
  const lista = h('div', { class: 'card' });
  const draw = () => {
    const vis = P.cerca(cerca.value.trim(), ANAG);
    riempi(lista, ...(vis.length ? vis.map((id) => {
      const v = P.valori(ANAG[id]); const ml = P.unitaDi(ANAG[id]).tipo === 'ml';
      return h('button', { type: 'button', class: 'pick alim', onclick: () => openAlimento(id) }, thumb(id),
        h('span', null, ANAG[id].nome, h('small', { text: testoMacro(v, ' · ', ['fibre']) + ', per 100 ' + (ml ? 'ml' : 'g') })),
        h('span', { class: 'alim__r', text: P.repartoDi(ANAG[id].reparto) }));
    }) : [h('p', { class: 'empty empty--0', text: 'Nessun alimento trovato.' })]));
  };
  cerca.addEventListener('input', () => { state.cerca = cerca.value; draw(); });
  draw();
  /* i nomi che non seguono la regola «Nome alimento (Marca)» */
  const daRivedere = proposteNomi().length;
  aggiungi(root, h('div', { class: 'acts' }, crea),
    daRivedere ? h('div', { class: 'card info' }, h('p', { class: 'info__t', text: daRivedere === 1 ? '1 nome da rivedere' : daRivedere + ' nomi da rivedere' }),
      h('p', { class: 'hint', text: 'I nomi seguono la regola «Nome alimento (Marca)». Controlla le proposte e confermale tutte insieme.' }),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--tint', 'data-k': 'rivedi-nomi', onclick: openRivediNomi }, 'Rivedi i nomi'))) : null,
    h('section', { class: 'sect sect--s' }, cerca), h('section', { class: 'sect sect--s' }, lista));
  return root;
}
/* le proposte: [{id, prima, dopo}] per gli alimenti il cui nome cambierebbe con la regola */
/* calcolate una volta per versione dei dati: Alimenti si ridisegna spesso */
function proposteNomi() {
  if (!proposteRicordate) {
    const marche = P.marcheNote(ANAG);
    proposteRicordate = Object.keys(ANAG).map((id) => ({ id, prima: ANAG[id].nome, dopo: P.proponiNome(ANAG[id].nome, marche) }))
      .filter((x) => x.dopo && x.dopo !== x.prima).sort((a, b) => a.prima.localeCompare(b.prima, 'it'));
  }
  return proposteRicordate.map((x) => Object.assign({}, x));
}
/* il nome vecchio resta tra i nomi precedenti: un piano scritto prima lo ritrova */
function conNomePrecedente(a, vecchio, nuovo) {
  if (!vecchio || P.chiaveNome(vecchio) === P.chiaveNome(nuovo)) return a;
  const l = (Array.isArray(a.nomi_precedenti) ? a.nomi_precedenti : []).filter((x) => P.chiaveNome(x) !== P.chiaveNome(vecchio) && P.chiaveNome(x) !== P.chiaveNome(nuovo));
  a.nomi_precedenti = l.concat([vecchio]).slice(-5);
  return a;
}
/* revisione dei nomi: per ognuno la proposta, da correggere o escludere; la nuvola (o l'uscita) le conferma tutte insieme, la X le lascia */
function openRivediNomi() {
  openSheet('Rivedi i nomi', (body) => {
    const voce = pannello(); let sporco = true;
    const righe = proposteNomi().map((p) => ({ ...p, tieni: true, campo: null }));
    const esito = h('p', { class: 'hint', role: 'status' });
    aggiungi(body, h('p', { class: 'hint', text: 'Regola: «Nome alimento (Marca)», per esempio «Yogurt greco bianco 0% (Esselunga)»; senza marca solo il nome. Correggi le proposte, togli la spunta a quelle da lasciare com’erano. Uscendo si salvano; con la X restano i nomi di prima.' }),
      h('p', { class: 'hint', text: 'Pasti, piani e lista della spesa restano collegati: cambia solo il nome.' }));
    const lista = h('div', { class: 'card' });
    for (const r of righe) {
      r.campo = h('input', { class: 'field rn__in', type: 'text', value: r.dopo, autocomplete: 'off', 'aria-label': 'Nuovo nome per «' + r.prima + '»', 'data-k': 'rn-' + r.id });
      const box = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Rinomina «' + r.prima + '»', 'data-k': 'rn-tieni-' + r.id });
      box.addEventListener('change', () => { r.tieni = box.checked; r.campo.disabled = !box.checked; });
      lista.appendChild(h('div', { class: 'rn' }, box, h('div', { class: 'rn__c' }, h('small', { class: 'rn__prima', text: 'Ora: ' + r.prima }), r.campo)));
    }
    aggiungi(body, righe.length ? lista : h('p', { class: 'lead', text: 'Tutti i nomi seguono già la regola.' }), esito);
    voce.sporco = () => sporco && righe.length > 0;
    voce.salva = async (daUscita) => {
      const scelte = righe.filter((r) => r.tieni && r.campo.value.trim() && r.campo.value.trim() !== r.prima);
      const vuoto = righe.find((r) => r.tieni && !r.campo.value.trim());
      if (vuoto) { segnala(esito, 'errore', 'Il nome di «' + vuoto.prima + '» è vuoto: scrivilo o togli la spunta.'); try { vuoto.campo.focus(); } catch (e) { /* niente */ } return false; }
      /* niente due alimenti con lo stesso nome, dopo la revisione */
      const finale = {}; for (const id of Object.keys(ANAG)) finale[id] = ANAG[id].nome;
      for (const r of scelte) finale[r.id] = r.campo.value.trim();
      const visti = {};
      for (const [id, n] of Object.entries(finale)) {
        const k = P.chiaveNome(n);
        if (visti[k]) { segnala(esito, 'errore', 'Due alimenti si chiamerebbero «' + n + '»: correggine uno.'); return false; }
        visti[k] = id;
      }
      const prima = clona(db.alimenti);
      for (const r of scelte) { const a = db.alimenti.alimenti[r.id]; if (!isObj(a)) continue; conNomePrecedente(a, a.nome, r.campo.value.trim()); a.nome = r.campo.value.trim(); }
      if (scelte.length) {
        const err = scriviFile('alimenti.json', db.alimenti, scelte.length === 1 ? 'nome: ' + scelte[0].campo.value.trim() : 'revisione dei nomi: ' + scelte.length);
        if (err) { db.alimenti = prima; segnala(esito, 'errore', 'Non riesco a salvare: ' + err); return false; }
        deriva();
      }
      sporco = false;
      avviso(scelte.length ? (scelte.length === 1 ? '1 nome aggiornato.' : scelte.length + ' nomi aggiornati.') : 'Nessun nome cambiato.');
      if (!daUscita) closeSheet(); else render();
      return true;
    };
    voce.annulla = () => { sporco = false; closeSheet(); };
  });
}
/* ---------- reparti: l'ordine del supermercato, lo stesso della lista della spesa ---------- */
function salvaReparti(nota) { const ok = salvaAlimenti(nota); deriva(); return ok; }
function viewReparti() {
  const out = h('section', { class: 'sect sect--s' });
  const elenco = P.repartiInUso();
  const conta = {}; for (const a of Object.values(ANAG)) { const r = P.repartoDi(a.reparto); conta[r] = (conta[r] || 0) + 1; }
  const lista = h('div', { class: 'card reparti' });
  for (const r of elenco) {
    const n = conta[r] || 0;
    const fronte = h('div', { class: 'rep', 'data-rep': r },
      h('button', { type: 'button', class: 'grip', 'data-k': 'grip-rep-' + r, 'aria-label': 'Sposta il reparto ' + r + '. Trascina, oppure usa le frecce su e giù' }, icon('menu')),
      h('button', { type: 'button', class: 'rep__t', 'data-k': 'rep-' + r, 'aria-label': r === 'Altro' ? r + ': c’è sempre' : 'Rinomina ' + r, onclick: () => (r === 'Altro' ? avviso('«Altro» c’è sempre: non si rinomina e non si elimina.') : openReparto(r)) },
        h('span', null, h('b', { text: r }), h('small', { text: (n === 1 ? '1 alimento' : n + ' alimenti') + (r === 'Altro' ? ' · c’è sempre' : '') })), r === 'Altro' ? null : icon('chev')));
    aggiungi(lista, r === 'Altro' ? h('div', { class: 'sw sw--fisso' }, fronte) : rigaScorrevole(fronte, 'Elimina il reparto «' + r + '»', () => eliminaRepartoConAnnulla(r)));
  }
  gestiReparti(lista);
  const input = h('input', { class: 'field', type: 'text', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Nuovo reparto: pane, surgelati…', 'aria-label': 'Nome del nuovo reparto', 'data-k': 'rep-nuovo' });
  const msg = h('p', { class: 'hint', role: 'status' });
  const nuovo = () => {
    try { db.alimenti = P.aggiungiReparto(db.alimenti, input.value); salvaReparti('reparto nuovo: ' + input.value.trim()); render(); }
    catch (e) { segnala(msg, 'errore', e.message); }
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nuovo(); } });
  aggiungi(out, lista,
    h('p', { class: 'hint', text: 'Trascina con la maniglia per metterli nell’ordine in cui li trovi al supermercato: la lista della spesa segue lo stesso ordine. Tocca un reparto per rinominarlo; fai scorrere verso sinistra per eliminarlo.' }),
    h('p', { class: 'sub', text: 'Aggiungi un reparto' }), h('div', { class: 'addrow' }, input, h('button', { type: 'button', class: 'pill pill--tint', onclick: nuovo }, 'Aggiungi')), msg);
  return out;
}
function eliminaRepartoConAnnulla(r) {
  const primaA = clona(db.alimenti); const primaS = clona(db.spesa);
  let x; try { x = P.eliminaReparto(db.alimenti, db.spesa, r); } catch (e) { avviso(e.message); return; }
  db.alimenti = x.alimenti; db.spesa = x.spesa; salvaReparti('reparto tolto: ' + r); salvaSpesa('reparto tolto: ' + r); render();
  avviso('«' + r + '» eliminato' + (x.spostati ? ': ' + (x.spostati === 1 ? '1 alimento è passato' : x.spostati + ' alimenti sono passati') + ' in «Altro»' : '') + '.', { etichetta: 'Annulla', fn: () => {
    db.alimenti = primaA; db.spesa = primaS; salvaReparti('reparto rimesso: ' + r); salvaSpesa('reparto rimesso: ' + r); render();
  } });
}
function openReparto(r) {
  openSheet('Reparto', (body) => {
    const voce = pannello(); let sporco = false;
    const input = h('input', { class: 'field', type: 'text', value: r, autocomplete: 'off', 'aria-label': 'Nome del reparto', 'data-k': 'rep-nome' });
    const msg = h('p', { class: 'hint', role: 'status' });
    input.addEventListener('input', () => { const s0 = sporco; sporco = input.value.trim() !== r; if (s0 !== sporco) segnaModifica(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); salvaPannello(); } });
    voce.sporco = () => sporco;
    voce.salva = async (daUscita) => {
      const nuovo = input.value.trim(); if (nuovo === r) { sporco = false; return true; }
      try {
        const x = P.rinominaReparto(db.alimenti, db.spesa, r, nuovo); db.alimenti = x.alimenti; db.spesa = x.spesa;
        if (!(salvaReparti('reparto: ' + r + ' → ' + nuovo) & salvaSpesa('reparto: ' + r + ' → ' + nuovo))) { segnala(msg, 'errore', 'Non riesco a salvare sul telefono: la memoria è piena.'); return false; }
        sporco = false; avviso('Reparto rinominato: «' + nuovo + '».');
        if (!daUscita) tornaIndietro();
        return true;
      } catch (e) { segnala(msg, 'errore', e.message); return false; }
    };
    voce.elimina = async () => {
      if (!(await confermaEliminazione('il reparto «' + r + '»', 'I suoi alimenti e le sue righe della spesa passano in «Altro». Subito dopo puoi ancora annullare.'))) return;
      sporco = false; closeSheet(); eliminaRepartoConAnnulla(r);
    };
    voce.etichettaElimina = 'Elimina il reparto «' + r + '»';
    aggiungi(body, input, msg, h('p', { class: 'hint', text: 'Il nome cambia anche negli alimenti di questo reparto e nella lista della spesa.' }));
  });
}
/* riordinare i reparti: la stessa maniglia della spesa, su un elenco semplice */
function ordineReparti(lista) {
  const nuovo = [...lista.querySelectorAll('[data-rep]')].map((e) => e.dataset.rep);
  if (JSON.stringify(nuovo) === JSON.stringify(P.repartiInUso())) return;
  db.alimenti.reparti = nuovo; salvaReparti('ordine dei reparti');
}
function gestiReparti(lista) {
  /* in fase di cattura, così dalla maniglia non parte lo scorrimento laterale della riga */
  lista.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const g = ev.target.closest('.grip'); if (!g) return;
    chiudiRigaAperta(); ev.stopPropagation(); ev.preventDefault();
    trascinaElemento(g, ev, g.closest('.sw'), lista, {
      dove: (y) => ({ padre: lista, prima: [...lista.querySelectorAll('.sw:not(.in-volo)')].find((x) => { const b = x.getBoundingClientRect(); return y < b.top + b.height / 2; }) || null }),
      animabili: (el) => [...lista.querySelectorAll('.sw')].filter((x) => x !== el),
      fine: () => ordineReparti(lista),
    });
  }, true);
  riordinaConFrecce(lista, (g, su) => {
    const el = g.closest('.sw'); const vicino = su ? el.previousElementSibling : el.nextElementSibling;
    if (!vicino) return false;
    if (su) lista.insertBefore(el, vicino); else lista.insertBefore(vicino, el);
    return true;
  }, () => ordineReparti(lista));
}
/* quante volte un alimento compare nelle giornate salvate, alternative comprese */
function usatoIn(id) {
  let n = 0;
  for (const m of Object.values(db.mesi)) for (const day of Object.values(m.giornate)) {
    for (const pasto of Object.values(isObj(day) && isObj(day.pasti) ? day.pasti : {})) {
      if (!isObj(pasto)) continue;
      if (voci(pasto).some(({ e }) => e.cibo === id)) n++;
      for (const [, a] of alternativeDi(pasto)) if (voci(a).some(({ e }) => e.cibo === id)) n++;
    }
  }
  return n;
}
/* ---------- foto degli alimenti: un solo codice per scegliere, preparare e salvare, ovunque ---------- */
/* L'iPhone a volte consegna il file qualche secondo dopo la scelta (foto grandi o su iCloud): attesa() è la promessa
   che finisce quando la foto è pronta, la scelta è annullata, o dopo il ritorno alla pagina non arriva niente per 8 secondi */
function sceltaFoto({ pronta, errore, stato }) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
  let attesa = null, fineAttesa = null, inLettura = false;
  const chiudi = () => { if (fineAttesa) { const f = fineAttesa; fineAttesa = null; attesa = null; f(); } stato(null); };
  const scegli = () => {
    if (!attesa) {
      attesa = new Promise((ok) => { fineAttesa = ok; });
      stato('Aspetto la foto…');
      const alRitorno = () => { window.removeEventListener('focus', alRitorno); setTimeout(() => { if (fineAttesa && !inLettura) { annotaFoto({ esito: 'nessun file dopo la scelta' }); chiudi(); } }, 8000); };
      window.addEventListener('focus', alRitorno);
    }
    input.click();
  };
  input.addEventListener('cancel', () => { if (!inLettura) { annotaFoto({ esito: 'scelta annullata' }); chiudi(); } });
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0]; input.value = '';
    if (!f) { chiudi(); return; }
    if (!attesa) attesa = new Promise((ok) => { fineAttesa = ok; });
    inLettura = true; stato('Preparo la foto…');
    try { const r = await fotoDaFile(f); if (r.dati) await pronta(r.dati); else errore(r.errore); }
    catch (e) { errore('Non riesco a preparare la foto: ' + ((e && e.message) || 'errore sconosciuto') + '.'); }
    inLettura = false; chiudi();
  });
  return { input, scegli, attesa: () => attesa };
}
/* l'unico modo di salvare (o togliere, con dati null) la foto di un alimento: scrive, rilegge per controllare, annota.
   Restituisce l'errore, o '' */
function salvaFotoAlimento(id, dati, nota) {
  if (dati) {
    const err = scriviFile('foto/' + id + '.json', { schema: 2, immagine: dati, da: 'telefono' }, 'foto');
    const letta = arch.leggi('foto/' + id + '.json');
    if (err || !(isObj(letta) && letta.immagine === dati)) { const m = err || 'foto non ritrovata dopo il salvataggio'; annotaFoto({ esito: 'salvataggio non riuscito', nota: m }); return m; }
    db.foto[id] = dati; annotaFoto({ esito: 'salvata', nota: nota || id });
  } else if (db.foto[id]) { salvaFile('foto/' + id + '.json', { schema: 2, immagine: null }, 'foto'); delete db.foto[id]; }
  /* la foto scelta (o tolta) sostituisce il link arrivato con il piano */
  const a = db.alimenti.alimenti[id];
  if (isObj(a) && a.foto) { delete a.foto; salvaAlimenti('foto: ' + (a.nome || id)); deriva(); }
  return '';
}
/* lettura dell'etichetta: Tesseract.js, ospitato nella cartella ocr dell'app, lavora sul telefono */
let tesseractPronto = null;
function caricaTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPronto) return tesseractPronto;
  tesseractPronto = new Promise((ok, ko) => {
    const sc = document.createElement('script'); sc.src = 'ocr/tesseract.min.js';
    sc.onload = () => (window.Tesseract ? ok(window.Tesseract) : ko(new Error('Il lettore dell’etichetta non è partito.')));
    sc.onerror = () => { tesseractPronto = null; sc.remove(); ko(new Error('Non riesco a scaricare il lettore dell’etichetta: la prima volta serve la rete.')); };
    document.head.append(sc);
  });
  return tesseractPronto;
}
/* la foto ridotta a un lato di 2000 punti: basta per leggere e non consuma troppa memoria */
async function fotoPerLettura(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await caricaImmagine(url, false, 30000);
    const w = img.naturalWidth; const hh = img.naturalHeight; const f = Math.min(1, 2000 / Math.max(w, hh));
    const c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(hh * f);
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function leggiFotoEtichetta(file, progresso) {
  const T = await caricaTesseract();
  const base = new URL('ocr/', location.href).href;
  const img = await fotoPerLettura(file);
  const worker = await T.createWorker('ita', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, workerBlobURL: false, gzip: true,
    logger: (m) => { if (m && typeof m.progress === 'number') progresso(m.status, m.progress); } });
  try {
    const { data } = await worker.recognize(img, {}, { text: true, blocks: true });
    /* i numeri letti con poca sicurezza diventano «da controllare» */
    const dubbi = new Set();
    for (const b of data.blocks || []) for (const pa of b.paragraphs || []) for (const li of pa.lines || []) for (const w of li.words || []) {
      if (w.confidence < 60) for (const n of String(w.text).match(/\d+(?:[.,]\d+)?/g) || []) dubbi.add(n.replace(',', '.'));
    }
    return { testo: data.text || '', dubbi };
  } finally { worker.terminate(); img.width = 0; img.height = 0; /* libera la memoria della foto grande */ }
}
const VALORI_LETTI = P.NOMI_MACRO;

/* il pannello dell'alimento, uguale ovunque: la foto in alto (toccandola si aggiunge o si cambia), la quantità se viene
   da un pasto, cosa comprare se viene dalla spesa, e la scheda in anagrafica, già modificabile.
   opts.pasto = {k, mealId, eid}; opts.riga = id della riga della spesa; per un alimento nuovo opts.nome e opts.poi(id, naviga) */
function openAlimento(id, opts) {
  opts = opts || {};
  const nuovo = !id;
  if (!nuovo && !ANAG[id] && !opts.pasto) return;
  openSheet(nuovo ? 'Nuovo alimento' : nomeDi(id), (body) => {
    const cambia = () => { if (!sporco) { sporco = true; segnaModifica(); } };
    const voce = pannello();
    let sporco = false;
    /* la quantità nel pasto: si salva subito, senza la nuvola */
    const qBox = h('div', { class: 'cibo__q' });
    const pasto = opts.pasto;
    const drawQ = () => {
      if (!pasto) return;
      const k = pasto.k; const m = getDay(k).pasti[pasto.mealId]; const en = isObj(m) && isObj(m.alimenti) ? m.alimenti[pasto.eid] : null;
      if (!isObj(en)) { riempi(qBox, h('p', { class: 'hint', text: 'Questo alimento non è più nel pasto.' })); return; }
      const f = cibo(en.cibo); const st = P.passoDi(f); const porz = +f.porzione_g || 100; const u = P.unitaDi(f);
      const num = h('input', { class: 'amount__in', type: 'text', inputmode: 'decimal', enterkeyhint: 'done', autocomplete: 'off', 'data-k': 'edit-num', 'aria-label': 'Quantità in ' + P.siglaUnita(f, 2) });
      const sigla = h('span', { class: 'amount__u' });
      const nota = h('p', { class: 'amount__nota' });
      const impact = h('div', { class: 'impact', role: 'status' });
      const paint = (scrivi) => {
        const n = P.inUnita(f, en.g);
        if (scrivi !== false) num.value = numeroTesto(n);
        sigla.textContent = P.siglaUnita(f, n);
        const q = P.quantitaParti(f, en.g); nota.textContent = u.tipo === 'pezzo' ? (q.nota ? fmt0(en.g) + ' g, ' + q.nota : fmt0(en.g) + ' g') : '';
        const v = scaleVoce(en); const { tot, iv } = statusOf(k);
        riempi(impact, macroRiga(v), h('div', { class: 'impact__g', text: 'Giornata: ' + fmt0(tot.kcal) + ' kcal (obiettivo ' + ivTxt(MK.kcal, iv.kcal) + '), proteine ' + fmt0(tot.proteine) + ' g (' + ivTxt(MK.proteine, iv.proteine) + ')' }));
      };
      const set = (g, scrivi) => { en.g = arrotondaG(g); paint(scrivi); salvaLento(k); };
      num.addEventListener('input', () => { const n = leggiNumero(num.value); if (qtaValida(n)) set(P.daUnita(f, n), false); });
      num.addEventListener('blur', () => paint());
      num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); num.blur(); } });
      const scorciatoie = [['Mezza porzione', porz * 0.5], ['1 porzione', porz], ['1 e mezza', porz * 1.5], ['2 porzioni', porz * 2]];
      if (+f.confezione_g > 0) scorciatoie.push(['1 confezione', +f.confezione_g]);
      riempi(qBox,
        h('p', { class: 'sub', text: 'Quantità ' + toMeal(pasto.mealId, m) }),
        h('div', { class: 'amount' },
          h('button', { type: 'button', 'data-k': 'edit-meno', 'aria-label': 'Meno: ' + unPasso(f), onclick: () => set(en.g - st) }, icon('minus')),
          h('label', { class: 'amount__n' }, num, sigla),
          h('button', { type: 'button', 'data-k': 'edit-piu', 'aria-label': 'Più: ' + unPasso(f), onclick: () => set(en.g + st) }, icon('plus'))),
        nota,
        h('div', { class: 'acts' }, scorciatoie.map(([label, g]) => h('button', { type: 'button', class: 'pill pill--plain', onclick: () => set(g) }, label))),
        impact,
        sceltaRicetta(k, pasto.mealId, m, en),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--plain pill--wide', 'data-k': 'edit-togli', onclick: async () => {
          /* le modifiche alla scheda dell'alimento si salvano prima, come uscendo: se non si può, la scheda resta aperta */
          if (!(await lasciaPannello(voce))) return;
          delete m.alimenti[pasto.eid]; salvaGiorno(k); avviso('«' + nomeDi(en.cibo) + '» tolto dal pasto.'); tornaIndietro();
        } }, 'Togli dal pasto')));
      paint();
    };
    const a = nuovo ? { nome: opts.nome || '', per_100g: {}, porzione_g: 100, reparto: 'Altro', fonte: 'manuale' } : ANAG[id];
    if (!a) {
      /* alimento non più in anagrafica: resta solo la quantità */
      aggiungi(body, h('p', { class: 'hint', text: 'Questo alimento non è più in anagrafica: puoi solo cambiarne la quantità o toglierlo dal pasto.' }), qBox);
      drawQ(); return;
    }
    const bozza = clona(a); if (!isObj(bozza.per_100g)) bozza.per_100g = {};
    let incerti = new Set(); /* i valori letti dall'etichetta da controllare */
    const u0 = P.unitaDi(a);
    let tipo = u0.tipo; const pezzo = { singolare: u0.singolare || '', plurale: u0.plurale || '', peso: u0.peso || 0 };
    const nome = h('input', { class: 'field', type: 'text', value: bozza.nome, autocomplete: 'off', autocapitalize: 'sentences', placeholder: 'Per esempio: Skyr bianco Müller', 'aria-label': 'Nome' });
    const esito = h('p', { class: 'hint', role: 'status' });
    const campo = (label, val, set, unit, k) => h('label', { class: 'stima__r' }, h('span', { text: label }), numeroField(val, label, set), h('span', { text: unit, 'data-k': k || null }));

    /* unità di misura */
    const unitaBox = h('div');
    const valoriTit = h('p', { class: 'sub' }); const valoriBox = h('div', { class: 'card stima' });
    const porzBox = h('div');
    const inPezzi = () => tipo === 'pezzo' && pezzo.peso > 0;
    const nomeU = (n) => (tipo === 'ml' ? 'ml' : inPezzi() ? (n === 1 ? pezzo.singolare || 'pezzo' : pezzo.plurale || pezzo.singolare || 'pezzi') : 'g');
    const drawValori = () => {
      valoriTit.textContent = 'Valori per 100 ' + (tipo === 'ml' ? 'ml' : 'g');
      riempi(valoriBox, MACROS.map((x) => {
        const inc = incerti.has(x.key);
        return h('label', { class: 'stima__r' + (inc ? ' stima__r--incerto' : '') },
          h('span', { class: 'stima__k' }, macroTag(x), inc ? h('small', { class: 'incerto' }, icon('triangle-alert'), 'Da controllare') : null),
          numeroField(bozza.per_100g[x.key], x.name + ' per 100 ' + (tipo === 'ml' ? 'ml' : 'g'), (v) => { bozza.per_100g[x.key] = v == null ? 0 : Math.max(0, v); if (incerti.delete(x.key)) drawValori(); }),
          h('span', { text: x.key === 'kcal' ? 'kcal' : 'g' }));
      }));
    };
    const drawPorz = () => {
      const mostra = (g) => (finito(+g) && g > 0 ? (inPezzi() ? Math.round(g / pezzo.peso * 100) / 100 : g) : null);
      const daCampo = (v) => (inPezzi() ? v * pezzo.peso : v);
      riempi(porzBox,
        h('div', { class: 'card stima' }, campo('Porzione', mostra(bozza.porzione_g), (v) => { bozza.porzione_g = v && v > 0 ? daCampo(v) : 100; drawPorz(); }, nomeU(mostra(bozza.porzione_g)), 'unita-porz')),
        h('p', { class: 'hint', text: 'Quanto ne aggiungi di solito in un pasto. È la quantità che entra con il + e con «1 porzione».' }),
        h('div', { class: 'card stima stima--dopo' }, campo('Confezione', mostra(bozza.confezione_g), (v) => { if (v && v > 0) bozza.confezione_g = daCampo(v); else delete bozza.confezione_g; drawPorz(); }, nomeU(mostra(bozza.confezione_g)), 'unita-conf')),
        h('p', { class: 'hint', text: 'Quanto ne compri: per esempio un vasetto da 500 g o una confezione da 6 uova. Serve alla lista della spesa per contare le confezioni.' }),
        tipo === 'pezzo' && !inPezzi() ? h('p', { class: 'hint', text: 'Scrivi il peso di un pezzo: poi porzione e confezione si contano in pezzi.' }) : null);
    };
    const drawUnita = () => {
      const pz = tipo === 'pezzo';
      const sing = h('input', { class: 'field', type: 'text', value: pezzo.singolare, autocomplete: 'off', autocapitalize: 'off', placeholder: 'uovo', 'aria-label': 'Nome di un pezzo, al singolare' });
      const plur = h('input', { class: 'field', type: 'text', value: pezzo.plurale, autocomplete: 'off', autocapitalize: 'off', placeholder: 'uova', 'aria-label': 'Nome dei pezzi, al plurale' });
      sing.addEventListener('change', () => { pezzo.singolare = sing.value.trim(); drawPorz(); });
      plur.addEventListener('change', () => { pezzo.plurale = plur.value.trim(); drawPorz(); });
      riempi(unitaBox,
        h('div', { class: 'seg seg--0', role: 'radiogroup', 'aria-label': 'Unità di misura' }, [['g', 'Grammi'], ['ml', 'Millilitri'], ['pezzo', 'A pezzi']].map(([k, l]) =>
          h('button', { type: 'button', role: 'radio', 'aria-checked': String(tipo === k), 'data-k': 'unita-' + k, onclick: () => { tipo = k; cambia(); drawUnita(); drawValori(); drawPorz(); } }, l))),
        pz ? h('div', { class: 'pezzo' },
          h('label', { class: 'pezzo__c' }, h('span', { text: 'Singolare' }), sing),
          h('label', { class: 'pezzo__c' }, h('span', { text: 'Plurale' }), plur),
          h('div', { class: 'card stima pezzo__peso' }, campo('Peso di un pezzo', pezzo.peso || null, (v) => {
            /* cambiando il peso, porzione e confezione restano lo stesso numero di pezzi */
            const vecchio = pezzo.peso; pezzo.peso = v && v > 0 ? v : 0;
            if (vecchio > 0 && pezzo.peso > 0) { bozza.porzione_g = bozza.porzione_g / vecchio * pezzo.peso; if (bozza.confezione_g) bozza.confezione_g = bozza.confezione_g / vecchio * pezzo.peso; }
            drawPorz();
          }, 'g'))) : null,
        h('p', { class: 'hint', text: tipo === 'ml' ? 'Per i liquidi: valori per 100 ml, quantità in ml.' : pz ? 'Per esempio uovo e uova da 55 g, vasetto e vasetti da 150 g, fetta e fette da 25 g.' : 'Quantità in grammi.' }));
    };

    /* lettura dell'etichetta, solo per un alimento nuovo */
    const ocrBox = h('div', { class: 'card info ocr' });
    const ocrIn = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const applicaLettura = (testo, dubbi) => {
      const r = P.leggiEtichetta(testo, dubbi);
      if (!r.riuscita) return r;
      for (const k of P.MACRO) if (r.valori[k] != null) bozza.per_100g[k] = r.valori[k]; else delete bozza.per_100g[k];
      incerti = new Set(r.incerti); cambia();
      if (r.per === 'ml' && tipo === 'g') tipo = 'ml';
      drawUnita(); drawValori(); drawPorz();
      return r;
    };
    const drawOcr = (stato, extra) => {
      const incolla = () => {
        const area = h('textarea', { class: 'field area area--s', rows: '6', spellcheck: 'false', 'aria-label': 'Testo della tabella nutrizionale', placeholder: 'Energia 1569 kJ / 375 kcal\nGrassi 8,4 g…' });
        const msg = h('p', { class: 'hint', role: 'status' });
        return [h('p', { class: 'hint', text: 'Con Testo attivo: apri la foto dell’etichetta in Foto, tieni premuto sul testo della tabella, scegli «Seleziona tutto» e poi «Copia». Incollalo qui.' }),
          area, msg,
          h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--tint', 'data-k': 'ocr-incolla', onclick: () => {
            const r = applicaLettura(area.value, []);
            if (r.riuscita) drawOcr('fatto', r); else segnala(msg, 'errore', 'Non trovo i valori in questo testo: controlla di aver copiato la tabella, o scrivili a mano.');
          } }, 'Leggi il testo incollato'))];
      };
      if (stato === 'lavoro') riempi(ocrBox, h('p', { class: 'info__t info__t--ico' }, icon('scan-text'), 'Leggo l’etichetta…'), h('p', { class: 'hint', role: 'status', text: extra || 'La prima volta scarico il lettore, circa 5 MB.' }));
      else if (stato === 'fatto') riempi(ocrBox, h('p', { class: 'info__t info__t--ico' }, icon('circle-check'), 'Valori letti: controllali'),
        h('p', { class: 'hint', text: extra.incerti.length ? 'Quelli con il triangolo sono incerti: ' + extra.incerti.map((k) => VALORI_LETTI[k]).join(', ') + '. Correggili, oppure conferma se sono giusti.' : 'Ho trovato tutti i valori per 100 ' + (extra.per === 'ml' ? 'ml' : 'g') + '. Confrontali con l’etichetta.' }),
        h('div', { class: 'acts' }, extra.incerti.length ? h('button', { type: 'button', class: 'pill pill--tint', 'data-k': 'ocr-giusti', onclick: () => { incerti.clear(); drawValori(); drawOcr('fatto', Object.assign({}, extra, { incerti: [] })); } }, 'Sono giusti') : null,
          h('button', { type: 'button', class: 'pill pill--plain', onclick: () => ocrIn.click() }, icon('camera'), 'Rileggi')));
      else if (stato === 'errore') riempi(ocrBox, h('p', { class: 'info__t info__t--ico info__t--rosso' }, icon('triangle-alert'), 'Non sono riuscito a leggere l’etichetta'),
        h('p', { class: 'hint', text: extra }), incolla(),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--plain', onclick: () => ocrIn.click() }, icon('camera'), 'Riprova con un’altra foto')));
      else if (stato === 'incolla') riempi(ocrBox, h('p', { class: 'info__t info__t--ico' }, icon('clipboard-paste'), 'Incolla il testo dell’etichetta'), incolla());
      else riempi(ocrBox, h('p', { class: 'info__t info__t--ico' }, icon('scan-text'), 'Leggi dall’etichetta'),
        h('p', { class: 'hint', text: 'Fotografa la tabella nutrizionale: il telefono legge i valori per 100 g, senza mandare la foto da nessuna parte.' }),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--tint', 'data-k': 'ocr-foto', onclick: () => ocrIn.click() }, icon('camera'), 'Fotografa l’etichetta'),
          h('button', { type: 'button', class: 'pill pill--plain', 'data-k': 'ocr-testo', onclick: () => drawOcr('incolla') }, 'Incolla il testo')));
    };
    ocrIn.addEventListener('change', async () => {
      const f = ocrIn.files && ocrIn.files[0]; ocrIn.value = '';
      if (!f) return;
      drawOcr('lavoro');
      const fasi = { 'loading tesseract core': 'Scarico il lettore', 'initializing tesseract': 'Preparo il lettore', 'loading language traineddata': 'Scarico l’italiano', 'initializing api': 'Preparo il lettore', 'recognizing text': 'Leggo il testo' };
      try {
        const r = await leggiFotoEtichetta(f, (st, pr) => { const t = ocrBox.querySelector('[role="status"]'); if (t) t.textContent = (fasi[st] || 'Leggo') + '… ' + Math.round(pr * 100) + '%'; });
        const v = applicaLettura(r.testo, r.dubbi);
        if (v.riuscita) drawOcr('fatto', v);
        else drawOcr('errore', 'Nella foto trovo ' + (v.trovati ? 'solo ' + v.trovati + (v.trovati === 1 ? ' valore' : ' valori') : 'nessun valore') + '. Prova con una foto più vicina e dritta, con buona luce, oppure incolla il testo copiato con Testo attivo.');
      } catch (e) {
        drawOcr('errore', (e && e.message) || 'Lettura non riuscita.');
      }
    });

    /* foto in alto: toccandola si sceglie. Per un alimento in anagrafica si salva subito; per uno nuovo con «Crea» */
    let fotoNuova; let fotoStato = null;
    /* il pannello è ancora quello aperto? Dopo un'attesa (la foto che arriva) può essere stato chiuso o annullato */
    const vivo = () => sheetAperto && body.isConnected;
    const fotoBox = h('div', { class: 'cibo__foto' });
    const fotoMsg = h('p', { class: 'hint cibo__msg', role: 'status' });
    const nomeFoto = () => (nome.value.trim() || a.nome || '?');
    const haFoto = () => (nuovo ? !!fotoNuova : !!(db.foto[id] || (ANAG[id] && ANAG[id].foto)));
    const scelta = sceltaFoto({
      stato: (t) => { fotoStato = t; drawFoto(); },
      errore: (m) => segnala(fotoMsg, 'errore', m),
      pronta: async (dati) => {
        if (nuovo) { if (!vivo()) return; fotoNuova = dati; cambia(); segnala(fotoMsg, 'ok', ''); drawFoto(); return; }
        if (!ANAG[id]) { annotaFoto({ esito: 'alimento eliminato prima che la foto fosse pronta', nota: id }); return; }
        const err = salvaFotoAlimento(id, dati, nomeFoto());
        if (err) { segnala(fotoMsg, 'errore', 'La foto non si è salvata: ' + err + '. Riprova.'); return; }
        delete bozza.foto; segnala(fotoMsg, 'ok', ''); drawFoto(); avviso('Foto di «' + nomeFoto() + '» salvata.'); render();
      } });
    const drawFoto = () => {
      const lettera = letteraDi(nomeFoto());
      const vis = nuovo ? (fotoNuova ? h('img', { class: 'th th--foto', src: fotoNuova, alt: '' }) : h('span', { class: 'th th--ini th--foto', 'aria-hidden': 'true', text: lettera })) : thumb(id, 'th--foto');
      riempi(fotoBox,
        h('button', { type: 'button', class: 'cibo__fotobtn', 'data-k': 'alim-foto', 'aria-busy': fotoStato ? 'true' : null, 'aria-label': (haFoto() ? 'Cambia la foto di ' : 'Aggiungi una foto a ') + nomeFoto(), onclick: scelta.scegli },
          vis, h('span', { class: 'cibo__fotoico', 'aria-hidden': 'true' }, icon('camera'))),
        fotoStato ? h('p', { class: 'hint', text: fotoStato })
          : haFoto() ? h('button', { type: 'button', class: 'textbtn textbtn--sm', 'data-k': 'alim-togli-foto', onclick: () => {
            if (nuovo) { fotoNuova = undefined; drawFoto(); return; }
            salvaFotoAlimento(id, null); delete bozza.foto; drawFoto(); avviso('Foto tolta.'); render();
          } }, 'Togli la foto')
          : h('p', { class: 'hint', text: 'Tocca il riquadro per aggiungere una foto.' }),
        fotoMsg);
    };
    nome.addEventListener('input', () => { bozza.nome = nome.value; if (!haFoto()) drawFoto(); });
    drawFoto(); drawUnita(); drawValori(); drawPorz(); drawQ();
    if (nuovo) drawOcr();
    /* dalla spesa: cosa comprare e quando */
    const rr = opts.riga && db.spesa && db.spesa.righe[opts.riga];
    const rigaBox = isObj(rr) ? (() => { const v = P.vistaRiga(rr, ANAG); return h('div', { class: 'card spinfo' }, h('p', { class: 'spinfo__t', text: v.titolo }), v.sotto ? h('p', { class: 'spinfo__s', text: v.sotto }) : null, rr.fatta ? h('p', { class: 'spinfo__s', text: 'Già preso' }) : null); })() : null;
    const rep = h('select', { class: 'field', 'aria-label': 'Reparto' }, P.repartiInUso().map((r) => h('option', { value: r, selected: P.repartoDi(bozza.reparto) === r ? true : null }, r)));
    /* per un alimento nuovo il reparto si propone dal nome, e segue il nome mentre lo scrivi finché non lo scegli tu */
    const repNota = h('p', { class: 'hint', text: 'I reparti si cambiano in Alimenti → Reparti.' });
    if (nuovo) {
      let repScelto = false;
      const proponi = () => { if (!repScelto) rep.value = P.proponiReparto(nome.value, ANAG); };
      rep.addEventListener('change', () => { repScelto = true; repNota.textContent = 'I reparti si cambiano in Alimenti → Reparti.'; });
      nome.addEventListener('input', proponi);
      proponi();
      repNota.textContent = 'Proposto in base al nome: puoi sceglierne un altro. I reparti si cambiano in Alimenti → Reparti.';
    }
    const usi = nuovo ? 0 : usatoIn(id);
    const info = nuovo ? 'Scrivi i valori della tabella nutrizionale, oppure leggili dall’etichetta.'
      : (bozza.fonte === 'importazione' ? 'Arrivato con un piano importato. ' : bozza.fonte === 'manuale' ? 'Creato a mano. ' : '') + (usi ? 'Usato in ' + (usi === 1 ? '1 pasto' : usi + ' pasti') + '.' : 'Non ancora usato.')
        + ' Se cambi i valori, i pasti già mangiati e i giorni passati restano com’erano.';
    /* il cestino in alto: con una conferma; un alimento usato nei pasti non si elimina */
    const elimina = async () => {
      if (usi) { avviso('«' + a.nome + '» non si può eliminare: è usato in ' + (usi === 1 ? '1 pasto' : usi + ' pasti') + '.'); return; }
      if (!(await confermaEliminazione('«' + a.nome + '»', 'Sparisce dall’anagrafica, con la sua foto. Non si può annullare.'))) return;
      delete db.alimenti.alimenti[id]; salvaAlimenti('alimento tolto: ' + a.nome);
      if (db.foto[id]) { salvaFile('foto/' + id + '.json', { schema: 2, immagine: null }, 'foto'); delete db.foto[id]; }
      deriva(); avviso('«' + a.nome + '» eliminato dall’anagrafica.'); sporco = false; tornaIndietro();
    };
    let salvando = false;
    /* salva la scheda. daUscita = uscendo (indietro, chiudi, trascinamento): salva e basta, l'uscita la fa chi ha chiamato.
       Un alimento nuovo senza nome, uscendo, non si crea */
    const salvaScheda = async (daUscita) => {
      if (daUscita && nuovo && !nome.value.trim()) { sporco = false; return true; }
      if (salvando) return false;
      salvando = true;
      const errore = (t, campo) => erroreScheda(esito, t, campo);
      try {
        /* per un alimento nuovo la foto si salva con lui: se sta arrivando o si sta preparando, la aspetto */
        if (nuovo && scelta.attesa()) {
          segnala(esito, 'ok', 'Aspetto la foto…');
          const arrivata = await Promise.race([scelta.attesa().then(() => true), new Promise((ok) => setTimeout(() => ok(false), 60000))]);
          if (!vivo()) return false;
          if (!arrivata) return errore('La foto non è arrivata: toccala di nuovo, oppure salva senza e aggiungila dopo.');
          segnala(esito, 'ok', '');
        }
        const n = nome.value.trim();
        if (!n) return errore('Scrivi il nome dell’alimento.', nome);
        const doppio = Object.keys(ANAG).find((x) => x !== id && P.chiaveNome(ANAG[x].nome) === P.chiaveNome(n));
        if (doppio) return errore('C’è già «' + ANAG[doppio].nome + '» in anagrafica.');
        if (tipo === 'pezzo' && !(pezzo.singolare && pezzo.peso > 0)) return errore('Per un alimento a pezzi scrivi il nome di un pezzo e il suo peso.');
        for (const x of MACROS) bozza.per_100g[x.key] = +bozza.per_100g[x.key] || 0;
        bozza.nome = n; bozza.reparto = rep.value;
        if (tipo === 'ml') bozza.unita = 'ml';
        else if (tipo === 'pezzo') bozza.unita = { singolare: pezzo.singolare, plurale: pezzo.plurale || pezzo.singolare, peso_g: pezzo.peso };
        else delete bozza.unita;
        bozza.porzione_g = Math.round((+bozza.porzione_g || 100) * 10) / 10;
        if (bozza.confezione_g) bozza.confezione_g = Math.round(bozza.confezione_g * 10) / 10;
        const dest = id || P.idDaNome(n, new Set(Object.keys(db.alimenti.alimenti)));
        /* prima la foto: se non si salva, non salvo nemmeno l'alimento e lo dico */
        if (nuovo && fotoNuova) {
          const err = salvaFotoAlimento(dest, fotoNuova, n);
          if (err) return errore('La foto non si è salvata: ' + err + '. L’alimento non è stato salvato.');
          delete bozza.foto;
        }
        const vecchio = db.alimenti.alimenti[dest];
        if (vecchio && isObj(vecchio)) { if (db.alimenti.alimenti[dest].foto === undefined) delete bozza.foto; }
        /* modifiche non retroattive: i pasti mangiati e i giorni passati tengono i valori di prima */
        if (vecchio && !P.valoriUguali(vecchio.per_100g, bozza.per_100g) && !bloccaValoriVecchi(dest, vecchio.per_100g, n)) return errore('Non riesco a salvare i valori di prima nei giorni passati: l’alimento non è stato cambiato.');
        if (vecchio && vecchio.nome !== n) conNomePrecedente(bozza, vecchio.nome, n);
        db.alimenti.alimenti[dest] = bozza;
        const errA = scriviFile('alimenti.json', db.alimenti, (nuovo ? 'alimento nuovo ' : 'alimento ') + n);
        if (errA) { if (vecchio) db.alimenti.alimenti[dest] = vecchio; else delete db.alimenti.alimenti[dest]; return errore('Non riesco a salvare: ' + errA); }
        deriva(); sporco = false;
        segnala(esito, 'ok', '');
        if (nuovo) {
          if (opts.poi) { opts.poi(dest, !daUscita); return true; }
          avviso('«' + n + '» aggiunto all’anagrafica.');
          /* con la nuvola resti sul nuovo alimento, ormai in anagrafica */
          if (!daUscita) openAlimento(dest, { sostituisci: true });
          return true;
        }
        avviso('«' + n + '» salvato.');
        if (!daUscita) { $('#sheetTitle').textContent = n; ridisegnaPannello(); render(); }
        return true;
      } catch (e) {
        return errore('Salvataggio non riuscito: ' + ((e && e.message) || 'errore sconosciuto') + '.');
      } finally { salvando = false; }
    };
    /* «Crea "…"» arriva con il nome già scritto: uscendo l'alimento si crea, come se l'avessi scritto tu */
    if (nuovo && String(opts.nome || '').trim()) sporco = true;
    voce.sporco = () => sporco; voce.salva = salvaScheda;
    if (nuovo) voce.annulla = () => { sporco = false; tornaIndietro(); };
    else { voce.elimina = elimina; voce.etichettaElimina = 'Elimina «' + a.nome + '»'; }
    const scheda = h('div', { class: 'cibo__scheda' },
      pasto ? h('p', { class: 'sub', text: 'Scheda dell’alimento' }) : null,
      h('p', { class: 'hint', text: info }),
      h('p', { class: 'sub', text: 'Nome' }), nome,
      nuovo ? ocrBox : null,
      h('p', { class: 'sub', text: 'Unità di misura' }), unitaBox,
      valoriTit, valoriBox,
      h('p', { class: 'sub', text: 'Porzione e confezione' }), porzBox,
      h('p', { class: 'sub', text: 'Reparto' }), rep, repNota,
      !nuovo && typeof bozza.foto === 'string' && /^https:\/\//.test(bozza.foto) && !db.foto[id] ? h('p', { class: 'hint' }, 'Foto da: ', h('a', { href: bozza.foto, target: '_blank', rel: 'noopener noreferrer', text: bozza.foto.length > 60 ? bozza.foto.slice(0, 57) + '…' : bozza.foto })) : null,
      esito);
    /* ogni cosa scritta nella scheda la rende «da salvare» */
    scheda.addEventListener('input', cambia);
    scheda.addEventListener('change', cambia);
    aggiungi(body, fotoBox, scelta.input, ocrIn, rigaBox, qBox, scheda);
    if (nuovo && !opts.nome) setTimeout(() => { try { nome.focus(); } catch (e) { /* niente */ } }, 50);
  }, 'modifica', { sostituisci: !!opts.sostituisci });
}

/* modifiche non retroattive: prima di cambiare i valori di un alimento, li blocco nei pasti mangiati e nei giorni passati */
function bloccaValoriVecchi(id, vecchi, nome) {
  const giorni = {};
  for (const f of Object.values(db.mesi)) if (isObj(f) && isObj(f.giornate)) Object.assign(giorni, f.giornate);
  const date = P.bloccaValori(giorni, id, vecchi, todayKey());
  let ok = true;
  for (const mk of new Set(date.map(meseDi))) if (scriviFile('giornate/' + mk + '.json', db.mesi[mk], 'valori di allora: ' + nome)) ok = false;
  return ok;
}

/* ---------- obiettivi per tipo di giornata ---------- */
function openObiettivi() {
  openSheet('Obiettivi', (body) => {
    const voce = pannello(); let sporco = false;
    const bozza = clona(db.obiettivi);
    bozza.vicino = P.vicinoDi(bozza);
    const esito = h('p', { class: 'hint', role: 'status' });
    aggiungi(body, h('p', { class: 'hint', text: 'Per ogni tipo di giornata, il minimo e il massimo di calorie e macro. Dentro l’intervallo un valore è in obiettivo. Claude li legge dal repository dei dati quando prepara il piano.' }));
    for (const t of TIPI) {
      const o = bozza.tipi[t.id]; const iv = P.intervalliDi({ tipo: t.id }, bozza);
      aggiungi(body, h('p', { class: 'sub sub--ico' }, icon(t.ico), t.name),
        h('div', { class: 'card stima' }, MACROS.map((x) => {
          const r = o[x.key] = { min: iv[x.key].min, max: iv[x.key].max };
          return h('div', { class: 'iv__r' }, macroTag(x),
            h('span', { class: 'iv__f' }, h('span', { text: 'da' }),
              numeroField(r.min, t.name + ', ' + x.name + ': minimo', (v) => { r.min = v == null ? NaN : Math.round(v); }),
              h('span', { text: 'a' }),
              numeroField(r.max, t.name + ', ' + x.name + ': massimo', (v) => { r.max = v == null ? NaN : Math.round(v); }),
              h('span', { class: 'iv__u', text: x.key === 'kcal' ? 'kcal' : 'g' })));
        })));
    }
    const pc = (label, chiave) => h('div', { class: 'iv__r' }, h('span', { text: label }),
      h('span', { class: 'iv__f' }, h('span', { text: 'fino al' }), numeroField(bozza.vicino[chiave], 'Vicino: ' + label, (v) => { bozza.vicino[chiave] = v == null ? NaN : v; }), h('span', { class: 'iv__u', text: '%' })));
    aggiungi(body, h('p', { class: 'sub', text: 'Quando un valore è «vicino»' }),
      h('p', { class: 'hint', text: 'Fuori dall’intervallo di poco va bene così. La percentuale si calcola sul limite superato: con le proteine da 135 a 150 g e il 10%, sono vicine da 121,5 a 135 g e da 150 a 165 g. Oltre, il valore è lontano.' }),
      h('div', { class: 'card stima' }, pc('Calorie', 'kcal_percento'), pc('Macro', 'macro_percento')),
      esito);
    const errore = (t) => erroreScheda(esito, t);
    voce.sporco = () => sporco;
    voce.salva = async (daUscita) => {
      for (const t of TIPI) for (const x of MACROS) {
        const r = bozza.tipi[t.id][x.key];
        if (!(r.min > 0) || !(r.max > 0)) return errore(t.name + ', ' + lc(x.name) + ': scrivi minimo e massimo.');
        if (r.min > r.max) return errore(t.name + ', ' + lc(x.name) + ': il minimo supera il massimo.');
      }
      for (const c of ['kcal_percento', 'macro_percento']) if (!(bozza.vicino[c] >= 0 && bozza.vicino[c] <= 50)) return errore('La percentuale di «vicino» va da 0 a 50.');
      const copia = clona(bozza); delete copia.nota; copia.schema = 3;
      const err = scriviFile('obiettivi.json', copia, 'obiettivi'); if (err) return errore('Non riesco a salvare: ' + err);
      db.obiettivi = copia; deriva(); avviso('Obiettivi salvati.');
      sporco = false; segnala(esito, 'ok', '');
      if (!daUscita) { render(); aggiornaTesta(); }
      return true;
    };
    const cambia = () => { if (!sporco) { sporco = true; segnaModifica(); } };
    body.addEventListener('input', cambia); body.addEventListener('change', cambia);
  });
}

/* ---------- dettagli del salvataggio e modifiche da risolvere ---------- */
function valoreBreve(v) {
  if (v === undefined) return 'eliminato';
  if (v === true) return 'sì';
  if (v === false) return 'no';
  if (isObj(v) || Array.isArray(v)) return 'modificato';
  return String(v);
}
function descrivi(c) {
  const p = c.path; const L = c.local; const R = c.remote;
  if (/^giornate\//.test(c.file) && p[0] === 'giornate' && p[1]) {
    const quando = /^\d{4}-\d{2}-\d{2}$/.test(p[1]) ? giornoBreve(p[1]) : p[1];
    if (p.length === 2) return [quando, L === undefined ? 'giornata eliminata' : 'giornata modificata', R === undefined ? 'giornata eliminata' : 'giornata modificata'];
    if (p[2] === 'tipo') return [quando + ': tipo di giornata', valoreBreve(L), valoreBreve(R)];
    if (p[2] === 'serata_impegnata') return [quando + ': serata impegnata', valoreBreve(L), valoreBreve(R)];
    if (p[2] === 'pasti' && p[3]) {
      const day = getDay(p[1]); const mm = isObj(day.pasti) && isObj(day.pasti[p[3]]) ? day.pasti[p[3]] : isObj(L) ? L : isObj(R) ? R : null;
      const nome = mm && mm.nome ? mm.nome : p[3];
      if (p.length === 4) return [quando + ': ' + nome, L === undefined ? 'pasto eliminato' : 'pasto modificato', R === undefined ? 'pasto eliminato' : 'pasto modificato'];
      if (p[4] === 'alimenti' && p.length === 6) { const d = (v) => (isObj(v) ? nomeDi(v.cibo) + ', ' + fmt0(+v.g || 0) + ' g' : 'tolto'); return [quando + ': ' + nome, d(L), d(R)]; }
      if (p[4] === 'alternative') return [quando + ': ' + nome + ', alternativa', isObj(L) ? 'modificata' : 'tolta', isObj(R) ? 'modificata' : 'tolta'];
      if (p[4] === 'stima') { const d = (v) => (isObj(v) ? fmt0(+v.kcal || 0) + ' kcal' : 'tolta'); return [quando + ': ' + nome + ', stima', d(L), d(R)]; }
      if (p[4] === 'ora') return [quando + ': orario di ' + lc(nome), valoreBreve(L), valoreBreve(R)];
      if (p[4] === 'mangiato') { const d = (v) => (v ? 'già mangiato' : 'da mangiare'); return [quando + ': ' + nome, d(L), d(R)]; }
      return [quando + ': ' + nome + ' (' + p.slice(4).join(' › ') + ')', valoreBreve(L), valoreBreve(R)];
    }
  }
  if (c.file === 'spesa.json' && p[0] === 'righe' && p[1]) {
    const r = db.spesa.righe[p[1]] || (isObj(L) ? L : isObj(R) ? R : {});
    const d = (v) => (isObj(v) ? v.testo : p[2] === 'fatta' ? (v ? 'spuntata' : 'da prendere') : valoreBreve(v));
    return ['Spesa: «' + (r.testo || p[1]) + '»', d(L), d(R)];
  }
  if (/^foto\//.test(c.file)) return ['Foto di «' + nomeDi(c.file.slice(5, -5)) + '»', L === undefined ? 'tolta' : 'modificata', R === undefined ? 'tolta' : 'modificata'];
  if (/^settimane\//.test(c.file)) return ['Piano dal ' + c.file.slice(10, 20) + (p.length ? ': ' + p.join(' › ') : ''), valoreBreve(L), valoreBreve(R)];
  if (c.file === 'alimenti.json' && p[0] === 'alimenti' && p[1]) return ['Alimento «' + nomeDi(p[1]) + '»' + (p[2] ? ': ' + p.slice(2).join(' › ') : ''), valoreBreve(L), valoreBreve(R)];
  if (c.file === 'obiettivi.json') return ['Obiettivi' + (p.length ? ': ' + p.join(' › ') : ''), valoreBreve(L), valoreBreve(R)];
  return [c.file + (p.length ? ': ' + p.join(' › ') : ''), valoreBreve(L), valoreBreve(R)];
}
function conflittoNode(c) {
  const [titolo, qui, la] = descrivi(c);
  return h('div', { class: 'conf' }, h('b', { text: titolo }), h('div', { class: 'conf__v' },
    h('button', { type: 'button', class: 'pill pill--plain', onclick: () => arch.risolvi(c.file, c.i, 'qui') }, h('small', { text: 'Tieni questo telefono' }), qui),
    h('button', { type: 'button', class: 'pill pill--plain', onclick: () => arch.risolvi(c.file, c.i, 'github') }, h('small', { text: 'Tieni GitHub' }), la)));
}
function apriStato() {
  openSheet('Salvataggio', (body) => {
    const draw = () => {
      const s = arch.stato(); const kids = [];
      kids.push(h('div', { class: 'card info' },
        h('p', { class: 'info__t info__t--ico' + (STATI_ROSSI.includes(s.stato) ? ' info__t--rosso' : '') }, icon('cloud'), punto(fraseStato(s))),
        s.motivo && s.stato !== 'errore' ? h('p', { class: 'hint', text: s.motivo }) : null,
        s.quando ? h('p', { class: 'hint', text: 'Riprovo da solo alle ' + new Date(s.quando).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) + '.' }) : null,
        s.ultimo ? h('p', { class: 'hint', text: 'Ultimo invio a GitHub: ' + quandoBreve(s.ultimo) + '.' }) : null,
        scadenzaVicina(s.scadenza) ? segnala(h('p', { class: 'hint' }), 'errore', 'Il token scade il ' + dateOf(s.scadenza).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) + ': creane uno nuovo e incollalo nelle Impostazioni.') : null));
      if (s.stato === 'locale') kids.push(h('p', { class: 'lead', text: 'I dati sono salvati su questo telefono. Collega GitHub nelle Impostazioni per averne una copia nel repository privato e ritrovarli su altri dispositivi.' }));
      if (s.stato === 'scelta') {
        const vai = (cosa) => async (ev) => { ev.currentTarget.disabled = true; try { await arch.scegli(cosa); } catch (e) { avviso(e.message || 'Non ci sono riuscito: riprova'); } };
        kids.push(h('p', { class: 'lead', text: 'Su GitHub ci sono già dei dati, e ce ne sono anche su questo telefono. Prima salvo in automatico una copia dei dati del telefono, poi faccio come scegli.' }),
          h('div', { class: 'acts' },
            h('button', { type: 'button', class: 'pill pill--wide', onclick: vai('unisci') }, 'Unisci i dati (consigliato)'),
            h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: vai('github') }, 'Tieni solo quelli di GitHub'),
            h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: vai('telefono') }, 'Tieni solo quelli del telefono')));
      }
      if (s.stato === 'aggiorna') kids.push(h('p', { class: 'lead', text: 'Un altro dispositivo ha salvato dei dati con una versione più nuova dell’app. Finché non aggiorni, quei file non li tocco.' }),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', onclick: () => location.reload() }, 'Aggiorna l’app')));
      const conf = arch.conflitti();
      if (conf.length) kids.push(h('p', { class: 'sub', text: 'Da risolvere' }), h('p', { class: 'hint', text: 'La stessa voce è stata cambiata qui e su un altro dispositivo. Scegli quale versione tenere: finché non scegli, quel file resta solo su questo telefono.' }),
        h('div', { class: 'card' }, conf.map(conflittoNode)));
      const az = [];
      if (arch.haToken()) az.push(h('button', { type: 'button', class: 'pill', onclick: () => arch.adesso() }, 'Sincronizza ora'));
      az.push(h('button', { type: 'button', class: 'pill pill--plain', onclick: apriImpostazioni }, 'Impostazioni'));
      kids.push(h('div', { class: 'acts' }, az));
      riempi(body, ...kids);
    };
    sheetDraw = draw; draw();
  }, 'stato');
}

/* ---------- impostazioni: GitHub, obiettivi e copie dei dati ---------- */
function scaricaJSON(obj, nome) {
  const file = new File([JSON.stringify(obj, null, 2)], nome, { type: 'application/json' });
  const tocco = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (tocco && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Copia dei dati di Weekly Menu' }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = nome;
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
function aiutoToken() {
  return h('details', { class: 'aiuto' }, h('summary', { text: 'Come creare il token' }), h('ol', null,
    h('li', { text: 'Su GitHub apri la foto del profilo → Settings → Developer settings → Personal access tokens → Fine-grained tokens, e premi «Generate new token».' }),
    h('li', { text: 'Dagli un nome, per esempio «Weekly Menu telefono», e una scadenza. Poi scrivi la stessa scadenza qui sotto.' }),
    h('li', { text: 'In «Repository access» scegli «Only select repositories» e seleziona weekly-menu-dati.' }),
    h('li', { text: 'Nei permessi del repository dai a «Contents» l’accesso «Read and write». Non serve altro.' }),
    h('li', { text: 'Premi «Generate token», copialo e incollalo qui sopra.' })));
}
function apriImpostazioni() {
  openSheet('Impostazioni', (body) => {
    const c = arch.config();
    const repo = h('input', { class: 'field', type: 'text', value: c.repo, placeholder: 'nomeutente/weekly-menu-dati', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Repository dei dati' });
    const disp = h('input', { class: 'field', type: 'text', value: c.dispositivo, autocomplete: 'off', 'aria-label': 'Nome di questo dispositivo' });
    const scad = h('input', { class: 'field', type: 'date', value: c.scadenza || '', 'aria-label': 'Scadenza del token' });
    disp.addEventListener('change', () => arch.impostaConfig({ dispositivo: disp.value.trim() || 'Telefono' }));
    scad.addEventListener('change', () => arch.impostaConfig({ scadenza: scad.value }));
    const esito = h('p', { class: 'hint', role: 'status' });
    const tokenBox = h('div');
    async function verifica(t) {
      const r = repo.value.trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(r)) { segnala(esito, 'errore', 'Scrivi il repository come proprietario/nome, per esempio nomeutente/weekly-menu-dati.'); return; }
      esito.textContent = 'Verifico…';
      try {
        const v = await arch.verifica(r, t);
        segnala(esito, 'ok', v.nota);
        if (t) { await arch.collega(r, t, { dispositivo: disp.value.trim() || 'Telefono', scadenza: scad.value }); segnala(esito, 'ok', v.nota + ' Collegato: da ora i dati si salvano anche su GitHub.'); }
      } catch (e) { segnala(esito, 'errore', e.message || 'Verifica non riuscita'); }
    }
    const disegnaToken = (nuovo) => {
      repo.disabled = arch.haToken() && !nuovo;
      if (arch.haToken() && !nuovo) {
        riempi(tokenBox, h('div', { class: 'card info' }, h('p', { class: 'info__t info__t--ico' }, icon('circle-check'), 'Token salvato su questo telefono'),
          h('p', { class: 'hint', text: 'Per cambiare repository scollega prima il token.' }),
          h('div', { class: 'acts' },
            h('button', { type: 'button', class: 'pill', onclick: () => verifica() }, 'Verifica'),
            h('button', { type: 'button', class: 'pill pill--plain', onclick: () => disegnaToken(true) }, 'Sostituisci'),
            h('button', { type: 'button', class: 'pill pill--plain', onclick: () => { arch.scollega(); esito.textContent = 'Scollegato: il token è stato cancellato da questo telefono. I dati restano qui.'; disegnaToken(); } }, 'Scollega'))));
      } else {
        const tok = h('input', { class: 'field', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Incolla qui il token', 'aria-label': 'Token di GitHub' });
        riempi(tokenBox, tok, h('div', { class: 'acts' }, h('button', { type: 'button', class: 'pill pill--wide', onclick: async () => {
          const t = tok.value.trim();
          if (!t) { esito.textContent = 'Incolla prima il token.'; return; }
          await verifica(t);
          if (arch.haToken()) { tok.value = ''; disegnaToken(); }
        } }, 'Verifica e collega')));
      }
    };
    disegnaToken();

    const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    const ripr = h('div');
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      let cp;
      try { cp = JSON.parse(await f.text()); arch.controllaCopia(cp); } catch (e) { riempi(ripr, segnala(h('p', { class: 'hint' }), 'errore', e instanceof SyntaxError ? 'Il file non è leggibile.' : e.message)); return; }
      const quando = cp.creata ? new Date(cp.creata).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : 'data sconosciuta';
      const n = Object.keys(cp.file).filter((p) => /^giornate\//.test(p)).reduce((s, p) => s + Object.keys((isObj(cp.file[p]) && isObj(cp.file[p].giornate) && cp.file[p].giornate) || {}).length, 0);
      const vecchia = Object.values(cp.file).some(formatoVecchio);
      riempi(ripr, h('div', { class: 'card info' },
        h('p', { class: 'info__t', text: 'Copia del ' + quando + (cp.dispositivo ? ' da «' + cp.dispositivo + '»' : '') + ', con ' + n + (n === 1 ? ' giornata.' : ' giornate.') }),
        vecchia ? segnala(h('p', { class: 'hint' }), 'errore', 'È una copia del formato di prima: ripristinandola, l’app la riporterebbe a zero. Tienila solo come archivio.') : null,
        h('p', { class: 'hint', text: 'Sostituisce i dati di questo telefono' + (arch.haToken() ? ' e, con GitHub collegato, anche quelli su GitHub e sugli altri dispositivi.' : '.') }),
        h('div', { class: 'acts' },
          vecchia ? null : h('button', { type: 'button', class: 'pill', onclick: () => { try { arch.ripristina(cp); riempi(ripr, segnala(h('p', { class: 'hint' }), 'ok', 'Dati ripristinati.')); } catch (e) { riempi(ripr, segnala(h('p', { class: 'hint' }), 'errore', e.message)); } } }, 'Ripristina'),
          h('button', { type: 'button', class: 'pill pill--plain', onclick: () => riempi(ripr) }, 'Annulla'))));
    });
    const auto = arch.copiaAuto();

    aggiungi(body, 
      h('p', { class: 'sub', text: 'Obiettivi' }),
      h('div', { class: 'acts acts--0' }, h('button', { type: 'button', class: 'pill pill--plain pill--wide', onclick: openObiettivi }, 'Obiettivi per tipo di giornata')),
      h('p', { class: 'sub', text: 'Salvataggio su GitHub' }),
      h('div', { class: 'card info' }, h('p', { 'data-sync-riga': '' })),
      h('p', { class: 'sub', text: 'Repository dei dati' }), repo,
      h('p', { class: 'sub', text: 'Token' }), tokenBox, esito,
      aiutoToken(),
      h('p', { class: 'sub', text: 'Scadenza del token (facoltativa)' }), scad,
      h('p', { class: 'hint', text: 'GitHub non la comunica all’app: se la scrivi qui, ti avviso una settimana prima.' }),
      h('p', { class: 'sub', text: 'Nome di questo dispositivo' }), disp,
      h('p', { class: 'hint', text: 'Compare nei commit e quando la stessa voce cambia su due dispositivi.' }),
      h('p', { class: 'sub', text: 'Copia dei dati' }),
      h('div', { class: 'acts acts--0' },
        h('button', { type: 'button', class: 'pill', onclick: () => scaricaJSON(arch.creaCopia(), 'weekly-menu-dati-' + todayKey() + '.json') }, 'Scarica una copia'),
        h('button', { type: 'button', class: 'pill pill--plain', onclick: () => fileIn.click() }, 'Ripristina da file')),
      fileIn, ripr,
      auto ? h('button', { type: 'button', class: 'textbtn textbtn--sm', onclick: () => scaricaJSON(auto, 'weekly-menu-copia-automatica.json') }, 'Scarica la copia automatica del ' + new Date(auto.creata).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })) : null,
      h('p', { class: 'hint', text: 'La copia contiene tutti i dati ma non il token. Il token resta solo su questo telefono: non finisce nel codice, nel repository, nelle copie o nei messaggi.' }),
      h('p', { class: 'sub', text: 'Diagnostica foto' }),
      (() => {
        const l = registroFoto();
        if (!l.length) return h('p', { class: 'hint', text: 'Ancora niente: qui compaiono le ultime 10 operazioni sulle foto degli alimenti.' });
        return h('div', { class: 'card diag' }, l.map((x) => h('p', { class: 'diag__r' },
          h('b', { text: quandoBreve(x.quando) }), ' · ' + [x.esito, x.tipo, x.kb != null ? x.kb + ' KB' : '', x.ms != null ? (x.ms / 1000).toFixed(1).replace('.', ',') + ' s' : '', x.via, x.nota].filter(Boolean).join(' · '))));
      })(),
      h('p', { class: 'hint', text: 'Se una foto non resta sull’alimento, guarda qui cosa è successo e mandamelo: tipo di file, dimensione, tempi ed esito. Non contiene le foto.' }),
      h('p', { class: 'sub', text: 'Formato del piano' }),
      h('p', { class: 'hint' }, 'Le regole che Claude segue per preparare il piano sono in ', h('a', { href: LINK_FORMATO, target: '_blank', rel: 'noopener' }, 'FORMATO.md'), '.'));
    mostraStato(arch.stato());
  }, 'info');
}

/* ---------- avvio ---------- */
for (const a of document.querySelectorAll('.dock a[data-icona]')) a.insertBefore(icon(a.dataset.icona), a.firstChild);
dockTrascinabile();
document.querySelectorAll('.dock a').forEach((a) => a.addEventListener('click', () => { state.indietro = null; }));
/* indietro fra le pagine: da Importa a Settimana, dal giorno aperto dalla Settimana alla Settimana */
const puoTornarePagina = () => !!paginaPrecedente();
function indietroPagina() {
  const v = paginaPrecedente(); if (!v) return false;
  state.indietro = null; go(v); return true;
}
/* scorrendo dal bordo sinistro verso destra si torna indietro, come su iPhone: nel pannello se è aperto, altrimenti nella pagina.
   Parte solo dai primi 16 punti dello schermo e solo verso destra, così non tocca lo scorrimento a sinistra delle righe */
(function () {
  const BORDO = 16;
  let x0 = null, y0 = 0, el = null, attivo = false, tracce = [];
  const annulla = () => { if (attivo && el) spostaPannello(el, 'translateX', 0); x0 = null; attivo = false; el = null; };
  document.addEventListener('pointerdown', (ev) => {
    if ((ev.pointerType === 'mouse' && ev.button !== 0) || ev.clientX > BORDO || document.querySelector('.chiedi')) return;
    x0 = ev.clientX; y0 = ev.clientY; attivo = false; tracce = [[ev.timeStamp, ev.clientX]];
    el = sheetAperto ? sheet : document.querySelector('main');
  }, true);
  document.addEventListener('pointermove', (ev) => {
    if (x0 === null) return;
    const dx = ev.clientX - x0; const dy = ev.clientY - y0;
    if (!attivo) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > dx) { x0 = null; return; }
      if (dx < 10) return;
      if (!(sheetAperto || puoTornarePagina())) { x0 = null; return; }
      attivo = true; el.style.transition = 'none';
    }
    el.style.transform = 'translateX(' + Math.max(0, dx) + 'px)';
    tracce.push([ev.timeStamp, ev.clientX]); if (tracce.length > 6) tracce.shift();
    ev.preventDefault();
  }, { capture: true, passive: false });
  document.addEventListener('pointerup', (ev) => {
    if (x0 === null) return;
    if (!attivo) { x0 = null; return; }
    const dx = ev.clientX - x0; const [t, x] = tracce[0]; const vel = (ev.clientX - x) / Math.max(1, ev.timeStamp - t);
    const quale = el; x0 = null; attivo = false; el = null;
    /* subito dopo, il clic che segue non deve aprire niente */
    const mangia = (e) => { e.preventDefault(); e.stopPropagation(); }; document.addEventListener('click', mangia, true); setTimeout(() => document.removeEventListener('click', mangia, true), 350);
    spostaPannello(quale, 'translateX', 0);
    if (!(dx > window.innerWidth * 0.35 || (vel > 0.5 && dx > 40))) return;
    if (quale === sheet) indietroPannello(); else indietroPagina();
  }, true);
  document.addEventListener('pointercancel', annulla, true);
})();
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
/* quando l'app va in secondo piano provo a inviare subito; quando torna, controllo GitHub */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { salvaInSospeso(); arch.adesso(); }
  else { controllaGiorno(); controllaSpunte(); if (luceVoluta) tieniAcceso(true); arch.adesso(); }
});
window.addEventListener('pagehide', () => { salvaInSospeso(); arch.adesso(); });
/* iPhone: chiusa la tastiera, la pagina a volte resta spostata e il dock sembra più in alto. La riallineo */
document.addEventListener('focusout', (e) => {
  if (!(e.target instanceof Element) || !e.target.matches('input, textarea, select')) return;
  setTimeout(() => {
    const a = document.activeElement;
    if (a instanceof Element && a.matches('input, textarea, select')) return; /* si è solo passati a un altro campo */
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo(window.scrollX, Math.min(window.scrollY, max));
  }, 150);
});
window.addEventListener('online', () => arch.adesso());
window.addEventListener('offline', () => mostraStato(arch.stato()));
/* su Android la scheda del browser e l'app installata condividono la memoria: mi allineo */
window.addEventListener('storage', (e) => {
  if (!e.key || !e.key.startsWith('wm1:file:')) return;
  if (sheetTipo === 'modifica') { ricaricaDopo = true; return; }
  carica(); render();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

try { carica(); } catch (e) { erroreAvvio = (e && e.message) || 'errore sconosciuto'; }
render();
if (!memoriaVera) avvisoErrore('Il telefono non lascia salvare l’app (memoria piena o dati dei siti bloccati): quello che scrivi resta solo finché l’app è aperta.');
arch.adesso();
setInterval(controllaGiorno, 60000); /* se l'app resta aperta a mezzanotte, «Oggi» passa al giorno nuovo */
setInterval(controllaSpunte, 60000);
})();
