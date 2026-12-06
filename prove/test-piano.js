/* Prove automatiche di piano.js: lettura del piano, riconoscimento degli alimenti, giornate, spesa, preparazioni.
   Uso, dalla cartella del repository: node prove/test-piano.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const P = require(path.join(__dirname, '..', 'piano.js'));

let ok = 0, ko = 0;
function prova(nome, fn) {
  try { fn(); ok++; console.log('  ok   ' + nome); } catch (e) { ko++; console.log('  NO   ' + nome + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e)); }
}
const clona = (v) => JSON.parse(JSON.stringify(v));
const doc = fs.readFileSync(path.join(__dirname, '..', 'FORMATO.md'), 'utf8');
const esempioTesto = doc.split('## Esempio completo')[1].match(/```json\n([\s\S]*?)```/)[1];
const esempio = () => JSON.parse(esempioTesto);
const piano = (giorni, extra) => JSON.stringify(Object.assign({ formato: 'weekly-menu-piano', versione: 1, settimana: { dal: '2026-11-16', al: '2026-11-16' }, giorni }, extra || {}));
const giorno = (pasti, extra) => Object.assign({ data: '2026-11-16', tipo: 'riposo', serata_impegnata: false, pasti }, extra || {});
const anag = () => ({
  'yogurt-greco-0': { nome: 'Yogurt greco 0%', per_100g: { kcal: 57, grassi: 0.2, carboidrati: 3.6, fibre: 0, proteine: 10 }, porzione_g: 170, reparto: 'Latticini e uova', codice_a_barre: '2000000000015', fonte: 'importazione' },
  'petto-di-pollo': { nome: 'Petto di pollo', per_100g: { kcal: 108, grassi: 1.5, carboidrati: 0, fibre: 0, proteine: 23 }, porzione_g: 150, reparto: 'Carne', fonte: 'importazione' },
  'riso-basmati': { nome: 'Riso basmati', per_100g: { kcal: 350, grassi: 0.8, carboidrati: 77, fibre: 1.5, proteine: 8 }, porzione_g: 80, confezione_g: 1000, reparto: 'Dispensa', fonte: 'importazione' },
});
const nuovo = (nome, extra) => Object.assign({ nome, per_100g: { kcal: 100, grassi: 2, carboidrati: 10, fibre: 1, proteine: 10 }, porzione_g: 100 }, extra || {});

console.log('L’esempio di FORMATO.md');
prova('si legge senza errori né avvisi', () => {
  const A = P.analizza(esempioTesto, { alimenti: {} });
  assert.deepStrictEqual(A.errori, []); assert.deepStrictEqual(A.avvisi, []); assert.strictEqual(A.domande.length, 0);
  assert.strictEqual(A.giorni.length, 8); assert.strictEqual(A.nuovi.length, esempio().alimenti_nuovi.length);
});
/* obiettivi di prova per l'esempio di FORMATO.md (quelli di partenza dell'app sono generici e più bassi) */
const OB_ESEMPIO = { tipi: {
  riposo: { kcal: { min: 2300, max: 2600 }, grassi: { min: 60, max: 80 }, carboidrati: { min: 260, max: 300 }, fibre: { min: 25, max: 40 }, proteine: { min: 120, max: 160 } },
  palestra: { kcal: { min: 2500, max: 2800 }, grassi: { min: 60, max: 80 }, carboidrati: { min: 320, max: 360 }, fibre: { min: 25, max: 40 }, proteine: { min: 120, max: 160 } } } };
prova('ogni valore di ogni giornata dell’esempio è in obiettivo', () => {
  const A = P.analizza(esempioTesto, { alimenti: {} });
  const C = P.costruisci(A, {}, { alimenti: {} });
  for (const [d, day] of Object.entries(C.giorni)) {
    const val = P.valuta(P.totaleGiorno(day, C.alimentiNuovi), P.intervalliDi(day, OB_ESEMPIO), P.VICINO);
    assert.deepStrictEqual(val.filter((x) => x.stato !== 'dentro').map(P.descriviStato), [], d);
  }
});
prova('costruisce giornate, alternative, pasto libero e alimenti con fonte «importazione»', () => {
  const C = P.costruisci(P.analizza(esempioTesto, { alimenti: {} }), {}, { alimenti: {} });
  const lun = C.giorni['2026-11-16'];
  assert.strictEqual(lun.tipo, 'palestra'); assert.strictEqual(lun.piano, '2026-11-15');
  assert.deepStrictEqual(Object.keys(lun.pasti), P.ID_PASTI);
  assert.ok(lun.pasti.colazione.alternative.v1);
  const sab = C.giorni['2026-11-21'];
  assert.strictEqual(sab.serata_impegnata, true); assert.strictEqual(sab.pasti.cena.libero, true); assert.strictEqual(sab.pasti.cena.stima.kcal, 900);
  assert.strictEqual(C.alimentiNuovi.banana.fonte, 'importazione');
  assert.ok(/^https:\/\/upload\.wikimedia\.org\//.test(C.alimentiNuovi.banana.foto));
  assert.strictEqual(C.alimentiNuovi['yogurt-greco-0'].codice_a_barre, '2000000000015');
});
prova('lista della spesa dell’esempio: confezioni e reparti nell’ordine del supermercato', () => {
  const C = P.costruisci(P.analizza(esempioTesto, { alimenti: {} }), {}, { alimenti: {} });
  const r = P.righeSpesa(Object.values(C.giorni), C.alimentiNuovi);
  assert.strictEqual(r.length, 17);
  assert.strictEqual(r[0].reparto, 'Frutta e verdura'); assert.strictEqual(r[r.length - 1].reparto, 'Altro');
  const ordine = r.map((x) => P.REPARTI.indexOf(x.reparto)); assert.deepStrictEqual(ordine, ordine.slice().sort((a, b) => a - b));
  const somma = (id) => Object.values(C.giorni).reduce((s, d) => s + Object.values(d.pasti).reduce((t, m) => t + (m.libero ? 0 : Object.values(m.alimenti).filter((e) => e.cibo === id).reduce((u, e) => u + e.g, 0)), 0), 0);
  const gp = somma('petto-di-pollo'); const n = Math.ceil(gp / 400);
  assert.strictEqual(r.find((x) => x.cibo === 'petto-di-pollo').testo, n + ' × Petto di pollo, 400 g');
  assert.strictEqual(r.find((x) => x.cibo === 'zucchine').testo, 'Zucchine, ' + P.quantita(somma('zucchine')));
});
prova('preparazioni: totali e schiscette calcolati dai pasti', () => {
  const C = P.costruisci(P.analizza(esempioTesto, { alimenti: {} }), {}, { alimenti: {} });
  const prep = P.calcolaPreparazioni(C.settimana, (d) => C.giorni[d], C.alimentiNuovi);
  assert.strictEqual(prep.length, 2);
  const pollo = prep[0].piatti[0];
  assert.strictEqual(pollo.schiscette.length, 3);
  const g = (d) => Object.values(C.giorni[d].pasti.pranzo.alimenti).find((e) => e.cibo === 'petto-di-pollo').g;
  assert.strictEqual(pollo.totali.find((x) => x.cibo === 'petto-di-pollo').g, g('2026-11-16') + g('2026-11-17') + g('2026-11-18'));
  assert.deepStrictEqual(pollo.schiscette[0].alimenti.map((x) => x.cibo).sort(), ['petto-di-pollo', 'riso-basmati', 'zucchine']);
});

console.log('Lettura del testo');
prova('accetta il JSON dentro ``` e con frasi intorno', () => {
  const t = 'Ecco il piano:\n```json\n' + piano([giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 90 }] } })]) + '\n```\nBuon appetito!';
  const A = P.analizza(t, { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []);
});
prova('JSON rotto: errore chiaro con la riga', () => {
  const A = P.analizza('{\n  "formato": "weekly-menu-piano",\n  "giorni": [\n    { "data": "2026-11-16", }\n  ]\n}', {});
  assert.strictEqual(A.errori.length, 1); assert.ok(/non è scritto bene/.test(A.errori[0]));
});
prova('testo che non è un piano', () => {
  assert.ok(/non è un piano/.test(P.analizza('{"formato":"altro"}', {}).errori[0]));
  assert.ok(/aggiorna l’app/.test(P.analizza('{"formato":"weekly-menu-piano","versione":2}', {}).errori[0]));
  assert.ok(/vuoto/.test(P.analizza('   ', {}).errori[0]));
});
prova('errori sui giorni e sui pasti', () => {
  const A = P.analizza(piano([giorno({
    merenda: { alimenti: [] },
    pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 0 }], alternative: [[{ nome: 'Riso basmati', grammi: 80 }], [{ nome: 'Riso basmati', grammi: 80 }], [{ nome: 'Riso basmati', grammi: 80 }]] },
    cena: { libero: true },
  }, { tipo: 'corsa', serata_impegnata: 'sì' }), { data: '2026-11-20', tipo: 'riposo', pasti: {} }]), { alimenti: anag() });
  const t = A.errori.join('\n');
  for (const atteso of ['"tipo" deve essere', 'serata_impegnata', 'merenda', '"grammi"', 'al massimo 2 alternative', 'stima', 'fuori dalle date del piano']) assert.ok(t.includes(atteso), atteso + '\n' + t);
});
prova('nessun limite di giorni: domenica più tutta la settimana dopo, anche a cavallo di mese e anno', () => {
  const giorni = (dal, n) => Array.from({ length: n }, (_, i) => giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 90 }] } }, { data: P.dateTra(dal, '2030-01-01')[i] }));
  let A = P.analizza(piano(giorni('2026-11-15', 8), { settimana: { dal: '2026-11-15', al: '2026-11-22' } }), { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []); assert.strictEqual(A.date.length, 8);
  const C = P.costruisci(A, {}, { alimenti: anag() });
  assert.deepStrictEqual(Object.keys(C.giorni).sort(), P.dateTra('2026-11-15', '2026-11-22'));
  assert.strictEqual(C.settimana.dal, '2026-11-15'); assert.strictEqual(C.settimana.al, '2026-11-22');
  A = P.analizza(piano(giorni('2026-12-20', 40), { settimana: { dal: '2026-12-20', al: '2027-01-28' } }), { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []); assert.strictEqual(A.date.length, 40); assert.strictEqual(A.giorni.length, 40);
  /* un giorno solo va bene */
  A = P.analizza(piano([giorno({})], { settimana: { dal: '2026-11-16', al: '2026-11-16' } }), {});
  assert.ok(!A.errori.some((e) => /giorni|date/.test(e)), A.errori.join());
});
prova('date del piano: devono essere valide e in ordine', () => {
  let A = P.analizza(piano([giorno({})], { settimana: { dal: '2026-11-20', al: '2026-11-16' } }), {});
  assert.ok(/"al" viene prima di "dal"/.test(A.errori.join()));
  A = P.analizza(piano([giorno({})], { settimana: { dal: '2026-11-16', al: '2026-02-30' } }), {});
  assert.ok(/nel formato AAAA-MM-GG/.test(A.errori.join()));
  assert.deepStrictEqual(P.dateTra('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepStrictEqual(P.dateTra('2026-11-16', 'boh'), []);
});
prova('piano nuovo sopra uno di prima: le schiscette dei giorni nuovi escono dalle preparazioni di prima', () => {
  const vecchio = { schema: 2, dal: '2026-11-30', al: '2026-12-06', preparazioni: [
    { data: '2026-11-29', piatti: [{ nome: 'Riso', alimenti: null, per: [{ data: '2026-11-30', pasto: 'pranzo' }, { data: '2026-12-01', pasto: 'pranzo' }] }] },
    { data: '2026-12-05', titolo: 'Sabato', piatti: [{ nome: 'Pollo', alimenti: null, per: [{ data: '2026-12-06', pasto: 'pranzo' }] }, { nome: 'Verdure', alimenti: null, per: [{ data: '2026-12-05', pasto: 'cena' }, { data: '2026-12-06', pasto: 'cena' }] }] },
    { data: '2026-12-06', piatti: [{ nome: 'Zuppa', alimenti: null, per: [{ data: '2026-12-06', pasto: 'cena' }] }] }] };
  const prima = JSON.stringify(vecchio);
  const t = P.togliGiorniDaPreparazioni(vecchio, P.dateTra('2026-12-06', '2026-12-13'));
  assert.strictEqual(t.cambiato, true); assert.strictEqual(JSON.stringify(vecchio), prima, 'il piano di prima non si tocca: si lavora su una copia');
  assert.strictEqual(t.settimana.preparazioni.length, 2);
  assert.deepStrictEqual(t.settimana.preparazioni[0].piatti[0].per.map((q) => q.data), ['2026-11-30', '2026-12-01']);
  assert.deepStrictEqual(t.settimana.preparazioni[1].piatti.map((x) => x.nome), ['Verdure']);
  assert.deepStrictEqual(t.settimana.preparazioni[1].piatti[0].per, [{ data: '2026-12-05', pasto: 'cena' }]);
  assert.strictEqual(P.togliGiorniDaPreparazioni(vecchio, ['2026-12-20']).cambiato, false);
});
prova('un giorno mancante è un avviso, non un errore', () => {
  const A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 90 }] } })], { settimana: { dal: '2026-11-16', al: '2026-11-17' } }), { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []); assert.ok(/17\/11/.test(A.avvisi.join()));
});

