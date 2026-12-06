/* Prove automatiche di archivio.js: unione a tre vie e sincronizzazione con il finto GitHub.
   Uso, dalla cartella del repository: node prove/test-archivio.js */
'use strict';
const assert = require('assert');
const path = require('path');
const A = require(process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..', 'archivio.js'));
const Finto = require('./finto-github.js');
const Piano = require(path.join(__dirname, '..', 'piano.js'));

let ok = 0, ko = 0;
async function prova(nome, fn) {
  try { await fn(); ok++; console.log('  ok   ' + nome); } catch (e) { ko++; console.log('  NO   ' + nome + '\n       ' + (e && e.stack ? e.stack.split('\n').filter((x) => x.trim()).slice(0, 6).join('\n       ') : e)); }
}
const giorno = (alimenti, extra) => Object.assign({ tipo: 'riposo', serata_impegnata: false, pasti: { colazione: { nome: 'Colazione', ora: '08:00', mangiato: false, alimenti } } }, extra || {});
const demo = () => giorno({ a0: { cibo: 'yogurt', g: 200 }, a1: { cibo: 'avena', g: 50 } });
/* le regole di unione vere, quelle che usa l'app */
const regole = Piano.regoleUnione;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clona = (v) => JSON.parse(JSON.stringify(v));
const file = (d) => ({ schema: 1, giornate: { '2026-11-14': d } });
const gg = (f) => f.giornate['2026-11-14'].pasti.colazione.alimenti;

function memoria() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m };
}
function dispositivo(api, nome, extra) {
  const st = memoria();
  const stati = [];
  const arch = A.crea({
    storage: st, api, regole, onStato: (s) => stati.push(s.stato), timeout: extra && extra.timeout,
    haDatiUtente: () => arch.elenco().some((p) => p.startsWith('giornate/')),
  });
  arch.impostaConfig({ repo: 'nomeutente/weekly-menu-dati', dispositivo: nome });
  return { arch, st, stati };
}
const G = 'giornate/2026-11.json';

