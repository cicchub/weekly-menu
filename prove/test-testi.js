/* Prove sui testi del codice: niente emoji da nessuna parte (al loro posto le icone di icone.js).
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
console.log(ko ? '\n' + ko + ' problemi' : '  ok   nessuna emoji; ' + usate.size + ' icone usate, tutte presenti in icone.js\n\n1 prove riuscite, 0 fallite');
process.exit(ko ? 1 : 0);