console.log('Riconoscimento degli alimenti');
prova('prima il codice a barre, poi il nome identico (maiuscole e accenti non contano)', () => {
  const A = P.analizza(piano([giorno({ colazione: { alimenti: [{ nome: 'Yogurt bianco', codice_a_barre: '2000000000015', grammi: 200 }, { nome: 'PETTO di pollo', grammi: 150 }] } })]), { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []);
  const C = P.costruisci(A, {}, { alimenti: anag() });
  assert.deepStrictEqual(Object.values(C.giorni['2026-11-16'].pasti.colazione.alimenti).map((e) => e.cibo), ['yogurt-greco-0', 'petto-di-pollo']);
  assert.deepStrictEqual(A.riferimenti.map((r) => r.esito.tipo).sort(), ['codice', 'nome']);
});
prova('nome solo simile: chiede; sì → lo stesso alimento', () => {
  const A = P.analizza(piano([giorno({ cena: { alimenti: [{ nome: 'Pollo', grammi: 150 }] } })]), { alimenti: anag() });
  assert.strictEqual(A.domande.length, 1); assert.strictEqual(A.domande[0].candidato, 'petto-di-pollo');
  assert.strictEqual(P.stato(A, {}).pronto, false);
  assert.throws(() => P.costruisci(A, {}, { alimenti: anag() }));
  const R = { [A.domande[0].chiave]: true };
  assert.strictEqual(P.stato(A, R).pronto, true);
  assert.strictEqual(P.costruisci(A, R, { alimenti: anag() }).giorni['2026-11-16'].pasti.cena.alimenti.i0.cibo, 'petto-di-pollo');
});
prova('nome simile, risposta no e niente valori: errore', () => {
  const A = P.analizza(piano([giorno({ cena: { alimenti: [{ nome: 'Pollo', grammi: 150 }] } })]), { alimenti: anag() });
  const st = P.stato(A, { [A.domande[0].chiave]: false });
  assert.strictEqual(st.pronto, false); assert.ok(/alimenti nuovi/.test(st.errori[0]));
});
prova('alimento nuovo simile a uno esistente: chiede; no → lo crea, sì → completa senza toccare i valori', () => {
  const testo = piano([giorno({ colazione: { alimenti: [{ nome: 'Yogurt greco 0% Fage', grammi: 170 }] } })],
    { alimenti_nuovi: [nuovo('Yogurt greco 0% Fage', { confezione_g: 500, foto: 'https://images.openfoodfacts.org/x.jpg' })] });
  const A = P.analizza(testo, { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []); assert.strictEqual(A.domande.length, 1); assert.strictEqual(A.domande[0].haValori, true);
  const no = P.costruisci(A, { [A.domande[0].chiave]: false }, { alimenti: anag() });
  assert.ok(no.alimentiNuovi['yogurt-greco-0-fage']);
  assert.strictEqual(no.giorni['2026-11-16'].pasti.colazione.alimenti.i0.cibo, 'yogurt-greco-0-fage');
  const si = P.costruisci(A, { [A.domande[0].chiave]: true }, { alimenti: anag() });
  assert.deepStrictEqual(si.alimentiNuovi, {});
  assert.deepStrictEqual(si.completamenti['yogurt-greco-0'], { foto: 'https://images.openfoodfacts.org/x.jpg', confezione_g: 500 });
  assert.strictEqual(si.giorni['2026-11-16'].pasti.colazione.alimenti.i0.cibo, 'yogurt-greco-0');
  assert.ok(/valori del piano sono diversi/.test(si.avvisi.join()));
});
prova('alimento «nuovo» con un codice a barre già in anagrafica: nessun doppione', () => {
  const A = P.analizza(piano([giorno({ colazione: { alimenti: [{ nome: 'Skyr', codice_a_barre: '2000000000015', grammi: 170 }] } })],
    { alimenti_nuovi: [nuovo('Skyr', { codice_a_barre: '2000000000015', per_100g: { kcal: 57, grassi: 0.2, carboidrati: 3.6, fibre: 0, proteine: 10 } })] }), { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []); assert.strictEqual(A.domande.length, 0);
  const C = P.costruisci(A, {}, { alimenti: anag() });
  assert.deepStrictEqual(C.alimentiNuovi, {}); assert.strictEqual(C.giorni['2026-11-16'].pasti.colazione.alimenti.i0.cibo, 'yogurt-greco-0');
});
prova('lo stesso alimento nuovo due volte: errore', () => {
  const A = P.analizza(piano([giorno({})], { alimenti_nuovi: [nuovo('Feta'), nuovo('feta')] }), {});
  assert.ok(/due volte/.test(A.errori.join()));
});
prova('alimento sconosciuto senza valori: errore, con un suggerimento se c’è un nome vicino', () => {
  const A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Quinoa', grammi: 80 }, { nome: 'Fetta light', grammi: 50 }] } })], { alimenti_nuovi: [nuovo('Feta light')] }), { alimenti: anag() });
  const t = A.errori.join('\n');
  assert.ok(/«Quinoa» non è in anagrafica/.test(t)); assert.ok(/forse intendevi «Feta light»/.test(t));
});
prova('un id già usato non viene riusato', () => {
  const a = anag(); a.feta = { nome: 'Formaggio greco', per_100g: {}, fonte: 'importazione' };
  const A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Feta', grammi: 50 }] } })], { alimenti_nuovi: [nuovo('Feta')] }), { alimenti: a });
  const C = P.costruisci(A, {}, { alimenti: a });
  assert.ok(C.alimentiNuovi['feta-2']); assert.strictEqual(C.giorni['2026-11-16'].pasti.pranzo.alimenti.i0.cibo, 'feta-2');
});
prova('valori impossibili e link della foto non valido: avvisi', () => {
  const A = P.analizza(piano([giorno({})], { alimenti_nuovi: [nuovo('Strano', { per_100g: { kcal: 50, grassi: 0, carboidrati: 60, fibre: 0, proteine: 60 }, foto: 'www.esempio.it/x.jpg' })] }), {});
  const t = A.avvisi.join('\n');
  assert.ok(/troppo alti/.test(t)); assert.ok(/non tornano/.test(t)); assert.ok(/foto non è valido/.test(t));
});

console.log('Settimana già presente');
prova('sostituendo, i pasti già mangiati restano com’erano', () => {
  const vecchio = P.giornoVuoto('palestra');
  vecchio.pasti.colazione = { nome: 'Colazione', ora: '07:30', mangiato: true, alimenti: { b1: { cibo: 'yogurt-greco-0', g: 250 } } };
  vecchio.pasti.pranzo.alimenti = { b2: { cibo: 'riso-basmati', g: 100 } };
  vecchio.pasti.xextra = { nome: 'Spuntino serale', ora: '22:00', mangiato: false, extra: true, alimenti: {} };
  assert.strictEqual(P.haContenuto(vecchio), true); assert.strictEqual(P.haContenuto(P.giornoVuoto()), false);
  const nuovoG = P.giornoVuoto('riposo'); nuovoG.pasti.colazione.alimenti = { i0: { cibo: 'petto-di-pollo', g: 100 } }; nuovoG.pasti.pranzo.alimenti = { i0: { cibo: 'petto-di-pollo', g: 150 } };
  const r = P.sostituisci(vecchio, nuovoG);
  assert.strictEqual(r.tipo, 'riposo');
  assert.deepStrictEqual(r.pasti.colazione, vecchio.pasti.colazione);
  assert.strictEqual(r.pasti.pranzo.alimenti.i0.cibo, 'petto-di-pollo'); assert.ok(!r.pasti.pranzo.alimenti.b2);
  assert.ok(!r.pasti.xextra);
});

console.log('Lista della spesa');
const giornataSpesa = () => {
  const d = P.giornoVuoto();
  d.pasti.colazione.alimenti = { i0: { cibo: 'yogurt-greco-0', g: 250 } };
  d.pasti.pranzo.alimenti = { i0: { cibo: 'riso-basmati', g: 1200 }, i1: { cibo: 'sconosciuto', g: 30 } };
  d.pasti.pranzo.alternative = { v1: { alimenti: { i0: { cibo: 'petto-di-pollo', g: 500 } } } };
  d.pasti.spuntino_mattina.alimenti = { i0: { cibo: 'petto-di-pollo', g: 100 } }; d.pasti.spuntino_mattina.mangiato = true;
  d.pasti.cena = { nome: 'Cena', ora: '20:00', mangiato: false, libero: true, stima: { kcal: 900 }, alimenti: {} };
  return d;
};
prova('senza pasti liberi, alternative e pasti già mangiati; confezioni arrotondate per eccesso', () => {
  const r = P.righeSpesa([giornataSpesa()], anag());
  assert.deepStrictEqual(r.map((x) => x.testo), ['Yogurt greco 0%, 250 g', '2 × Riso basmati, 1 kg', 'sconosciuto, 30 g']);
  assert.deepStrictEqual(r.map((x) => x.reparto), [P.BANCO, 'Altro', 'Altro']);
});
prova('rigenerare sostituisce solo le righe «dal piano» e conserva le spunte uguali', () => {
  let s = { schema: 2, righe: { m1: { testo: 'Detersivo', fatta: false, dal_piano: false } } };
  s = P.aggiornaSpesa(s, P.righeSpesa([giornataSpesa()], anag()));
  assert.strictEqual(Object.keys(s.righe).length, 4);
  const riso = Object.values(s.righe).find((r) => r.cibo === 'riso-basmati'); riso.fatta = true;
  const yog = Object.values(s.righe).find((r) => r.cibo === 'yogurt-greco-0'); yog.fatta = true;
  const d = giornataSpesa(); d.pasti.colazione.alimenti.i0.g = 300;
  s = P.aggiornaSpesa(s, P.righeSpesa([d], anag()));
  assert.strictEqual(s.righe.m1.testo, 'Detersivo');
  assert.strictEqual(Object.values(s.righe).find((r) => r.cibo === 'riso-basmati').fatta, true);
  assert.strictEqual(Object.values(s.righe).find((r) => r.cibo === 'yogurt-greco-0').fatta, false);
  assert.strictEqual(Object.values(s.righe).filter((r) => r.dal_piano).length, 3);
});

console.log('Intervalli e stato dei valori');
const IV = { kcal: { min: 2400, max: 2600 }, grassi: { min: 60, max: 75 }, carboidrati: { min: 280, max: 300 }, fibre: { min: 25, max: 35 }, proteine: { min: 135, max: 150 } };
const st = (tot) => Object.fromEntries(P.valuta(tot, IV, P.VICINO).map((x) => [x.chiave, x.stato]));
prova('dentro l’intervallo: in obiettivo, anche ai bordi', () => {
  assert.deepStrictEqual(st({ kcal: 2400, grassi: 60, carboidrati: 290, fibre: 35, proteine: 150 }), { kcal: 'dentro', grassi: 'dentro', carboidrati: 'dentro', fibre: 'dentro', proteine: 'dentro' });
  assert.strictEqual(st({ kcal: 2399.6, grassi: 60, carboidrati: 290, fibre: 30, proteine: 150.4 }).kcal, 'dentro');
});
prova('vicino: fino al 5% per le calorie e al 10% per i macro, sul limite superato', () => {
  assert.deepStrictEqual(st({ kcal: 2280, grassi: 82, carboidrati: 330, fibre: 23, proteine: 122 }), { kcal: 'vicino', grassi: 'vicino', carboidrati: 'vicino', fibre: 'vicino', proteine: 'vicino' });
  assert.deepStrictEqual(st({ kcal: 2279, grassi: 83, carboidrati: 331, fibre: 22, proteine: 121 }), { kcal: 'lontano', grassi: 'lontano', carboidrati: 'lontano', fibre: 'lontano', proteine: 'lontano' });
  assert.strictEqual(st({ kcal: 2730, grassi: 70, carboidrati: 290, fibre: 30, proteine: 165 }).kcal, 'vicino');
  assert.strictEqual(st({ kcal: 2731, grassi: 70, carboidrati: 290, fibre: 30, proteine: 166 }).proteine, 'lontano');
});
prova('il motivo, scritto: quanto manca al minimo o quanto sei oltre il massimo', () => {
  const val = P.valuta({ kcal: 2100, grassi: 70, carboidrati: 290, fibre: 30, proteine: 160 }, IV, P.VICINO);
  assert.deepStrictEqual(P.lontani(val).map(P.descriviStato), ['calorie 300 kcal sotto il minimo']);
  /* l'ordine è quello delle etichette: le proteine sono l'ultimo valore */
  assert.strictEqual(P.descriviStato(val[4]), 'proteine 10 g oltre il massimo');
  assert.strictEqual(val[4].stato, 'vicino');
});
prova('percentuali di «vicino» lette da obiettivi.json', () => {
  const V = P.vicinoDi({ vicino: { kcal_percento: 3, macro_percento: 'boh' } });
  assert.deepStrictEqual(V, { kcal_percento: 3, macro_percento: 10 });
  assert.strictEqual(P.valuta({ kcal: 2320, grassi: 70, carboidrati: 290, fibre: 30, proteine: 140 }, IV, V)[0].stato, 'lontano');
});
const R2 = (min, max) => ({ min, max });
prova('intervalli per tipo di giornata, con riposo se il tipo non esiste', () => {
  assert.deepStrictEqual(P.intervalliDi({ tipo: 'palestra' }, P.OBIETTIVI_INIZIALI).carboidrati, { min: 270, max: 300 });
  assert.deepStrictEqual(P.intervalliDi({ tipo: 'boh' }, P.OBIETTIVI_INIZIALI).kcal, { min: 2000, max: 2200 });
  /* un tipo che c'è solo nei dati di chi usa l'app (non tra quelli di partenza) vale lo stesso */
  const mio = { tipi: { corsa: { nome: 'Corsa', kcal: R2(2500, 2700) } } };
  assert.deepStrictEqual(P.intervalliDi({ tipo: 'corsa' }, mio).kcal, { min: 2500, max: 2700 });
});
prova('obiettivi di prima: quelli inventati si sostituiscono, quelli cambiati diventano intervalli', () => {
  const v2 = { schema: 2, tipi: {
    riposo: { nome: 'Riposo', kcal: 2400, grassi: 80, carboidrati: 265, fibre: 30, proteine: 145 },
    palestra: { nome: 'Palestra', kcal: 2700, grassi: 80, carboidrati: 335, fibre: 30, proteine: 150 },
    apnea: { nome: 'Apnea', kcal: 2550, grassi: 80, carboidrati: 300, fibre: 30, proteine: 145 } } };
  const a = P.migraObiettivi(clona(v2));
  assert.strictEqual(a.come, 'nuovi'); assert.deepStrictEqual(a.obiettivi, P.OBIETTIVI_INIZIALI);
  const cambiati = clona(v2); cambiati.tipi.riposo.kcal = 2500;
  const b = P.migraObiettivi(cambiati);
  assert.strictEqual(b.come, 'convertiti'); assert.strictEqual(b.obiettivi.schema, 3);
  assert.deepStrictEqual(b.obiettivi.tipi.riposo.kcal, { min: 2375, max: 2625 });
  assert.deepStrictEqual(b.obiettivi.tipi.riposo.proteine, { min: 145, max: 160 });
  assert.strictEqual(P.migraObiettivi(P.OBIETTIVI_INIZIALI).come, null);
});

console.log('Sezioni della spesa e ordine ricordato');
prova('i reparti di prima diventano le 5 sezioni', () => {
  assert.deepStrictEqual(P.REPARTI, ['Frutta e verdura', 'Pesce', 'Salumi, formaggi, latticini e uova', 'Carne', 'Altro']);
  const casi = { 'Latticini e uova': P.BANCO, 'Salumi e formaggi': P.BANCO, 'Dispensa': 'Altro', 'Pane e forno': 'Altro', 'Surgelati': 'Altro', 'Bevande': 'Altro', 'Pesce': 'Pesce', 'boh': 'Altro', '': 'Altro' };
  for (const [da, a] of Object.entries(casi)) assert.strictEqual(P.repartoDi(da), a, da);
  const m = P.migraAlimenti({ schema: 2, alimenti: { x: { nome: 'X', reparto: 'Dispensa' }, y: { nome: 'Y', reparto: 'Latticini e uova' } } });
  assert.strictEqual(m.cambiato, true); assert.strictEqual(m.alimenti.schema, 5); assert.deepStrictEqual(m.alimenti.reparti, P.REPARTI);
  assert.deepStrictEqual([m.alimenti.alimenti.x.reparto, m.alimenti.alimenti.y.reparto], ['Altro', P.BANCO]);
  assert.strictEqual(P.migraAlimenti(m.alimenti).cambiato, false);
});
prova('un piano con i reparti vecchi si importa senza avvisi, già convertito', () => {
  const A = P.analizza(piano([giorno({})], { alimenti_nuovi: [nuovo('Pane nero', { reparto: 'Pane e forno' }), nuovo('Strano', { reparto: 'Ferramenta' })] }), {});
  assert.deepStrictEqual(A.nuovi.map((n) => n.reparto), ['Altro', 'Altro']);
  assert.strictEqual(A.avvisi.filter((x) => /reparto/.test(x)).length, 1);
});
const anagSpesa = () => ({
  mela: { nome: 'Mela', reparto: 'Frutta e verdura' }, banana: { nome: 'Banana', reparto: 'Frutta e verdura' },
  yogurt: { nome: 'Yogurt', reparto: 'Latticini e uova' }, riso: { nome: 'Riso', reparto: 'Dispensa' }, pollo: { nome: 'Pollo', reparto: 'Carne' },
});
const righeDi = (ids, an) => ids.map((id) => ({ cibo: id, reparto: P.repartoDi(an[id].reparto), testo: an[id].nome + ' · 100 g' }));
const vista = (s, an) => P.vistaSpesa(s, an).map((v) => v.sezione + ': ' + v.righe.map(([, r]) => r.testo.split(' ·')[0]).join(', '));
prova('un piano nuovo: le righe dal piano si rifanno da capo (né somma né doppioni), le righe scritte a mano restano', () => {
  const an = anagSpesa();
  let s = P.aggiornaSpesa({ schema: 4, righe: {} }, righeDi(['mela', 'banana'], an), '2026-11-30', true);
  s = P.aggiungiRiga(s, 'm1', 'Detersivo', 'Altro');
  /* piano nuovo da domenica: solo banana (con altri grammi) e riso */
  const nuove = righeDi(['banana', 'riso'], an); nuove[0].g = 300;
  s = P.aggiornaSpesa(s, nuove, '2026-12-06', true);
  const dalPiano = Object.values(s.righe).filter((r) => r.dal_piano);
  assert.deepStrictEqual(dalPiano.map((r) => r.cibo).sort(), ['banana', 'riso']);
  assert.strictEqual(dalPiano.find((r) => r.cibo === 'banana').g, 300);
  assert.ok(Object.values(s.righe).some((r) => !r.dal_piano && r.testo === 'Detersivo'));
  assert.strictEqual(s.piano, '2026-12-06');
});
prova('la spesa di prima passa alla versione 4: righe a mano in «Altro», reparti convertiti', () => {
  const v2 = { schema: 2, righe: {
    p000: { testo: 'Mela · 1 kg', fatta: true, dal_piano: true, cibo: 'mela', reparto: 'Frutta e verdura', ordine: 0 },
    p001: { testo: 'Riso · 1 kg', fatta: false, dal_piano: true, cibo: 'riso', reparto: 'Dispensa', ordine: 1 },
    m1: { testo: 'Detersivo', fatta: false, dal_piano: false } } };
  const s = P.migraSpesa(v2);
  assert.strictEqual(s.schema, 4); assert.ok(!('sezioni' in s));
  assert.strictEqual(s.righe.p000.fatta, true); assert.strictEqual(s.righe.m1.sezione, 'Altro');
  assert.deepStrictEqual(s.posti.Altro, ['c:riso', 'r:m1']);
  assert.ok(!('reparto' in s.righe.p000) && !('ordine' in s.righe.p001));
});
prova('trascinare righe e sezioni: l’ordine resta, e un alimento spostato cambia reparto', () => {
  const an = anagSpesa();
  let s = P.aggiornaSpesa({ schema: 4, righe: {} }, righeDi(['mela', 'banana', 'yogurt', 'riso', 'pollo'], an));
  s = P.aggiungiRiga(s, 'm1', 'Detersivo');
  assert.deepStrictEqual(vista(s, an), ['Frutta e verdura: Mela, Banana', 'Pesce: ', P.BANCO + ': Yogurt', 'Carne: Pollo', 'Altro: Riso, Detersivo']);
  /* Carne prima della frutta, banana prima della mela, lo yogurt in «Altro» dopo il detersivo */
  const r = P.ordinaSpesa(s, [
    { sezione: 'Carne', chiavi: ['c:pollo'] }, { sezione: 'Frutta e verdura', chiavi: ['c:banana', 'c:mela'] }, { sezione: 'Pesce', chiavi: [] },
    { sezione: P.BANCO, chiavi: [] }, { sezione: 'Altro', chiavi: ['c:riso', 'r:m1', 'c:yogurt'] }], an);
  assert.deepStrictEqual(r.alimentiSpostati, [{ cibo: 'yogurt', sezione: 'Altro' }]);
  an.yogurt.reparto = 'Altro'; /* l'app aggiorna l'anagrafica e l'ordine dei reparti */
  assert.deepStrictEqual(r.reparti, ['Carne', 'Frutta e verdura', 'Pesce', P.BANCO, 'Altro']);
  P.impostaReparti(r.reparti);
  try { assert.deepStrictEqual(vista(r.spesa, an), ['Carne: Pollo', 'Frutta e verdura: Banana, Mela', 'Pesce: ', P.BANCO + ': ', 'Altro: Riso, Detersivo, Yogurt']); } finally { P.impostaReparti(P.REPARTI); }
});
prova('la settimana dopo: chi c’era torna al suo posto, i nuovi vanno in fondo alla loro sezione', () => {
  const an = anagSpesa(); an.kiwi = { nome: 'Kiwi', reparto: 'Frutta e verdura' };
  let s = P.aggiornaSpesa({ schema: 4, righe: {} }, righeDi(['mela', 'banana', 'riso'], an));
  s = P.ordinaSpesa(s, [{ sezione: 'Frutta e verdura', chiavi: ['c:banana', 'c:mela'] }, { sezione: 'Altro', chiavi: ['c:riso'] }], an).spesa;
  /* settimana senza mela: la banana resta prima */
  s = P.aggiornaSpesa(s, righeDi(['banana', 'riso'], an));
  assert.deepStrictEqual(vista(s, an)[0], 'Frutta e verdura: Banana');
  /* ritorna la mela, e arriva il kiwi: la mela al suo posto dopo la banana, il kiwi in fondo */
  s = P.aggiornaSpesa(s, righeDi(['kiwi', 'mela', 'banana', 'riso'], an));
  assert.deepStrictEqual(vista(s, an)[0], 'Frutta e verdura: Banana, Mela, Kiwi');
  /* trascinare con la mela assente non perde il suo posto ricordato */
  s = P.aggiornaSpesa(s, righeDi(['kiwi', 'banana'], an));
  s = P.ordinaSpesa(s, [{ sezione: 'Frutta e verdura', chiavi: ['c:kiwi', 'c:banana'] }], an).spesa;
  assert.ok(s.posti['Frutta e verdura'].includes('c:mela'));
  s = P.aggiornaSpesa(s, righeDi(['kiwi', 'banana', 'mela'], an));
  assert.deepStrictEqual(vista(s, an)[0], 'Frutta e verdura: Kiwi, Banana, Mela');
});

console.log('Consigli');
const AN = {
  pollo: { nome: 'Petto di pollo', per_100g: { kcal: 108, grassi: 1.5, carboidrati: 0, fibre: 0, proteine: 23 }, porzione_g: 150 },
  riso: { nome: 'Riso', per_100g: { kcal: 350, grassi: 0.8, carboidrati: 77, fibre: 1.5, proteine: 8 }, porzione_g: 80 },
  olio: { nome: 'Olio', per_100g: { kcal: 899, grassi: 99.9, carboidrati: 0, fibre: 0, proteine: 0 }, porzione_g: 10 },
  mela: { nome: 'Mela', per_100g: { kcal: 52, grassi: 0.2, carboidrati: 13.8, fibre: 2.4, proteine: 0.3 }, porzione_g: 180 },
  shake: { nome: 'Plenny Protein', per_100g: { kcal: 391, grassi: 8, carboidrati: 8.6, fibre: 4.6, proteine: 71.4 }, porzione_g: 35 },
};
const IVc = { kcal: { min: 2400, max: 2600 }, grassi: { min: 60, max: 75 }, carboidrati: { min: 280, max: 300 }, fibre: { min: 25, max: 35 }, proteine: { min: 135, max: 150 } };
const giornoC = (pasti) => { const d = P.giornoVuoto(); for (const [pid, voci] of Object.entries(pasti)) { d.pasti[pid].alimenti = {}; voci.forEach(([c, g], i) => { d.pasti[pid].alimenti['i' + i] = { cibo: c, g }; }); } return d; };
const cons = (d, extra) => P.consigli(d, Object.assign({ alimenti: AN, intervalli: IVc, vicino: P.VICINO, uso: { conta: {}, pasto: {} } }, extra || {}));
prova('negli intervalli: nessuna mossa', () => {
  const d = giornoC({ pranzo: [['riso', 300], ['pollo', 380], ['olio', 50]], cena: [['mela', 1000]] });
  const t = P.totaleGiorno(d, AN); const iv = {};
  for (const k of P.MACRO) iv[k] = { min: Math.floor(t[k] * 0.95), max: Math.ceil(t[k] * 1.05) };
  assert.ok(P.valuta(t, iv, P.VICINO).every((x) => x.stato === 'dentro'));
  assert.deepStrictEqual(cons(d, { intervalli: iv }).mosse, []);
});
prova('fino a 3 mosse, solo su pasti non mangiati e non liberi', () => {
  const d = giornoC({ colazione: [['riso', 100]], pranzo: [['riso', 150], ['pollo', 200]], cena: [['riso', 100], ['pollo', 150], ['olio', 20]] });
  d.pasti.colazione.mangiato = true;
  d.pasti.spuntino_pomeriggio = { nome: 'Spuntino', ora: '16:30', mangiato: false, libero: true, stima: { kcal: 300, grassi: 10, carboidrati: 40, fibre: 2, proteine: 10 }, alimenti: {} };
  const c = cons(d);
  assert.ok(c.mosse.length >= 1 && c.mosse.length <= 3);
  assert.ok(c.mosse.every((m) => m.pasto !== 'colazione' && m.pasto !== 'spuntino_pomeriggio'), JSON.stringify(c.mosse));
  assert.ok(c.mosse.every((m) => m.cibo !== 'shake'));
});
prova('«Altri consigli»: mosse diverse da quelle già viste', () => {
  const d = giornoC({ pranzo: [['riso', 150], ['pollo', 200]], cena: [['riso', 100], ['pollo', 150], ['olio', 20]] });
  const a = cons(d); const b = cons(d, { escludi: a.mosse.map((m) => m.chiave) });
  assert.ok(b.mosse.length > 0);
  assert.ok(b.mosse.every((m) => !a.mosse.some((x) => x.chiave === m.chiave)));
});
prova('lo shake solo se le proteine sono lontane e con il cibo non si arriva', () => {
  /* proteine lontane ma il pollo può crescere: niente shake */
  const d1 = giornoC({ pranzo: [['riso', 160], ['pollo', 150]], cena: [['riso', 150], ['pollo', 100], ['olio', 30]] });
  const c1 = cons(d1);
  assert.ok(P.lontani(c1.prima).some((x) => x.chiave === 'proteine'));
  assert.strictEqual(c1.shake, false); assert.ok(c1.mosse.every((m) => m.cibo !== 'shake'));
  /* l'unico pasto aperto ha solo mela: senza shake le proteine restano lontane */
  const d2 = giornoC({ colazione: [['riso', 300], ['olio', 40]], pranzo: [['riso', 200], ['pollo', 150]], spuntino_pomeriggio: [['mela', 180]] });
  d2.pasti.colazione.mangiato = true; d2.pasti.pranzo.mangiato = true;
  const c2 = P.consigli(d2, { alimenti: { riso: AN.riso, pollo: AN.pollo, olio: AN.olio, mela: AN.mela, shake: AN.shake }, intervalli: IVc, vicino: P.VICINO, uso: { conta: {}, pasto: {} } });
  assert.strictEqual(c2.shake, true); assert.ok(c2.mosse.some((m) => m.cibo === 'shake' && m.tipo === 'aggiungi'));
  assert.ok(P.eShake(AN.shake) && !P.eShake(AN.pollo));
});

console.log('Cancellare righe della spesa');
prova('una riga cancellata torna con «Annulla», al suo posto', () => {
  const an = anagSpesa();
  let s = P.aggiornaSpesa({ schema: 4, righe: {} }, righeDi(['mela', 'banana', 'riso'], an), '2026-11-23', true);
  s = P.aggiungiRiga(s, 'm1', 'Detersivo');
  const ids = Object.entries(s.righe).filter(([, r]) => r.cibo === 'banana' || r.testo === 'Detersivo').map(([id]) => id);
  const t = P.togliRighe(s, ids);
  assert.strictEqual(t.tolte.length, 2); assert.deepStrictEqual(vista(t.spesa, an).filter((x) => !x.endsWith(': ')), ['Frutta e verdura: Mela', 'Altro: Riso']);
  const r = P.rimettiRighe(t.spesa, t.tolte);
  assert.deepStrictEqual(vista(r, an).filter((x) => !x.endsWith(': ')), ['Frutta e verdura: Mela, Banana', 'Altro: Riso, Detersivo']);
  assert.ok(!r.tolte);
});
prova('una riga «dal piano» cancellata non torna rigenerando, torna con un piano nuovo', () => {
  const an = anagSpesa();
  let s = P.aggiornaSpesa({ schema: 4, righe: {} }, righeDi(['mela', 'banana'], an), '2026-11-23', true);
  s = P.togliRighe(s, Object.keys(s.righe).filter((id) => s.righe[id].cibo === 'banana')).spesa;
  s = P.aggiornaSpesa(s, righeDi(['mela', 'banana'], an), '2026-11-23');
  assert.deepStrictEqual(vista(s, an)[0], 'Frutta e verdura: Mela');
  s = P.aggiornaSpesa(s, righeDi(['mela', 'banana'], an), '2026-11-30', true);
  assert.deepStrictEqual(vista(s, an)[0], 'Frutta e verdura: Mela, Banana');
});

console.log('Reparti modificabili');
prova('la prima volta i reparti vengono dall’ordine della spesa di prima, «Altro» sempre presente', () => {
  const m = P.migraAlimenti({ schema: 4, alimenti: { x: { nome: 'X', reparto: 'Carne' } } }, ['Carne', 'Pesce', 'Altro', 'Frutta e verdura', P.BANCO]);
  assert.deepStrictEqual(m.alimenti.reparti, ['Carne', 'Pesce', 'Altro', 'Frutta e verdura', P.BANCO]);
  assert.deepStrictEqual(P.repartiValidi(['Pane', 'pane', ' Bevande ', 42]), ['Pane', 'Bevande', 'Altro']);
  assert.strictEqual(P.migraAlimenti(m.alimenti).cambiato, false);
});
prova('rinominare ed eliminare un reparto: alimenti e righe seguono, «Altro» non si tocca', () => {
  const fa = { schema: 5, reparti: ['Frutta e verdura', 'Pesce', 'Altro'], alimenti: { mela: { nome: 'Mela', reparto: 'Frutta e verdura' }, orata: { nome: 'Orata', reparto: 'Pesce' } } };
  let sp = { schema: 4, posti: { 'Frutta e verdura': ['c:mela'], Pesce: ['c:orata', 'r:m1'], Altro: ['r:m2'] }, righe: {
    p0: { testo: 'Mela', fatta: false, dal_piano: true, cibo: 'mela' }, p1: { testo: 'Orata', fatta: false, dal_piano: true, cibo: 'orata' },
    m1: { testo: 'Ghiaccio', fatta: false, dal_piano: false, sezione: 'Pesce' }, m2: { testo: 'Sapone', fatta: false, dal_piano: false, sezione: 'Altro' } } };
  const r = P.rinominaReparto(fa, sp, 'Frutta e verdura', 'Ortofrutta');
  assert.deepStrictEqual(r.alimenti.reparti, ['Ortofrutta', 'Pesce', 'Altro']); assert.strictEqual(r.alimenti.alimenti.mela.reparto, 'Ortofrutta');
  assert.deepStrictEqual(r.spesa.posti.Ortofrutta, ['c:mela']);
  assert.throws(() => P.rinominaReparto(fa, sp, 'Altro', 'Varie')); assert.throws(() => P.rinominaReparto(fa, sp, 'Pesce', 'frutta e verdura '));
  const e = P.eliminaReparto(r.alimenti, r.spesa, 'Pesce');
  assert.deepStrictEqual(e.alimenti.reparti, ['Ortofrutta', 'Altro']); assert.strictEqual(e.alimenti.alimenti.orata.reparto, 'Altro'); assert.strictEqual(e.spostati, 1);
  assert.deepStrictEqual(e.spesa.posti.Altro, ['r:m2', 'c:orata', 'r:m1']); assert.strictEqual(e.spesa.righe.m1.sezione, 'Altro');
  assert.throws(() => P.eliminaReparto(fa, sp, 'Altro'));
  assert.deepStrictEqual(P.aggiungiReparto(fa, 'Bevande').reparti, ['Frutta e verdura', 'Pesce', 'Bevande', 'Altro']);
  assert.throws(() => P.aggiungiReparto(fa, 'pesce'));
  P.impostaReparti(e.alimenti.reparti);
  try {
    assert.deepStrictEqual(P.vistaSpesa(e.spesa, e.alimenti.alimenti).map((v) => v.sezione + ': ' + v.righe.map(([, x]) => x.testo).join(', ')), ['Ortofrutta: Mela', 'Altro: Sapone, Orata, Ghiaccio']);
    assert.strictEqual(P.repartoDi('Pesce'), 'Altro'); assert.strictEqual(P.repartoDi('Latticini'), 'Altro');
  } finally { P.impostaReparti(P.REPARTI); }
});

console.log('Unità di misura');
const uova = { nome: 'Uova', per_100g: { kcal: 143, grassi: 9.5, carboidrati: 0.7, fibre: 0, proteine: 12.6 }, porzione_g: 110, confezione_g: 330, unita: { singolare: 'uovo', plurale: 'uova', peso_g: 55 } };
prova('pezzi interi o mezzi si leggono nell’unità, gli altri anche in grammi', () => {
  assert.strictEqual(P.quantitaDi(uova, 110), '2 uova'); assert.strictEqual(P.quantitaDi(uova, 55), '1 uovo');
  assert.strictEqual(P.quantitaDi(uova, 82.5), '1,5 uova'); assert.strictEqual(P.quantitaDi(uova, 112), '2 uova');
  assert.strictEqual(P.quantitaDi(uova, 130), '130 g (circa 2 uova)'); assert.strictEqual(P.quantitaDi(uova, 20), '20 g (meno di 1 uovo)');
  assert.strictEqual(P.quantitaDi({ unita: 'ml' }, 250), '250 ml'); assert.strictEqual(P.quantitaDi({}, 170), '170 g');
  assert.strictEqual(P.passoDi(uova), 55); assert.strictEqual(P.passoDi({ porzione_g: 170 }), 170); assert.strictEqual(P.passoDi({}), 100);
  assert.strictEqual(P.inUnita(uova, 110), 2); assert.strictEqual(P.daUnita(uova, 3), 165); assert.strictEqual(P.daUnita({}, 80), 80);
});
prova('unità nell’importazione: facoltativa, controllata, e nella spesa', () => {
  const A = P.analizza(piano([giorno({})], { alimenti_nuovi: [nuovo('Uova', { unita: { singolare: 'uovo', plurale: 'uova', peso_g: 55 } }), nuovo('Latte', { unita: 'ml' }), nuovo('Strano', { unita: { singolare: 'x' } })] }), {});
  assert.deepStrictEqual(A.nuovi.map((n) => n.unita), [{ singolare: 'uovo', plurale: 'uova', peso_g: 55 }, 'ml', undefined]);
  assert.strictEqual(A.avvisi.filter((x) => /unita/.test(x)).length, 1);
  const r = P.righeSpesa([{ pasti: { colazione: { alimenti: { a: { cibo: 'u', g: 330 }, b: { cibo: 'u', g: 330 } } } } }], { u: uova });
  assert.strictEqual(r[0].testo, '2 × Uova, 6 uova');
});

console.log('Ricerca tollerante');
const DISPENSA = {
  a: { nome: 'Uovo intero', reparto: P.BANCO }, b: { nome: 'Albume d’uovo', reparto: P.BANCO }, c: { nome: 'Uova', reparto: P.BANCO },
  d: { nome: 'Yogurt greco 0% Fage', reparto: P.BANCO }, e: { nome: 'Mela Golden', reparto: 'Frutta e verdura' }, f: { nome: 'Pomodori ciliegini', reparto: 'Frutta e verdura' },
  g: { nome: 'Petto di pollo', reparto: 'Carne' }, h: { nome: 'Caffè', reparto: 'Altro' },
};
const trova = (q) => P.cerca(q, DISPENSA).map((id) => DISPENSA[id].nome);
prova('«uovo» trova uovo, albume d’uovo e uova; singolare e plurale, accenti, maiuscole', () => {
  assert.deepStrictEqual(trova('uovo').sort(), ['Albume d’uovo', 'Uova', 'Uovo intero'].sort());
  assert.deepStrictEqual(trova('UOVA').sort(), ['Albume d’uovo', 'Uova', 'Uovo intero'].sort());
  assert.deepStrictEqual(trova('mele'), ['Mela Golden']); assert.deepStrictEqual(trova('pomodoro'), ['Pomodori ciliegini']);
  assert.deepStrictEqual(trova('caffe'), ['Caffè']); assert.deepStrictEqual(trova('fage'), ['Yogurt greco 0% Fage']);
});
prova('parti di parola, più parole, errori di battitura, reparto', () => {
  assert.deepStrictEqual(trova('yog'), ['Yogurt greco 0% Fage']); assert.deepStrictEqual(trova('gre yog'), ['Yogurt greco 0% Fage']);
  assert.deepStrictEqual(trova('yougrt'), ['Yogurt greco 0% Fage']); assert.deepStrictEqual(trova('pettto'), ['Petto di pollo']);
  assert.deepStrictEqual(trova('carne'), ['Petto di pollo']); assert.deepStrictEqual(trova('zzz'), []);
  assert.strictEqual(trova('').length, 8); assert.strictEqual(trova('uova')[0], 'Uova');
});

console.log('Lettura dell’etichetta');
prova('una tabella copiata con Testo attivo: valori per 100 g, «di cui» ignorati', () => {
  const t = 'Dichiarazione nutrizionale\nPer 100 g Per porzione (30 g)\nEnergia 1569 kJ / 375 kcal 471 kJ / 113 kcal\nGrassi 8,4 g 2,5 g\ndi cui acidi grassi saturi 1,2 g 0,4 g\nCarboidrati 58 g 17 g\ndi cui zuccheri 1,1 g 0,3 g\nFibre 9,5 g 2,9 g\nProteine 13 g 3,9 g\nSale 0,02 g 0,01 g';
  const r = P.leggiEtichetta(t);
  assert.deepStrictEqual(r.valori, { kcal: 375, grassi: 8.4, carboidrati: 58, fibre: 9.5, proteine: 13 });
  assert.deepStrictEqual(r.incerti, []); assert.strictEqual(r.riuscita, true); assert.strictEqual(r.per, 'g');
});
prova('etichetta letta male: valori mancanti, calorie che non tornano, numeri incerti', () => {
  const r = P.leggiEtichetta('Valori medi per 100 ml\nEnergia kJ/kcal 272/65\nGrassi 3,6 g\ndi cui saturi 2,4 g\nCarboidrati 4,8 g\nProteine 3,3 g', ['4.8']);
  assert.strictEqual(r.valori.kcal, 65); assert.strictEqual(r.per, 'ml'); assert.strictEqual(r.valori.fibre, null);
  assert.deepStrictEqual(r.incerti, ['carboidrati', 'fibre']);
  const z = P.leggiEtichetta('Energia 900 kcal\nGrassi 2 g\nCarboidrati 3 g\nProteine 4 g');
  assert.ok(z.incerti.includes('kcal'));
  const n = P.leggiEtichetta('una foto sfocata senza numeri');
  assert.strictEqual(n.riuscita, false); assert.strictEqual(n.trovati, 0);
  assert.strictEqual(P.leggiEtichetta('Energia 1046 kJ\nGrassi 1 g\nCarboidrati 1 g\nProteine 1 g').valori.kcal, 250);
});

console.log('Spesa: quanto serve e quando');
const ANS = {
  p: { nome: 'Petto di pollo Naturama', confezione_g: 260, per_100g: {} },
  a: { nome: 'Avocado', per_100g: {} },
  u: { nome: 'Uova', unita: { singolare: 'uovo', plurale: 'uova', peso_g: 55 }, per_100g: {} },
  ub: { nome: 'Uova bio Coop', unita: { singolare: 'uovo', plurale: 'uova', peso_g: 55 }, per_100g: {} },
  uc: { nome: 'Uova', confezione_g: 330, unita: { singolare: 'uovo', plurale: 'uova', peso_g: 55 }, per_100g: {} },
};
const settimanaSpesa = () => {
  const g = [P.giornoVuoto(), P.giornoVuoto(), P.giornoVuoto(), P.giornoVuoto()];
  g[0].pasti.cena.alimenti = { i: { cibo: 'p', g: 160 } };
  g[0].pasti.pranzo.alimenti = { i: { cibo: 'p', g: 160 }, j: { cibo: 'u', g: 130 }, k: { cibo: 'uc', g: 440 } };
  g[1].pasti.pranzo.alimenti = { i: { cibo: 'p', g: 160 }, a: { cibo: 'a', g: 140 }, b: { cibo: 'ub', g: 110 } };
  g[2].pasti.cena.alimenti = { i: { cibo: 'p', g: 160 } }; g[2].pasti.cena.mangiato = true;
  g[3].pasti.cena.alimenti = { i: { cibo: 'p', g: 160 } };
  return g;
};
const DATE_S = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
prova('confezioni in testa, peso tra parentesi; senza confezione nome e quantità; pezzi interi per eccesso', () => {
  const r = P.righeSpesa(settimanaSpesa(), ANS, DATE_S); const t = (c) => r.find((x) => x.cibo === c).testo;
  assert.strictEqual(t('p'), '3 × Petto di pollo Naturama, 260 g');
  assert.strictEqual(t('a'), 'Avocado, 140 g');
  assert.strictEqual(t('u'), '3 uova');
  assert.strictEqual(t('ub'), 'Uova bio Coop, 2 uova');
  assert.strictEqual(t('uc'), '2 × Uova, 6 uova');
});
prova('i pasti in ordine di giorno e di ora, senza quelli già mangiati; oltre tre «e altri N»', () => {
  const r = P.righeSpesa(settimanaSpesa(), ANS, DATE_S); const pollo = r.find((x) => x.cibo === 'p');
  assert.strictEqual(pollo.g, 640);
  assert.deepStrictEqual(pollo.pasti.map((q) => q.data + ' ' + q.pasto), ['2026-11-30 Pranzo', '2026-11-30 Cena', '2026-12-01 Pranzo', '2026-12-03 Cena']);
  assert.strictEqual(P.quandoSpesa(pollo.pasti), 'lun pranzo, lun cena e altri 2');
  assert.strictEqual(P.quandoSpesa(pollo.pasti.slice(0, 3)), 'lun pranzo, lun cena, mar pranzo');
  assert.strictEqual(P.quandoSpesa(undefined), '');
});
prova('la riga come si legge: «Serve…» con la confezione, «Per…» senza; scritta con l’anagrafica di adesso', () => {
  const s = P.aggiornaSpesa({ schema: 4, righe: {} }, P.righeSpesa(settimanaSpesa(), ANS, DATE_S), '2026-11-30', true);
  const riga = (c) => Object.values(s.righe).find((x) => x.cibo === c);
  assert.deepStrictEqual(P.vistaRiga(riga('p'), ANS), { titolo: '3 × Petto di pollo Naturama, 260 g', sotto: 'Serve 640 g: lun pranzo, lun cena e altri 2' });
  assert.deepStrictEqual(P.vistaRiga(riga('uc'), ANS), { titolo: '2 × Uova, 6 uova', sotto: 'Servono 8 uova: lun pranzo' });
  assert.deepStrictEqual(P.vistaRiga(riga('a'), ANS), { titolo: 'Avocado, 140 g', sotto: 'Per mar pranzo' });
  const an2 = clona(ANS); an2.p.confezione_g = 400;
  assert.strictEqual(P.vistaRiga(riga('p'), an2).titolo, '2 × Petto di pollo Naturama, 400 g');
  /* alimento tolto dall'anagrafica, riga scritta a mano, riga salvata prima dei grammi: il loro testo */
  assert.deepStrictEqual(P.vistaRiga(riga('p'), {}), { titolo: riga('p').testo, sotto: '' });
  assert.deepStrictEqual(P.vistaRiga({ testo: 'Detersivo', dal_piano: false }, ANS), { titolo: 'Detersivo', sotto: '' });
  assert.deepStrictEqual(P.vistaRiga({ testo: 'Avocado · 140 g', dal_piano: true, cibo: 'a' }, ANS), { titolo: 'Avocado · 140 g', sotto: '' });
});
prova('le spunte restano con gli stessi grammi, anche dalle righe salvate prima dei grammi', () => {
  const vecchie = { schema: 4, righe: { p000: { testo: 'Avocado · 140 g', fatta: true, fatta_il: '2026-11-29T10:00:00.000Z', dal_piano: true, cibo: 'a' } } };
  let s = P.aggiornaSpesa(vecchie, P.righeSpesa(settimanaSpesa(), ANS, DATE_S), '2026-11-30');
  const av = () => Object.values(s.righe).find((x) => x.cibo === 'a');
  assert.strictEqual(av().fatta, true); assert.strictEqual(av().fatta_il, '2026-11-29T10:00:00.000Z'); assert.strictEqual(av().g, 140);
  s = P.aggiornaSpesa(s, P.righeSpesa(settimanaSpesa(), ANS, DATE_S), '2026-11-30');
  assert.strictEqual(av().fatta, true);
  const g = settimanaSpesa(); g[1].pasti.pranzo.alimenti.a.g = 200;
  s = P.aggiornaSpesa(s, P.righeSpesa(g, ANS, DATE_S), '2026-11-30');
  assert.strictEqual(av().fatta, false);
});

console.log('Modifiche non retroattive');
prova('cambiando i valori, i pasti mangiati e i giorni passati tengono quelli di prima', () => {
  const an = { r: { nome: 'Riso', per_100g: { kcal: 350, grassi: 1, carboidrati: 78, fibre: 1, proteine: 7 } } };
  const ieri = P.giornoVuoto(); ieri.pasti.pranzo.alimenti = { a: { cibo: 'r', g: 100 } };
  const oggi = P.giornoVuoto(); oggi.pasti.pranzo.alimenti = { a: { cibo: 'r', g: 100 } }; oggi.pasti.pranzo.mangiato = true;
  oggi.pasti.cena.alimenti = { a: { cibo: 'r', g: 100 } };
  const domani = P.giornoVuoto(); domani.pasti.pranzo.alimenti = { a: { cibo: 'r', g: 100 }, b: { cibo: 'x', g: 50 } };
  const giorni = { '2026-11-27': ieri, '2026-11-28': oggi, '2026-11-29': domani };
  const date = P.bloccaValori(giorni, 'r', an.r.per_100g, '2026-11-28');
  assert.deepStrictEqual(date, ['2026-11-27', '2026-11-28']);
  an.r.per_100g = { kcal: 100, grassi: 0, carboidrati: 20, fibre: 0, proteine: 2 };
  assert.strictEqual(P.totalePasto(ieri.pasti.pranzo, an).kcal, 350);
  assert.strictEqual(P.totalePasto(oggi.pasti.pranzo, an).kcal, 350);
  assert.strictEqual(P.totalePasto(oggi.pasti.cena, an).kcal, 100);
  assert.strictEqual(P.totalePasto(domani.pasti.pranzo, an).kcal, 100);
  assert.strictEqual(domani.pasti.pranzo.alimenti.b.per_100g, undefined);
  /* una seconda modifica non tocca i valori già bloccati */
  assert.deepStrictEqual(P.bloccaValori(giorni, 'r', an.r.per_100g, '2026-11-28'), []);
  assert.strictEqual(ieri.pasti.pranzo.alimenti.a.per_100g.kcal, 350);
  /* tolto «già mangiato», il pasto riprende l'anagrafica */
  assert.strictEqual(P.sbloccaPasto(oggi.pasti.pranzo), true);
  assert.strictEqual(P.totalePasto(oggi.pasti.pranzo, an).kcal, 100);
  assert.strictEqual(P.valoriUguali({ kcal: 1 }, { kcal: 1, proteine: 0 }), true);
  assert.strictEqual(P.valoriUguali({ kcal: 1 }, { kcal: 2 }), false);
});

console.log('Nomi «Nome alimento (Marca)»');
prova('la marca va in fondo tra parentesi, ovunque sia nel nome; i nomi giusti restano', () => {
  const c = (n, m) => P.proponiNome(n, m);
  assert.strictEqual(c('Yogurt greco bianco 0% Esselunga'), 'Yogurt greco bianco 0% (Esselunga)');
  assert.strictEqual(c('Esselunga yogurt greco 0%'), 'Yogurt greco 0% (Esselunga)');
  assert.strictEqual(c('burro di arachidi whole earth'), 'Burro di arachidi (Whole Earth)');
  assert.strictEqual(c('Pizza La Pizza+1 margherita'), 'Pizza margherita (La Pizza+1)');
  assert.strictEqual(c('Fette biscottate integrali - Misura'), 'Fette biscottate integrali (Misura)');
  assert.strictEqual(c('Skyr bianco Muller'), 'Skyr bianco (Müller)');
  assert.strictEqual(c('yogurt (granarolo)'), 'Yogurt (Granarolo)');
  assert.strictEqual(c('Yogurt greco 0% (Esselunga)'), 'Yogurt greco 0% (Esselunga)');
  assert.strictEqual(c('Banana'), 'Banana');
  /* una marca scritta tra parentesi in anagrafica diventa nota */
  assert.strictEqual(c('Riso basmati scotti', P.marcheNote({ x: { nome: 'Riso (Scotti)' } })), 'Riso basmati (Scotti)');
});
prova('importazione: nomi con e senza parentesi uguali, e i nomi precedenti ritrovano l’alimento', () => {
  const an = { y: { nome: 'Yogurt greco 0% (Esselunga)', nomi_precedenti: ['Esselunga greco zero'], per_100g: { kcal: 57 }, porzione_g: 170 } };
  const A = P.analizza(piano([giorno({ colazione: { alimenti: [{ nome: 'Yogurt greco 0% Esselunga', grammi: 170 }] }, pranzo: { alimenti: [{ nome: 'Esselunga greco zero', grammi: 100 }] } })]), { alimenti: an });
  assert.deepStrictEqual(A.riferimenti.map((r) => r.esito), [{ tipo: 'nome', id: 'y' }, { tipo: 'nome', id: 'y' }]);
  assert.strictEqual(A.domande.length, 0);
});
prova('importazione: il nome attuale di un alimento vince sul nome precedente di un altro', () => {
  const an = { a: { nome: 'Riso', nomi_precedenti: ['Riso basmati'], per_100g: { kcal: 350 }, porzione_g: 80 }, b: { nome: 'Riso basmati', per_100g: { kcal: 350 }, porzione_g: 80 } };
  const A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 80 }] } })]), { alimenti: an });
  assert.deepStrictEqual(A.riferimenti.map((r) => r.esito), [{ tipo: 'nome', id: 'b' }]);
});
prova('le marche dell’elenco vincono su quelle imparate dalle parentesi', () => {
  const marche = P.marcheNote({ x: { nome: 'Pane (integrale)' }, y: { nome: 'Uova (6)' } });
  assert.strictEqual(P.proponiNome('Pasta integrale Barilla', marche), 'Pasta integrale (Barilla)');
  /* una marca imparata vale ancora quando non ce n'è una dell'elenco */
  assert.strictEqual(P.proponiNome('Riso basmati scotti', P.marcheNote({ x: { nome: 'Riso (Scotti)' } })), 'Riso basmati (Scotti)');
  /* una marca già nota non si impara due volte */
  assert.strictEqual(P.marcheNote({ x: { nome: 'Yogurt (esselunga)' } }).length, P.MARCHE.length);
  for (const n of ['Smarties', 'Coppa di parma', 'Banana']) assert.strictEqual(P.proponiNome(n), n);
});

