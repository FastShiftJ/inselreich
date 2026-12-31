import { run } from './bot.mjs';
const n = +process.argv[2] || 8, modes = (process.argv[3] || 'leicht,normal,schwer,kampagne').split(','); let fail = 0;
for (const d of modes) for (let i = +process.argv[5] || 1; i < (+process.argv[5] || 1) + n; i++) { const seed = i * 1009 + d.length; const r = run({ seed, diff: d === 'kampagne' ? 'leicht' : d, mode: d === 'kampagne' ? 'kampagne' : 'frei', max: +process.argv[4] || 200 }); const s = r.s; if (!r.ms.fertig) fail++;
  console.log(d.padEnd(9), String(seed).padEnd(6), r.ms.fertig ? 'OK ' : 'FEHLT', JSON.stringify(r.ms).replace(/"/g, ''), `Pop ${s.popTotal() | 0} Geb ${s.b.filter(b => b.o === 0).length} Gold ${s.gold | 0} Inseln ${s.isl.map(i => i.o).join('')}`, r.ms.fertig ? '' : (s.camp ? 'Auftrag ' + (s.camp.m + 1) + ' offen ' + (s.camp.mission.steps.filter((_, i) => !s.camp.done[i]).map(x => x.txt).join('; ')) : '') + ' | ' + r.bot.block); }
console.log('Fehlschläge:', fail); process.exit(fail ? 1 : 0);
