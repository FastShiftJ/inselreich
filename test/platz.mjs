/* Hat jede Startinsel genug Platz? (Küstenplätze, Bauland, Gruben, Fruchtbarkeit) */
import { load } from './load.mjs'; const IR = load(['data.js', 'world.js', 'sim.js', 'nachbarn.js']); let bad = 0, mn = { coast: 1e9, land: 1e9, mine: 1e9 };
for (const seed of [9087, ...Array.from({ length: 24 }, (_, i) => i * 7717 + 3)]) { const s = new IR.Sim({ seed }); let coast = 0, land = 0, mine = 1e9;
  for (const k of s.w.islands[0].tiles) { const x = k % 300, z = k / 300 | 0; if (s.canPlace('werft', x, z, 0, true).ok) coast++; if (s.canPlace('haus', x, z, 0, true).ok) land++; }
  for (const I of s.w.islands) for (const d of I.depSpots) { let n = 0; const t = { stein: 'steinbruch', ton: 'tongrube', erz: 'erzmine', golderz: 'goldmine' }[d.r]; for (let z = d.z - 6; z < d.z + 5; z++) for (let x = d.x - 7; x < d.x + 6; x++) if (s.canPlace(t, x, z, 0, true).ok) n++; if (I.kind !== 'ai') mine = Math.min(mine, n); }
  if (coast < 20 || land < 700 || mine < 8) { bad++; console.log('knapp', seed, coast, land, mine); } mn.coast = Math.min(mn.coast, coast); mn.land = Math.min(mn.land, land); mn.mine = Math.min(mn.mine, mine);
  const o = JSON.parse(JSON.stringify(s.save())), q = IR.loadSim(o); for (let i = 0; i < 100; i++) q.step(.2); if (q.b.length !== s.b.length && q.b.length < s.b.length) { bad++; console.log('Laden fehlerhaft'); } }
console.log('Minimum', mn, 'Probleme', bad); process.exit(bad ? 1 : 0);