console.log('Spesa: righe spuntate');
prova('le righe spuntate scendono in fondo e si cancellano un’ora dopo la spunta', () => {
  assert.strictEqual(P.DURATA_SPUNTA, 3600e3);
  const an = anagSpesa();
  let s = P.aggiornaSpesa({ schema: 4, righe: {} }, righeDi(['mela', 'banana', 'riso'], an), '2026-11-23', true);
  const idMela = Object.keys(s.righe).find((id) => s.righe[id].cibo === 'mela');
  s.righe[idMela].fatta = true;
  assert.deepStrictEqual(vista(s, an)[0], 'Frutta e verdura: Banana, Mela');
  const t0 = Date.parse('2026-11-28T10:00:00Z');
  let r = P.pulisciSpesa(s, t0); assert.strictEqual(r.cambiato, true); assert.strictEqual(r.spesa.righe[idMela].fatta_il, '2026-11-28T10:00:00.000Z');
  r = P.pulisciSpesa(r.spesa, t0 + 59 * 60e3); assert.strictEqual(r.tolte.length, 0); assert.strictEqual(r.cambiato, false);
  /* la spunta tolta prima: la riga resta */
  const s2 = clona(r.spesa); s2.righe[idMela].fatta = false;
  const r2 = P.pulisciSpesa(s2, t0 + 2 * 3600e3); assert.strictEqual(r2.tolte.length, 0); assert.ok(!('fatta_il' in r2.spesa.righe[idMela]));
  r = P.pulisciSpesa(r.spesa, t0 + 3600e3); assert.strictEqual(r.tolte.length, 1); assert.ok(!(idMela in r.spesa.righe));
  /* e rigenerando non torna, finché non arriva un piano nuovo */
  const s3 = P.aggiornaSpesa(r.spesa, righeDi(['mela', 'banana', 'riso'], an), '2026-11-23');
  assert.deepStrictEqual(vista(s3, an)[0], 'Frutta e verdura: Banana');
});

