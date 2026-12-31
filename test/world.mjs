import { load } from './load.mjs'; const IR = load(['data.js', 'world.js']);
let bad = 0; const t0 = Date.now(); const sz = [];
for (let s = 1; s <= 40; s++) { const w = IR.World.generate(s * 31337); if (w.islands.length !== 8) bad++;
  for (const r of IR.D.SPECIAL) { const n = w.islands.filter(i => i.kind === 'free' && (i.fert.includes(r) || i.deps.includes(r))).length; if (n < 2) { bad++; console.log('selten', s, r, n); } }
  if (w.islands.some(i => i.fert.length + i.deps.length >= 9)) bad++;
  sz.push(...w.islands.map(i => i.size));
  for (let i = 1; i < 8; i++) { const p = IR.World.seaPath(w, w.islands[0].best.hb, w.islands[i].best.hb); if (p.length < 3) { bad++; console.log('kein Seeweg', s, i); } } }
console.log('Fehler', bad, 'ms/Welt', (Date.now() - t0) / 40, 'Größen', Math.min(...sz), Math.max(...sz));
const w = IR.World.generate(4711); let o = ''; for (let z = 0; z < 300; z += 6) { for (let x = 0; x < 300; x += 3) { const k = z * 300 + x; o += w.dep[k] ? '$' : w.tree[k] ? 'T' : ' .:^'[w.type[k]]; } o += '\n'; } console.log(o);