(async () => {
  console.log('Unione a tre vie');
  await prova('modifiche su voci diverse: si uniscono', () => {
    const b = demo(); const l = clona(b); const r = clona(b);
    l.pasti.colazione.alimenti.a0.g = 230; r.pasti.colazione.alimenti.a1.g = 60;
    const c = []; const m = A.unisci(b, l, r, regole(G), [], c);
    assert.strictEqual(c.length, 0); assert.strictEqual(m.pasti.colazione.alimenti.a0.g, 230); assert.strictEqual(m.pasti.colazione.alimenti.a1.g, 60);
  });
  await prova('stessa voce cambiata in modo diverso: conflitto, resta il telefono', () => {
    const b = file(demo()); const l = clona(b); const r = clona(b);
    gg(l).a0.g = 230; gg(r).a0.g = 210;
    const c = []; const m = A.unisci(b, l, r, regole(G), [], c);
    assert.strictEqual(c.length, 1); assert.deepStrictEqual(c[0].path, ['giornate', '2026-11-14', 'pasti', 'colazione', 'alimenti', 'a0']);
    assert.strictEqual(gg(m).a0.g, 230); assert.strictEqual(c[0].remote.g, 210);
  });
  await prova('cancellato da un lato e modificato dall\'altro: conflitto', () => {
    const b = demo(); const l = clona(b); const r = clona(b);
    delete l.pasti.colazione.alimenti.a1; r.pasti.colazione.alimenti.a1.g = 70;
    const c = []; A.unisci(b, l, r, regole(G), [], c);
    assert.strictEqual(c.length, 1);
  });
  await prova('cambio alimento contro cambio grammi: conflitto, non un ibrido', () => {
    const b = file(demo()); const l = clona(b); const r = clona(b);
    gg(l).a0 = { cibo: 'pollo', g: 200 }; gg(r).a0.g = 250;
    const c = []; const m = A.unisci(b, l, r, regole(G), [], c);
    assert.strictEqual(c.length, 1); assert.deepStrictEqual(gg(m).a0, { cibo: 'pollo', g: 200 });
  });
  await prova('campi sconosciuti di una versione futura: conservati', () => {
    const b = demo(); const l = clona(b); const r = clona(b);
    l.pasti.colazione.ora = '08:30'; r.pasti.colazione.nota = 'campo nuovo';
    const c = []; const m = A.unisci(b, l, r, regole(G), [], c);
    assert.strictEqual(c.length, 0); assert.strictEqual(m.pasti.colazione.ora, '08:30'); assert.strictEqual(m.pasti.colazione.nota, 'campo nuovo');
  });
  await prova('giornata nuova creata su due telefoni: i pasti diversi si uniscono, niente conflitti', () => {
    const l = Piano.giornoVuoto(); const r = Piano.giornoVuoto();
    l.pasti.colazione.alimenti.a0 = { cibo: 'yogurt', g: 200 }; r.pasti.pranzo.alimenti.b1 = { cibo: 'riso', g: 80 };
    const c = []; const m = A.unisci(undefined, { schema: 2, giornate: { '2026-11-14': l } }, { schema: 2, giornate: { '2026-11-14': r } }, regole(G), [], c);
    const d = m.giornate['2026-11-14'];
    assert.strictEqual(c.length, 0); assert.strictEqual(d.pasti.colazione.alimenti.a0.g, 200); assert.strictEqual(d.pasti.pranzo.alimenti.b1.g, 80);
  });
  await prova('regole vere: alternativa e stima del pasto libero si confrontano intere', () => {
    const b = file(giorno({}, {})); b.giornate['2026-11-14'].pasti.colazione.alternative = { v1: { alimenti: { x: { cibo: 'pane', g: 50 } } } };
    b.giornate['2026-11-14'].pasti.colazione.stima = { kcal: 500, grassi: 15, carboidrati: 60, fibre: 3, proteine: 20 };
    const l = clona(b); const r = clona(b); const dl = l.giornate['2026-11-14'].pasti.colazione; const dr = r.giornate['2026-11-14'].pasti.colazione;
    dl.alternative.v1.alimenti.x.g = 60; dr.alternative.v1.alimenti.y = { cibo: 'miele', g: 10 };
    dl.stima.kcal = 600; dr.stima.proteine = 30;
    const c = []; A.unisci(b, l, r, regole(G), [], c);
    assert.deepStrictEqual(c.map((x) => x.path.slice(4).join('.')).sort(), ['alternative.v1', 'stima']);
  });
  await prova('ricette nei pasti: modifiche diverse sui due telefoni si uniscono, gli alimenti restano voci intere', () => {
    const b = file(giorno({}, {})); const cb = b.giornate['2026-11-14'].pasti.cena = { nome: 'Cena', ora: '20:00', mangiato: false };
    cb.ricette = { r0: { nome: 'Burrito', passaggi: ['Scalda', 'Farcisci'] } };
    cb.alimenti = { i0: { cibo: 'piadina', g: 60, ricetta: 'r0' }, i1: { cibo: 'pollo', g: 130, ricetta: 'r0' }, i2: { cibo: 'mela', g: 150 } };
    const l = clona(b); const r = clona(b); const cl = l.giornate['2026-11-14'].pasti.cena; const cr = r.giornate['2026-11-14'].pasti.cena;
    cl.ricette.r0.aperta = true; cl.alimenti.i2.ricetta = 'r0'; /* telefono: apre la ricetta e ci sposta la mela */
    cr.ricette.r0.nome = 'Burrito di pollo'; cr.ricette.r0.passaggi = ['Scalda', 'Cuoci', 'Farcisci']; cr.alimenti.i1.g = 150; /* iPad: rinomina, un passaggio, più pollo */
    let c = []; const m = A.unisci(b, l, r, regole(G), [], c);
    const cm = m.giornate['2026-11-14'].pasti.cena;
    assert.strictEqual(c.length, 0);
    assert.deepStrictEqual(cm.ricette.r0, { nome: 'Burrito di pollo', passaggi: ['Scalda', 'Cuoci', 'Farcisci'], aperta: true });
    assert.deepStrictEqual(cm.alimenti.i2, { cibo: 'mela', g: 150, ricetta: 'r0' }); assert.strictEqual(cm.alimenti.i1.g, 150);
    /* lo stesso alimento spostato da un lato e cambiato dall'altro: conflitto, come per ogni voce, mai un ibrido */
    const l2 = clona(b); const r2 = clona(b);
    delete l2.giornate['2026-11-14'].pasti.cena.alimenti.i0.ricetta; r2.giornate['2026-11-14'].pasti.cena.alimenti.i0.g = 80;
    c = []; A.unisci(b, l2, r2, regole(G), [], c);
    assert.deepStrictEqual(c.map((x) => x.path.slice(4).join('.')), ['alimenti.i0']);
  });
  await prova('spunte della spesa: mai conflitti', () => {
    const c = []; const m = A.unisci({ riso: false }, { riso: true }, { riso: true, pollo: true }, null, [], c);
    assert.strictEqual(c.length, 0); assert.deepStrictEqual(m, { riso: true, pollo: true });
  });
  await prova('JSON canonico: stesso contenuto, stessa impronta', async () => {
    const x = await A.impronta(A.canonico({ b: 1, a: { d: 2, c: '’🥣' } }));
    const y = await A.impronta(A.canonico({ a: { c: '’🥣', d: 2 }, b: 1 }));
    assert.strictEqual(x, y);
  });

  console.log('Sincronizzazione con il finto GitHub');
  const f = Finto.crea({});
  const porta = await f.ascolta();
  const api = 'http://127.0.0.1:' + porta + '/finto-github';
  const T = 'token-di-prova';
  const datiA = () => ({
    'alimenti.json': { schema: 1, alimenti: { yogurt: { nome: 'Yogurt greco 0%', kcal: 57 }, avena: { nome: 'Fiocchi d’avena', kcal: 372 } } },
    'obiettivi.json': { schema: 1, base: { kcal: 2400 } },
    [G]: { schema: 1, giornate: { '2026-11-14': demo() } },
    'spesa.json': { schema: 1, settimane: { '2026-11-09': { yogurt: true } } },
  });
  const a = dispositivo(api, 'Telefono'); const b = dispositivo(api, 'Tablet');
  const scriviTutto = (d, dati) => { for (const [p, v] of Object.entries(dati)) d.arch.scrivi(p, v); };
  const gA = () => a.arch.leggi(G).giornate['2026-11-14'].pasti.colazione.alimenti;
  const gB = () => b.arch.leggi(G).giornate['2026-11-14'].pasti.colazione.alimenti;
  const remoto = (p) => JSON.parse(f.file()[p]);

  await prova('primo collegamento con repository senza dati: carica quelli del telefono', async () => {
    scriviTutto(a, datiA());
    await a.arch.verifica('nomeutente/weekly-menu-dati', T);
    await a.arch.collega('nomeutente/weekly-menu-dati', T);
    const files = Object.keys(f.file()).sort();
    assert.deepStrictEqual(files, ['LEGGIMI.md', 'README.md', 'alimenti.json', 'giornate/2026-11.json', 'obiettivi.json', 'spesa.json']);
    assert.strictEqual(a.arch.stato().stato, 'salvato');
    assert.strictEqual(remoto('alimenti.json').alimenti.avena.nome, 'Fiocchi d’avena');
    assert.strictEqual(f.messaggi().length, 2);
  });
  await prova('telefono nuovo: incollato il token, scarica tutto', async () => {
    b.arch.scrivi('alimenti.json', { schema: 1, alimenti: { yogurt: { nome: 'Yogurt', kcal: 1 } } });
    await b.arch.collega('nomeutente/weekly-menu-dati', T);
    assert.deepStrictEqual(b.arch.leggi(G), a.arch.leggi(G));
    assert.deepStrictEqual(b.arch.leggi('alimenti.json'), a.arch.leggi('alimenti.json'));
    assert.strictEqual(b.arch.stato().stato, 'salvato');
  });
  await prova('una modifica arriva sull\'altro dispositivo', async () => {
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 240;
    a.arch.scrivi(G, d, 'giornata 14/11');
    assert.strictEqual(a.arch.stato().stato, 'da-inviare');
    await a.arch.adesso();
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a0.g, 240);
    assert.ok(f.messaggi()[0].startsWith('Telefono: giornata 14/11'));
    await b.arch.adesso();
    assert.strictEqual(gB().a0.g, 240);
  });
  await prova('modifiche su voci diverse da due dispositivi: unite senza conflitti', async () => {
    let d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 250; a.arch.scrivi(G, d);
    d = b.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a1.g = 55; b.arch.scrivi(G, d);
    await a.arch.adesso(); await b.arch.adesso(); await a.arch.adesso();
    for (const x of [gA(), gB(), remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti]) { assert.strictEqual(x.a0.g, 250); assert.strictEqual(x.a1.g, 55); }
    assert.strictEqual(b.arch.conflitti().length, 0);
  });
  await prova('stessa voce su due dispositivi: «Da risolvere», poi scelgo GitHub', async () => {
    let d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 300; a.arch.scrivi(G, d);
    d = b.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 310; b.arch.scrivi(G, d);
    await a.arch.adesso(); await b.arch.adesso();
    const c = b.arch.conflitti();
    assert.strictEqual(c.length, 1); assert.strictEqual(c[0].local.g, 310); assert.strictEqual(c[0].remote.g, 300);
    assert.strictEqual(b.arch.stato().stato, 'conflitti');
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a0.g, 300);
    b.arch.risolvi(G, 0, 'github'); await b.arch.adesso();
    assert.strictEqual(gB().a0.g, 300); assert.strictEqual(b.arch.stato().stato, 'salvato');
  });
  await prova('stessa voce, scelgo il telefono: arriva anche sull\'altro', async () => {
    let d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a1.g = 40; a.arch.scrivi(G, d);
    d = b.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a1.g = 45; b.arch.scrivi(G, d);
    await a.arch.adesso(); await b.arch.adesso();
    b.arch.risolvi(G, 0, 'qui'); await b.arch.adesso(); await a.arch.adesso();
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a1.g, 45); assert.strictEqual(gA().a1.g, 45);
  });
  await prova('un commit si infila durante l\'invio: riscarica, unisce e riprova', async () => {
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.b9 = { cibo: 'banana', g: 120 }; a.arch.scrivi(G, d);
    f.ctl.rifiutaPatch = 1;
    await a.arch.adesso();
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.b9.g, 120);
    assert.ok(f.file()['nota-esterna.txt']); assert.strictEqual(a.arch.stato().stato, 'salvato');
  });
  await prova('modifica fatta durante un invio: resta «Da inviare» e parte dopo', async () => {
    let d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 320; a.arch.scrivi(G, d);
    f.ctl.ritardo = 60;
    const p = a.arch.adesso();
    await new Promise((r) => setTimeout(r, 100));
    d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 330; a.arch.scrivi(G, d);
    await p; f.ctl.ritardo = 0;
    assert.strictEqual(a.arch.stato().stato, 'da-inviare');
    await a.arch.adesso();
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a0.g, 330);
  });
  await prova('token rifiutato: errore chiaro, senza il token nel testo', async () => {
    f.ctl.tokenOk = false;
    const d = a.arch.leggi('spesa.json'); d.settimane['2026-11-09'].avena = true; a.arch.scrivi('spesa.json', d);
    await a.arch.adesso();
    const s = a.arch.stato();
    assert.strictEqual(s.stato, 'errore'); assert.strictEqual(s.tipo, 'token'); assert.ok(!JSON.stringify(s).includes(T));
    f.ctl.tokenOk = true; await a.arch.adesso(); assert.strictEqual(a.arch.stato().stato, 'salvato');
  });
  await prova('troppe richieste: errore con l\'ora del nuovo tentativo', async () => {
    f.ctl.limite = 1;
    const d = a.arch.leggi('spesa.json'); d.settimane['2026-11-09'].pollo = true; a.arch.scrivi('spesa.json', d);
    await a.arch.adesso();
    const s = a.arch.stato(); assert.strictEqual(s.tipo, 'limite'); assert.ok(s.quando > Date.now());
    await a.arch.adesso(); assert.strictEqual(a.arch.stato().stato, 'salvato');
  });
  await prova('ripristino da una copia: la copia vince anche su GitHub', async () => {
    const copiaDati = a.arch.creaCopia();
    assert.ok(!JSON.stringify(copiaDati).includes(T));
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 999; a.arch.scrivi(G, d);
    await a.arch.adesso(); await b.arch.adesso();
    assert.strictEqual(a.arch.ripristina(copiaDati), 4);
    await a.arch.adesso(); await b.arch.adesso();
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a0.g, 330); assert.strictEqual(gB().a0.g, 330);
  });
  await prova('file scritto da una versione più nuova: non lo tocco e chiedo di aggiornare', async () => {
    f.scriviDaFuori({ 'obiettivi.json': JSON.stringify({ schema: A.SCHEMA + 1, base: { kcal: 2500 } }) });
    await a.arch.adesso();
    assert.strictEqual(a.arch.stato().stato, 'aggiorna'); assert.strictEqual(a.arch.leggi('obiettivi.json').schema, 1);
    f.scriviDaFuori({ 'obiettivi.json': JSON.stringify({ schema: 1, base: { kcal: 2400 } }) });
  });
  await prova('file rovinato sul telefono: lo riscarico da GitHub', async () => {
    const c = dispositivo(api, 'Prova');
    await c.arch.collega('nomeutente/weekly-menu-dati', T);
    c.st.setItem('wm1:file:spesa.json', '{rotto');
    assert.strictEqual(c.arch.leggi('spesa.json'), undefined);
    await c.arch.adesso();
    assert.deepStrictEqual(c.arch.leggi('spesa.json'), remoto('spesa.json'));
    c.arch.ferma();
  });
  await prova('primo collegamento con dati su entrambi i lati: chiede, poi unisce', async () => {
    const c = dispositivo(api, 'Vecchio telefono');
    c.arch.scrivi('giornate/2026-10.json', { schema: 1, giornate: { '2026-10-30': demo() } });
    await c.arch.collega('nomeutente/weekly-menu-dati', T);
    assert.strictEqual(c.arch.stato().stato, 'scelta');
    await c.arch.scegli('unisci');
    assert.ok(c.arch.copiaAuto()); assert.ok(remoto('giornate/2026-10.json')); assert.ok(c.arch.leggi(G));
    assert.strictEqual(c.arch.stato().stato, 'salvato');
    c.arch.ferma();
  });
  await prova('repository completamente vuoto: lo prepara e carica i dati', async () => {
    const v = Finto.crea({ conReadme: false }); const pv = await v.ascolta();
    const c = dispositivo('http://127.0.0.1:' + pv + '/finto-github', 'Telefono');
    c.arch.scrivi(G, { schema: 1, giornate: { '2026-11-14': demo() } });
    const r = await c.arch.verifica('nomeutente/weekly-menu-dati', T);
    assert.ok(/vuoto/.test(r.nota));
    await c.arch.collega('nomeutente/weekly-menu-dati', T);
    assert.deepStrictEqual(Object.keys(v.file()).sort(), ['LEGGIMI.md', G]);
    c.arch.ferma(); await v.chiudi();
  });
  await prova('LEGGIMI con un testo vecchio: lo riscrive col prossimo invio', async () => {
    f.scriviDaFuori({ 'LEGGIMI.md': '# testo vecchio\n' }, 'LEGGIMI vecchio');
    await a.arch.adesso();
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.mangiato = true;
    a.arch.scrivi(G, d, 'giornata 14/11');
    await a.arch.adesso();
    assert.ok(/settimane\//.test(f.file()['LEGGIMI.md']));
    const n = f.messaggi().length;
    d.giornate['2026-11-14'].pasti.colazione.mangiato = false; a.arch.scrivi(G, d); await a.arch.adesso();
    assert.strictEqual(f.messaggi().length, n + 1); assert.ok(/settimane\//.test(f.file()['LEGGIMI.md']));
  });
  await prova('verifica con token sbagliato: messaggio chiaro', async () => {
    await assert.rejects(a.arch.verifica('nomeutente/weekly-menu-dati', 'sbagliato'), (e) => e.tipo === 'token' && !e.message.includes('sbagliato'));
  });

  console.log('Sincronizzazione: casi difficili');
  await prova('senza niente da fare: una sola chiamata a GitHub', async () => {
    await a.arch.adesso(); f.ctl.richieste = [];
    await a.arch.adesso();
    assert.deepStrictEqual(f.ctl.richieste.map((x) => x.split(' ')[0]), ['GET']);
  });
  await prova('un file cambiato altrove e non qui: 4 chiamate, senza riscaricare la base', async () => {
    await b.arch.adesso();
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 410; a.arch.scrivi(G, d); await a.arch.adesso();
    f.ctl.richieste = [];
    await b.arch.adesso();
    assert.strictEqual(gB().a0.g, 410);
    assert.strictEqual(f.ctl.richieste.length, 4, f.ctl.richieste.join(', '));
  });
  await prova('un file non valido su GitHub: gli altri si salvano e lo stato dice quale', async () => {
    f.scriviDaFuori({ 'spesa.json': '{ "schema": 4, "righe": {' }, 'modifica a mano sbagliata');
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a1.g = 77; a.arch.scrivi(G, d);
    await a.arch.adesso();
    assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a1.g, 77);
    const s = a.arch.stato();
    assert.strictEqual(s.stato, 'errore'); assert.strictEqual(s.tipo, 'rotto'); assert.ok(/spesa\.json/.test(s.motivo));
    assert.ok(a.arch.leggi('spesa.json')); /* il file del telefono resta */
    f.scriviDaFuori({ 'spesa.json': JSON.stringify(a.arch.leggi('spesa.json')) }, 'corretto a mano');
    await a.arch.adesso();
    assert.strictEqual(a.arch.stato().stato, 'salvato');
  });
  await prova('dati arrivati mentre un pannello è aperto: si applicano solo alla chiusura', async () => {
    await b.arch.adesso();
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a0.g = 420; a.arch.scrivi(G, d); await a.arch.adesso();
    f.ctl.ritardo = 40;
    const p = b.arch.adesso();
    await sleep(60); b.arch.occupato(true); /* il pannello si apre mentre sta scaricando */
    await p; f.ctl.ritardo = 0;
    assert.strictEqual(gB().a0.g, 410, 'niente scritto mentre il pannello è aperto');
    assert.strictEqual(b.arch.libero(), false);
    b.arch.occupato(true, 'campo'); b.arch.occupato(false); /* il pannello si chiude, ma un campo è ancora in scrittura */
    assert.strictEqual(b.arch.libero(), false, 'il campo tiene ancora ferma la sincronizzazione');
    await sleep(50); assert.strictEqual(gB().a0.g, 410);
    b.arch.occupato(false, 'campo');
    assert.strictEqual(b.arch.libero(), true);
    for (let i = 0; i < 50 && gB().a0.g !== 420; i++) await sleep(20);
    assert.strictEqual(gB().a0.g, 420);
  });
  await prova('la rete si blocca a metà risposta: errore di rete, la sincronizzazione non resta ferma', async () => {
    const c = dispositivo(api, 'Lento', { timeout: 300 });
    await c.arch.collega('nomeutente/weekly-menu-dati', T);
    f.ctl.corpoLento = true;
    const t0 = Date.now(); await c.arch.adesso();
    assert.ok(Date.now() - t0 < 3000); assert.strictEqual(c.arch.stato().tipo, 'rete');
    f.ctl.corpoLento = false;
    await c.arch.adesso(); assert.strictEqual(c.arch.stato().stato, 'salvato');
    c.arch.ferma();
  });
  await prova('GitHub giù: errore di rete, poi torna «Salvato»', async () => {
    const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a1.g = 78; a.arch.scrivi(G, d);
    f.ctl.giu = true; await a.arch.adesso();
    assert.strictEqual(a.arch.stato().tipo, 'rete');
    f.ctl.giu = false; await a.arch.adesso();
    assert.strictEqual(a.arch.stato().stato, 'salvato'); assert.strictEqual(remoto(G).giornate['2026-11-14'].pasti.colazione.alimenti.a1.g, 78);
  });
  await prova('senza connessione: nessuna chiamata, stato «senza rete»', async () => {
    const prima = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    try {
      const d = a.arch.leggi(G); d.giornate['2026-11-14'].pasti.colazione.alimenti.a1.g = 79; a.arch.scrivi(G, d);
      f.ctl.richieste = []; await a.arch.adesso();
      assert.strictEqual(f.ctl.richieste.length, 0); assert.strictEqual(a.arch.stato().stato, 'offline');
    } finally { if (prima) Object.defineProperty(globalThis, 'navigator', prima); else delete globalThis.navigator; }
    await a.arch.adesso(); assert.strictEqual(a.arch.stato().stato, 'salvato');
  });
  await prova('scelta «GitHub» con la memoria piena: niente copia, niente cambiato', async () => {
    const c = dispositivo(api, 'Pieno');
    c.arch.scrivi('giornate/2026-09.json', { schema: 2, giornate: { '2026-09-30': demo() } });
    await c.arch.collega('nomeutente/weekly-menu-dati', T);
    assert.strictEqual(c.arch.stato().stato, 'scelta');
    const set0 = c.st.setItem; c.st.setItem = (k, v) => { if (k === 'wm1:copia-auto') throw new Error('QuotaExceededError'); set0(k, v); };
    await assert.rejects(c.arch.scegli('github'), (e) => e.tipo === 'memoria');
    assert.ok(c.arch.leggi('giornate/2026-09.json')); assert.strictEqual(c.arch.stato().stato, 'scelta');
    c.st.setItem = set0;
    await c.arch.scegli('github');
    assert.strictEqual(c.arch.leggi('giornate/2026-09.json'), undefined); assert.ok(c.arch.copiaAuto().file['giornate/2026-09.json']);
    c.arch.ferma();
  });
  await prova('file cancellato su GitHub: qui sparisce se non l\'ho toccato', async () => {
    const P2 = 'giornate/2026-08.json';
    a.arch.scrivi(P2, { schema: 2, giornate: { '2026-08-01': demo() } }); await a.arch.adesso(); await b.arch.adesso();
    assert.ok(b.arch.leggi(P2));
    f.scriviDaFuori({ [P2]: null }, 'cancellato a mano');
    await b.arch.adesso();
    assert.strictEqual(b.arch.leggi(P2), undefined);
  });
  await prova('copia da ripristinare: controlli', async () => {
    assert.throws(() => a.arch.controllaCopia({ app: 'altro' }), (e) => e.tipo === 'copia');
    assert.throws(() => a.arch.controllaCopia({ app: 'weekly-menu', tipo: 'copia-dati', schema: A.SCHEMA + 1, file: { [G]: {} } }), /più nuova/);
    assert.throws(() => a.arch.controllaCopia({ app: 'weekly-menu', tipo: 'copia-dati', schema: 2, file: { 'altro.txt': 1 } }), /non contiene/);
    assert.deepStrictEqual(a.arch.controllaCopia({ app: 'weekly-menu', tipo: 'copia-dati', schema: 2, file: { [G]: {} } }), [G]);
  });

  a.arch.ferma(); b.arch.ferma();
  await f.chiudi();
  console.log('\n' + ok + ' prove riuscite, ' + ko + ' fallite');
  process.exit(ko ? 1 : 0);
})();