console.log('Importazione: casi particolari');
const RISO = { r: { nome: 'Riso basmati', per_100g: { kcal: 350 }, porzione_g: 80 } };
prova('virgolette tipografiche e nomi dei pasti scritti in altro modo', () => {
  assert.deepStrictEqual(P.estrai('{“formato”: “weekly-menu-piano”}').dati, { formato: 'weekly-menu-piano' });
  const A = P.analizza(piano([giorno({ spuntino_mattino: { alimenti: [{ nome: 'Riso basmati', grammi: 80 }] }, 'Spuntino del pomeriggio': { alimenti: [{ nome: 'Riso basmati', grammi: 80 }] } })]), { alimenti: RISO });
  assert.deepStrictEqual(A.errori, []); assert.deepStrictEqual(Object.keys(A.giorni[0].pasti).sort(), ['spuntino_mattina', 'spuntino_pomeriggio']);
});
prova('tipo di giornata con la maiuscola accettato; settimana al contrario e alternativa vuota: errori chiari', () => {
  let A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 80 }] } }, { tipo: 'Palestra' })]), { alimenti: RISO });
  assert.deepStrictEqual(A.errori, []); assert.strictEqual(A.giorni[0].tipo, 'palestra');
  A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 80 }] } })], { settimana: { dal: '2026-11-20', al: '2026-11-16' } }), { alimenti: RISO });
  assert.ok(A.errori.some((e) => /viene prima/.test(e)));
  A = P.analizza(piano([giorno({ pranzo: { alimenti: [{ nome: 'Riso basmati', grammi: 80 }], alternative: [[]] } })]), { alimenti: RISO });
  assert.ok(A.errori.some((e) => /alternativa 1: è vuota/.test(e)));
});

