/* Prove sui testi del codice: niente emoji da nessuna parte (al loro posto le icone di icone.js) e i macro sempre
   nell'ordine delle etichette.
   Uso, dalla cartella del repository: node prove/test-testi.js */
'use strict';
const fs = require('fs');
const path = require('path');
const radice = path.join(__dirname, '..');
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u; /* \uFE0F: il selettore che trasforma un simbolo in emoji */
let ko = 0;
for (const f of ['index.html', 'app.js', 'piano.js', 'archivio.js', 'icone.js', 'manifest.json', 'FORMATO.md']) {
  fs.readFileSync(path.join(radice, f), 'utf8').split('\n').forEach((riga, i) => {
    /* le emoji dei pasti salvati con le versioni di prima sono scritte come codici \u…, non come caratteri */
    const m = riga.match(EMOJI);
    if (m) { ko++; console.log('  NO   ' + f + ':' + (i + 1) + ' contiene «' + m[0] + '»: ' + riga.trim().slice(0, 80)); }
  });
}
const icone = fs.readFileSync(path.join(radice, 'icone.js'), 'utf8');
const app = fs.readFileSync(path.join(radice, 'app.js'), 'utf8') + fs.readFileSync(path.join(radice, 'index.html'), 'utf8');
const usate = new Set([...app.matchAll(/icon\('([a-z0-9-]+)'/g)].map((m) => m[1]).concat([...app.matchAll(/data-icona="([a-z0-9-]+)"/g)].map((m) => m[1]))
  .concat([...app.matchAll(/ico: '([a-z0-9-]+)'/g)].map((m) => m[1])).concat([...app.matchAll(/: '([a-z0-9-]+)'/g)].map((m) => m[1]).filter((n) => icone.includes('"' + n + '":'))));
const alias = { chev: 1, back: 1, swap: 1, gear: 1 };
for (const n of usate) if (!alias[n] && !icone.includes('"' + n + '":')) { ko++; console.log('  NO   icona «' + n + '» usata ma non presente in icone.js'); }
const koEmoji = ko;
if (!ko) console.log('  ok   nessuna emoji; ' + usate.size + ' icone usate, tutte presenti in icone.js');

/* l'ordine dei macro è quello delle etichette: calorie, grassi, carboidrati, fibre, proteine. In ogni riga del codice, dei
   documenti e delle prove che ne nomina almeno tre, devono comparire in quest'ordine (conta la prima volta che compare ognuno) */
const ORDINE = ['kcal', 'grassi', 'carboidrati', 'fibre', 'proteine'];
const MACRO_RE = /\b(kcal|calorie|grassi|carboidrati|fibre|proteine)\b/gi;
const P = require(path.join(radice, 'piano.js'));
if (JSON.stringify(P.MACRO) !== JSON.stringify(ORDINE)) { ko++; console.log('  NO   piano.js: MACRO è ' + P.MACRO.join(', ')); }
if (JSON.stringify(Object.keys(P.NOMI_MACRO)) !== JSON.stringify(ORDINE)) { ko++; console.log('  NO   piano.js: NOMI_MACRO non è nell’ordine delle etichette'); }
const chiaviApp = [...fs.readFileSync(path.join(radice, 'app.js'), 'utf8').split('const MK =')[0].split('const MACROS = [')[1].matchAll(/key: '([a-z]+)'/g)].map((m) => m[1]);
if (JSON.stringify(chiaviApp) !== JSON.stringify(ORDINE)) { ko++; console.log('  NO   app.js: MACROS è ' + chiaviApp.join(', ')); }
for (const f of ['index.html', 'app.js', 'piano.js', 'archivio.js', 'FORMATO.md', 'README.md', 'prove/LEGGIMI.md', 'prove/test-piano.js', 'prove/test-archivio.js', 'prove/finto-github.js']) {
  fs.readFileSync(path.join(radice, f), 'utf8').split('\n').forEach((riga, i) => {
    const visti = [];
    for (const m of riga.matchAll(MACRO_RE)) { const k = m[1].toLowerCase() === 'calorie' ? 'kcal' : m[1].toLowerCase(); if (!visti.includes(k)) visti.push(k); }
    if (visti.length < 3) return;
    const pos = visti.map((k) => ORDINE.indexOf(k));
    if (pos.some((x, j) => j && x < pos[j - 1])) { ko++; console.log('  NO   ' + f + ':' + (i + 1) + ' macro nell’ordine vecchio: ' + visti.join(', ')); }
  });
}
if (ko === koEmoji) console.log('  ok   macro sempre nell’ordine delle etichette: calorie, grassi, carboidrati, fibre, proteine');
const koOrdine = ko;

/* i file dell'app si leggono senza errori di scrittura (per esempio un nome dichiarato due volte): un errore così lascia
   lo schermo bianco sul telefono, e le altre prove non lo vedono perché non caricano app.js */
const vm = require('vm');
for (const f of ['app.js', 'piano.js', 'archivio.js', 'icone.js', 'sw.js']) {
  try { new vm.Script(fs.readFileSync(path.join(radice, f), 'utf8'), { filename: f }); } catch (e) { ko++; console.log('  NO   ' + f + ' non si legge: ' + e.message); }
}
if (ko === koOrdine) console.log('  ok   app.js, piano.js, archivio.js, icone.js e sw.js si leggono senza errori');
const prove = 3; const fallite = (koEmoji ? 1 : 0) + (koOrdine > koEmoji ? 1 : 0) + (ko > koOrdine ? 1 : 0);
console.log('\n' + (prove - fallite) + ' prove riuscite, ' + fallite + ' fallite');
process.exit(ko ? 1 : 0);