console.log('Unità di misura: quantità');
const UOVA = { nome: 'Uova', unita: { singolare: 'uovo', plurale: 'uova', peso_g: 55 }, per_100g: { kcal: 143 }, porzione_g: 110, confezione_g: 330 };
prova('pezzi interi o mezzi si leggono in pezzi, il resto in grammi con «circa»', () => {
  assert.deepStrictEqual(P.quantitaParti(UOVA, 113), { corta: '2 uova', nota: '' });
  assert.deepStrictEqual(P.quantitaParti(UOVA, 130), { corta: '130 g', nota: 'circa 2 uova' });
  assert.deepStrictEqual(P.quantitaParti(UOVA, 20), { corta: '20 g', nota: 'meno di 1 uovo' });
  assert.deepStrictEqual(P.quantitaParti({ unita: 'ml' }, 250), { corta: '250 ml', nota: '' });
});
prova('millilitri e litri; confezioni nella spesa', () => {
  assert.strictEqual(P.quantitaDi({ unita: 'ml' }, 1500), '1,5 l');
  assert.strictEqual(P.quantitaDi({ unita: 'ml' }, 12000), '12 l');
  assert.strictEqual(P.titoloSpesa({ nome: 'Riso', confezione_g: 500 }, 'r', 1000), '2 × Riso, 500 g');
  assert.strictEqual(P.titoloSpesa({ nome: 'Latte', unita: 'ml' }, 'l', 1500), 'Latte, 1,5 l');
  assert.strictEqual(P.titoloSpesa(UOVA, 'u', 400), '2 × Uova, 6 uova');
});
prova('pezzi ↔ grammi: il numero mostrato è arrotondato, per questo l’app non salva se non lo cambi', () => {
  assert.strictEqual(P.inUnita(UOVA, 110), 2);
  assert.strictEqual(P.daUnita(UOVA, 2), 110);
  assert.strictEqual(P.inUnita(UOVA, 100), 1.82);
  assert.notStrictEqual(Math.round(P.daUnita(UOVA, P.inUnita(UOVA, 100)) * 10) / 10, 100);
  assert.strictEqual(P.passoDi(UOVA), 55);
  assert.strictEqual(P.passoDi({ porzione_g: 80 }), 80);
});
prova('unità scritte male: si torna ai grammi', () => {
  assert.strictEqual(P.unitaDi({ unita: 'litri' }).tipo, 'g');
  assert.strictEqual(P.unitaDi({ unita: { singolare: 'uovo' } }).tipo, 'g');
  assert.strictEqual(P.unitaValida({ singolare: 'uovo', plurale: 'uova', peso_g: 6000 }).ok, false);
});

console.log('Modifiche non retroattive: casi particolari');
prova('valori bloccati: il totale resta anche se l’alimento sparisce dall’anagrafica', () => {
  const an = { r: { nome: 'Riso', per_100g: { kcal: 350, grassi: 1, carboidrati: 78, fibre: 1, proteine: 7 } } };
  const d = P.giornoVuoto(); d.pasti.pranzo.alimenti = { a: { cibo: 'r', g: 100 } }; d.pasti.pranzo.mangiato = true;
  P.bloccaValori({ '2026-11-28': d }, 'r', an.r.per_100g, '2026-11-28');
  assert.strictEqual(P.totalePasto(d.pasti.pranzo, {}).kcal, 350);
});
prova('un piano nuovo sulla stessa giornata tiene i pasti mangiati con i loro valori', () => {
  const an = { r: { nome: 'Riso', per_100g: { kcal: 350 } }, p: { nome: 'Pollo', per_100g: { kcal: 110 } } };
  const vecchio = P.giornoVuoto(); vecchio.pasti.pranzo.alimenti = { a: { cibo: 'r', g: 100 } }; vecchio.pasti.pranzo.mangiato = true;
  P.bloccaValori({ '2026-11-28': vecchio }, 'r', an.r.per_100g, '2026-11-28');
  const nuovoG = P.giornoVuoto(); nuovoG.pasti.pranzo.alimenti = { b: { cibo: 'p', g: 200 } }; nuovoG.pasti.cena.alimenti = { c: { cibo: 'p', g: 150 } };
  const d = P.sostituisci(vecchio, nuovoG);
  assert.strictEqual(d.pasti.pranzo.alimenti.a.per_100g.kcal, 350);
  assert.strictEqual(d.pasti.cena.alimenti.c.g, 150);
});

console.log('Spesa: casi particolari');
prova('una spunta con un’ora scritta male prende l’ora di adesso', () => {
  const s = { schema: 4, posti: {}, righe: { m1: { testo: 'Pane', fatta: true, fatta_il: 'boh', dal_piano: false, sezione: 'Altro' } } };
  const r = P.pulisciSpesa(s, Date.parse('2026-11-28T10:00:00Z'));
  assert.strictEqual(r.cambiato, true); assert.strictEqual(r.spesa.righe.m1.fatta_il, '2026-11-28T10:00:00.000Z');
});
prova('una riga tua in un reparto che non c’è più si vede in «Altro»', () => {
  const s = { schema: 4, posti: {}, righe: { m1: { testo: 'Detersivo', fatta: false, dal_piano: false, sezione: 'Casalinghi spariti' } } };
  assert.strictEqual(P.sezioneDi(s.righe.m1, {}), 'Altro');
});

console.log('Reparto proposto per gli alimenti nuovi');
const anagReparti = () => ({
  'petto-di-pollo': { nome: 'Petto di pollo (Amadori)', reparto: 'Carne' },
  'brodo-di-pollo': { nome: 'Brodo di pollo (Star)', reparto: 'Altro' },
  'pane-bianco': { nome: 'Pane bianco', reparto: 'Altro' },
  'yogurt-greco': { nome: 'Yogurt greco 0% (Fage)', reparto: P.BANCO },
});
prova('dal nome: prima gli alimenti già in anagrafica, con le parole in comune', () => {
  assert.strictEqual(P.proponiReparto('Fusi di pollo', anagReparti()), 'Carne');
  assert.strictEqual(P.proponiReparto('Petto di tacchino', anagReparti()), 'Carne');
  /* una parola che descrive soltanto non basta: «bianco» non porta lo yogurt nel reparto del pane */
  assert.strictEqual(P.proponiReparto('Yogurt bianco (Müller)', anagReparti()), P.BANCO);
  /* la marca tra parentesi non conta */
  assert.strictEqual(P.proponiReparto('Riso (Amadori)', anagReparti()), 'Altro');
});
prova('dal nome: poi le parole chiave, solo per i reparti che esistono', () => {
  assert.strictEqual(P.proponiReparto('Salmone affumicato', {}), 'Pesce');
  assert.strictEqual(P.proponiReparto('Mozzarella light', {}), P.BANCO);
  assert.strictEqual(P.proponiReparto('Uova', {}), P.BANCO);
  assert.strictEqual(P.proponiReparto('Zucchine', {}), 'Frutta e verdura');
  assert.strictEqual(P.proponiReparto('Manzo macinato', {}), 'Carne');
  assert.strictEqual(P.proponiReparto('Pasta (Barilla)', {}), 'Altro');
  assert.strictEqual(P.proponiReparto('', {}), 'Altro');
  P.impostaReparti(['Ortofrutta', 'Carne', 'Altro']);
  try {
    assert.strictEqual(P.proponiReparto('Salmone', {}), 'Altro', 'il reparto Pesce non c’è');
    assert.strictEqual(P.proponiReparto('Pollo', {}), 'Carne');
    assert.strictEqual(P.proponiReparto('Zucchine', { z: { nome: 'Zucchine tonde', reparto: 'Ortofrutta' } }), 'Ortofrutta');
  } finally { P.impostaReparti(P.REPARTI); }
});
prova('importazione: un alimento nuovo senza reparto prende quello proposto; con il reparto resta il suo', () => {
  const A = P.analizza(piano([giorno({ cena: { alimenti: [{ nome: 'Fusi di pollo', grammi: 200 }, { nome: 'Merluzzo', grammi: 150 }, { nome: 'Sale fino', grammi: 2 }] } })],
    { alimenti_nuovi: [nuovo('Fusi di pollo'), nuovo('Merluzzo', { reparto: 'Altro' }), nuovo('Sale fino')] }), { alimenti: anagReparti() });
  assert.deepStrictEqual(A.errori, []);
  const C = P.costruisci(A, {}, { alimenti: anagReparti() });
  const rep = Object.fromEntries(Object.values(C.alimentiNuovi).map((r) => [r.nome, r.reparto]));
  assert.deepStrictEqual(rep, { 'Fusi di pollo': 'Carne', 'Merluzzo': 'Altro', 'Sale fino': 'Altro' });
});

console.log('Ricette dentro i pasti');
const sommaV = (a, b) => Object.fromEntries(P.MACRO.map((k) => [k, (a[k] || 0) + (b[k] || 0)]));
const conRicette = () => piano([giorno({ cena: { alimenti: [{ nome: 'Riso basmati', grammi: 60 }], ricette: [
  { nome: 'Burrito di pollo', tempo_min: 20, dosi: 2, note: ' In frigo un giorno. ', passaggi: ['Scalda la piadina.', ' ', 'Cuoci il pollo.'],
    alimenti: [{ nome: 'Petto di pollo', grammi: 130 }, { nome: 'Yogurt greco 0%', grammi: 50 }] }],
  alternative: [{ ricette: [{ nome: 'Insalata di pollo', alimenti: [{ nome: 'Petto di pollo', grammi: 150 }] }] }, [{ nome: 'Riso basmati', grammi: 80 }]] } })]);
prova('importazione: ricette nel pasto e nelle alternative, gli alimenti fuori restano normali', () => {
  const A = P.analizza(conRicette(), { alimenti: anag() });
  assert.deepStrictEqual(A.errori, []);
  assert.deepStrictEqual(A.ricette.map((r) => [r.nome, r.alimenti, r.passaggi, r.alternativa || 0]), [['Burrito di pollo', 2, 2, 0], ['Insalata di pollo', 1, 0, 1]]);
  const C = P.costruisci(A, {}, { alimenti: anag() }); const c = C.giorni['2026-11-16'].pasti.cena;
  assert.deepStrictEqual(c.ricette, { r0: { nome: 'Burrito di pollo', passaggi: ['Scalda la piadina.', 'Cuoci il pollo.'], tempo_min: 20, dosi: '2', note: 'In frigo un giorno.' } });
  assert.deepStrictEqual(c.alimenti, { i0: { cibo: 'riso-basmati', g: 60 }, i1: { cibo: 'petto-di-pollo', g: 130, ricetta: 'r0' }, i2: { cibo: 'yogurt-greco-0', g: 50, ricetta: 'r0' } });
  assert.deepStrictEqual(c.alternative.v1, { alimenti: { i0: { cibo: 'petto-di-pollo', g: 150, ricetta: 'r0' } }, ricette: { r0: { nome: 'Insalata di pollo' } } });
  assert.deepStrictEqual(c.alternative.v2, { alimenti: { i0: { cibo: 'riso-basmati', g: 80 } } });
});
prova('importazione: gli alimenti delle ricette contano come gli altri (totali, spesa, preparazioni)', () => {
  const C = P.costruisci(P.analizza(conRicette(), { alimenti: anag() }), {}, { alimenti: anag() });
  const day = C.giorni['2026-11-16']; const an = anag();
  const atteso = sommaV(sommaV(P.perGrammi(an['riso-basmati'], 60), P.perGrammi(an['petto-di-pollo'], 130)), P.perGrammi(an['yogurt-greco-0'], 50));
  assert.deepStrictEqual(P.totaleGiorno(day, an), atteso);
  assert.deepStrictEqual(P.righeSpesa([day], an).map((r) => r.cibo + ' ' + r.g).sort(), ['petto-di-pollo 130', 'riso-basmati 60', 'yogurt-greco-0 50']);
  const prep = P.calcolaPreparazioni({ preparazioni: [{ data: '2026-11-15', piatti: [{ nome: 'Burrito', alimenti: ['petto-di-pollo'], per: [{ data: '2026-11-16', pasto: 'cena' }] }] }] }, () => day, an);
  assert.deepStrictEqual(prep[0].piatti[0].totali, [{ cibo: 'petto-di-pollo', g: 130 }]);
});
prova('importazione: errori e avvisi delle ricette', () => {
  const A = P.analizza(piano([giorno({ cena: { ricette: [{ alimenti: [{ nome: 'Riso basmati', grammi: 60 }] }, { nome: 'Vuota', alimenti: [] }, { nome: 'Passi strani', passaggi: 'tutto insieme', tempo_min: -3, dosi: {}, alimenti: [{ nome: 'Riso basmati', grammi: 60 }] }] },
    pranzo: { ricette: 'boh' } })]), { alimenti: anag() });
  const t = A.errori.join('\n');
  for (const atteso of ['ricetta 1: manca il "nome"', '«Vuota»: mancano gli "alimenti"', '«Passi strani»: "passaggi" deve essere un elenco', '"ricette" deve essere un elenco']) assert.ok(t.includes(atteso), atteso + '\n' + t);
  assert.ok(/"tempo_min"/.test(A.avvisi.join()) && /"dosi"/.test(A.avvisi.join()));
});
prova('un piano senza ricette resta come prima', () => {
  /* l'esempio di FORMATO.md con la ricetta riportata a semplici alimenti del pasto, come i piani di prima */
  const e = esempio(); let n = 0;
  for (const g of e.giorni) for (const m of Object.values(g.pasti)) if (m.ricette) { m.alimenti = (m.alimenti || []).concat(...m.ricette.map((r) => r.alimenti)); delete m.ricette; n++; }
  assert.strictEqual(n, 1, 'l’esempio ha una ricetta');
  const C = P.costruisci(P.analizza(JSON.stringify(e), { alimenti: {} }), {}, { alimenti: {} });
  for (const day of Object.values(C.giorni)) for (const m of Object.values(day.pasti)) {
    assert.ok(!('ricette' in m)); assert.ok(Object.values(m.alimenti).every((e) => !('ricetta' in e)));
  }
});
prova('ricette nel pasto: elenco, alimenti dentro e fuori, totale, elimina e rimetti, alternativa', () => {
  const an = anag();
  const m = { alimenti: { a: { cibo: 'riso-basmati', g: 60 }, b: { cibo: 'petto-di-pollo', g: 130, ricetta: 'r1' }, c: { cibo: 'yogurt-greco-0', g: 50, ricetta: 'r1' }, d: { cibo: 'riso-basmati', g: 10, ricetta: 'sparita' } },
    ricette: { r1: { nome: 'Burrito' }, r0: { nome: 'Insalata' }, rotta: { passaggi: [] } } };
  assert.deepStrictEqual(P.ricetteDi(m).map((x) => x.id), ['r0', 'r1'], 'senza nome non è una ricetta; in ordine di codice');
  assert.deepStrictEqual(P.vociRicetta(m, 'r1').map((x) => x.id), ['b', 'c']);
  assert.deepStrictEqual(P.vociSciolte(m).map((x) => x.id), ['a', 'd'], 'una ricetta che non c’è più: alimento normale');
  assert.deepStrictEqual(P.totaleRicetta(m, 'r1', an), sommaV(P.perGrammi(an['petto-di-pollo'], 130), P.perGrammi(an['yogurt-greco-0'], 50)));
  const prima = clona(m);
  let t = P.eliminaRicetta(m, 'r1', false);
  assert.ok(!m.ricette.r1); assert.deepStrictEqual(Object.keys(m.alimenti), ['a', 'b', 'c', 'd']); assert.ok(!('ricetta' in m.alimenti.b));
  P.rimettiRicetta(m, t); assert.deepStrictEqual(m, prima);
  t = P.eliminaRicetta(m, 'r1', true);
  assert.deepStrictEqual(Object.keys(m.alimenti), ['a', 'd']);
  P.rimettiRicetta(m, t); assert.deepStrictEqual(m, prima);
  P.eliminaRicetta(m, 'r0', false); P.eliminaRicetta(m, 'r1', false); delete m.ricette.rotta; P.eliminaRicetta(m, 'nessuna', false);
  const m2 = clona(prima); delete m2.ricette.r0; delete m2.ricette.rotta; P.eliminaRicetta(m2, 'r1', true); assert.ok(!('ricette' in m2), 'senza ricette il campo sparisce');
  /* scegliere un'alternativa: alimenti e ricette passano insieme */
  const p = { alimenti: { a: { cibo: 'riso-basmati', g: 60, ricetta: 'r0' } }, ricette: { r0: { nome: 'Riso' } } };
  const alt = { alimenti: { x: { cibo: 'petto-di-pollo', g: 150 } } };
  P.scambiaAlternativa(p, alt);
  assert.deepStrictEqual(p, { alimenti: { x: { cibo: 'petto-di-pollo', g: 150 } } });
  assert.deepStrictEqual(alt, { alimenti: { a: { cibo: 'riso-basmati', g: 60, ricetta: 'r0' } }, ricette: { r0: { nome: 'Riso' } } });
  P.scambiaAlternativa(p, alt); assert.deepStrictEqual(p.ricette, { r0: { nome: 'Riso' } }); assert.ok(!('ricette' in alt));
});
prova('ricette: un piano nuovo sostituisce il giorno, ma il pasto mangiato tiene le sue ricette', () => {
  const vecchio = P.giornoVuoto('riposo');
  vecchio.pasti.cena = { nome: 'Cena', ora: '20:00', mangiato: true, alimenti: { i0: { cibo: 'riso-basmati', g: 60, ricetta: 'r0' } }, ricette: { r0: { nome: 'Riso', aperta: true } } };
  const C = P.costruisci(P.analizza(conRicette(), { alimenti: anag() }), {}, { alimenti: anag() });
  const out = P.sostituisci(vecchio, C.giorni['2026-11-16']);
  assert.deepStrictEqual(out.pasti.cena.ricette, { r0: { nome: 'Riso', aperta: true } });
});

console.log('\n' + ok + ' prove riuscite, ' + ko + ' fallite');
process.exit(ko ? 1 : 0);
