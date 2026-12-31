/* Testspieler: spielt nur mit Aktionen, die auch ein Mensch hat, vom Dorf bis zu den Adligen. */
import { load } from './load.mjs';
const IR = load(['data.js', 'world.js', 'sim.js', 'nachbarn.js', 'kampagne.js']); const { B, GOODS, TIERS, PRODUCER } = IR.D;
export { IR };
export class Bot {
  constructor(s, log) { this.s = s; this.log = log; this.ring = {}; this.last = {}; this.note = {}; }
  say(k, m) { if (!this.note[k]) { this.note[k] = 1; if (this.log) console.log(`  ${(this.s.time / 60).toFixed(1).padStart(5)} min  ${m}`); } }
  cnt(t, i) { return this.s.b.filter(b => b.o === 0 && b.t === t && (i === undefined || b.i === i)).length; }
  streets(i) { const s = this.s, r = this.ring[i] || (this.ring[i] = 6); const l = s.latticeRoads(i, r).filter(k => !s.road[k]); if (l.length && s.gold > 150) s.placeRoad(l.slice(0, 12)); }
  put(t, i) {
    const s = this.s; if (!s.unlocked[t]) return 'zu'; const m = s.missing(B[t].cost, i); if (m) { this.block = B[t].name + ': ' + m; return 'arm'; }
    const markt = s.b.filter(b => b.t === 'markt' && b.o === 0 && b.i === i), homes = s.b.filter(b => b.t === 'haus' && b.o === 0 && b.i === i); let score;
    const serv = ['kapelle', 'wirtshaus', 'schule', 'theater', 'markt', 'brunnen'].includes(t);
    if (t === 'haus') score = markt.length ? (x, z, d) => { const q = Math.min(...markt.map(m => Math.hypot(m.x + 1.5 - x, m.z + 1.5 - z))); return q < 13 ? -d * .3 - q : -200 - q; } : (x, z, d) => -d;
    else if (serv) score = (x, z) => { let c = 0; for (const h of homes) if (Math.hypot(h.x + 1 - x, h.z + 1 - z) < B[t].rad - 1) { const cov = s.b.some(q => q.t === t && q.o === 0 && Math.hypot(q.x + 1.5 - h.x - 1, q.z + 1.5 - h.z - 1) < B[t].rad); c += cov ? .05 : 1; } return c; };
    else if (t === 'holz' ) score = (x, z, d) => s.treeEff(x, z, 6) * 40 - d; else score = (x, z, d) => -Math.abs(d - 12);
    if (t === 'lager') score = (x, z, d) => d;
    const p = s.planSpot(i, t, score); if (!p && B[t].dep) return this.mine(t, i); if (!p) { this.ring[i] = Math.min(50, (this.ring[i] || 6) + 3); this.streets(i); return 'platz'; }
    const r = s.place(t, p.x, p.z); if (!r.ok) return r.why; return 'ok';
  }
  mine(t, i) { // Vorkommen abseits des Rasters: Grube setzen und Weg dorthin ziehen
    const s = this.s, sp = s.w.islands[i].depSpots.find(q => q.r === B[t].dep); if (!sp) return 'platz'; let best = null, bd = 1e9;
    for (let z = sp.z - 6; z <= sp.z + 4; z++) for (let x = sp.x - 7; x <= sp.x + 5; x++) { const c = s.canPlace(t, x, z, 0, true); if (!c.ok || c.isl !== i) continue; for (const k of s.edge(x, z, 3)) { if (s.tileOk(k % 300, k / 300 | 0, i)) continue; let d = 1e9; for (const r of s.isl[i].roads) if (s.rdist[r] >= 0) d = Math.min(d, Math.abs(r % 300 - k % 300) + Math.abs((r / 300 | 0) - (k / 300 | 0))); if (d < bd) { bd = d; best = { x, z, k }; } } }
    if (!best) return 'platz'; let rk = -1, rd = 1e9; for (const r of s.isl[i].roads) if (s.rdist[r] >= 0) { const d = Math.abs(r % 300 - best.k % 300) + Math.abs((r / 300 | 0) - (best.k / 300 | 0)); if (d < rd) { rd = d; rk = r; } }
    const r = s.place(t, best.x, best.z); if (!r.ok) return r.why; const p = s.roadPath(best.k, rk); s.placeRoad(p); this.say('mine' + t + i, `${B[t].name} mit ${p.length} Feldern Weg`); return 'ok'; }
  resAt(t) { const d = B[t], s = this.s; const has = I => (!d.fert || s.w.islands[I.id].fert.includes(d.fert)) && (!d.dep || s.w.islands[I.id].deps.includes(d.dep)); const m = s.isl.filter(I => I.o === 0 && has(I)); if (m.length) return m[0].id; return -1; }
  demand() { // Bedarf je Minute, durch die Ketten zurückgerechnet
    const s = this.s, dm = {}; const add = (g, n) => { dm[g] = (dm[g] || 0) + n; const p = B[PRODUCER[g]]; if (p && p.in) for (const q in p.in) add(q, n * p.in[q]); };
    for (const I of s.isl) if (I.o === 0) for (const g in I.use) add(g, I.use[g] * 60 * 1.2 + .3);
    add('holz', s.maxT[1] > 10 ? 18 : 7); if (s.maxT[0] > 38) add('ziegel', s.maxT[1] > 4 ? 8 : 4); if (s.maxT[1] > 4) add('stein', 3.5); if (s.maxT[1] >= 24) { add('werkzeug', 3); add('bier', .5); } if (s.maxT[2] >= 1) { add('kaese', .5); add('gewuerze', .5); } if (s.maxT[2] >= 40) add('wein', .5); if (s.maxT[3] >= 1) { add('schmuck', .4); add('gewaender', .4); }
    return dm;
  }
  think() {
    const s = this.s, H = s.isl[0]; if (s.camp && s.camp.pending) s.camp.begin(); this.block = '';
    for (const b of s.b) if (b.o === 0 && b.fire) s.extinguish(b.id); else if (b.o === 0 && b.ruin) s.repair(b.id);
    if (s.choice) s.choose(s.gold > s.choice.cost * 2 ? 0 : 1);
    for (const I of s.isl) if (I.o === 0) this.streets(I.id);
    this.routes(); if (s.camp) this.campaign();
    if (s.bal && s.gold < 50 && s.bal.net < 0) return;
    const go = (t, i) => { const r = this.put(t, i === undefined ? 0 : i); if (r === 'ok') this.say(t, B[t].name); return r; };
    for (const b of s.b) if (b.o === 0 && b.c >= 1 && !b.con && !B[b.t].deco && b.t !== 'brunnen' && s.gold > 90 && !(b.tryT > s.time)) { b.tryT = s.time + 20; let best = null, bd = 1e9; for (const k of s.edge(b.x, b.z, B[b.t].s)) { if (!s.road[k] && s.tileOk(k % 300, k / 300 | 0, b.i)) continue; for (const r of s.isl[b.i].roads) if (s.rdist[r] >= 0) { const d = Math.abs(r % 300 - k % 300) + Math.abs((r / 300 | 0) - (k / 300 | 0)); if (d < bd) { bd = d; best = [k, r]; } } } if (best) s.placeRoad(s.roadPath(best[0], best[1])); }
    let saving = 0; // Holz und Geld zurücklegen
    // Grundstock
    for (const [t, n] of [['holz', 1], ['fischer', 1], ['haus', 3], ['markt', 1], ['haus', 5]]) if (this.cnt(t, 0) < n) { go(t); return; }
    // Kolonien haben Vorrang, sobald Handwerker da sind
    if (s.popTier(1) >= 24 || s.maxT[1] >= 24) { for (const r of ['hopfen', 'erz'].concat(s.maxT[2] ? ['gewuerze'] : []).concat(s.maxT[2] >= 40 ? ['trauben'] : []).concat(s.maxT[3] ? ['golderz', 'seide'] : [])) if (this.resHave(r) < 0 && !s.ships.some(q => q.task)) { this.goal = r; if (s.w.islands.some(q => s.isl[q.id].o < 0 && (q.fert.includes(r) || q.deps.includes(r)))) { this.settle(); if (!s.ships.some(q => q.task)) saving = 1; } else this.buy(r); break; } }
    if (s.unlocked.werft && !this.cnt('werft') && s.stats.settled) { if (go('werft') === 'ok') return; saving = 1; }
    if (s.stats.settled && this.cnt('werft')) { const n = s.ships.filter(q => q.o === 0).length; if (n < Math.min(5, s.mine().length + 1)) { const r = s.buyShip('kogge', 0); if (!r.ok && /fehlen/.test(r.why)) saving = 1; if (r.ok) this.say('schiff' + n, 'neues Schiff'); } }
    // Mehr Häuser bringen Steuern
    { const upc = s.b.filter(b => b.t === 'haus' && b.o === 0 && b.i === 0 && b.pop > TIERS[b.tier].cap * .7).length, hn = this.cnt('haus', 0); if (!saving && upc >= hn - 1 && hn < 48 && H.stock.fisch > 5 && H.stock.holz > 12 && H.sup.fisch > .8 && s.bal.net < 60 + hn * 12) { if (go('haus') === 'ok') return; } }
    const dm = this.demand(); this.dm = dm; const order = ['fisch', 'holz', 'kleidung', 'wolle', 'ton', 'ziegel', 'stein', 'weizen', 'mehl', 'brot', 'hopfen', 'bier', 'erz', 'kohle', 'eisen', 'werkzeug', 'milch', 'kaese', 'gewuerze', 'trauben', 'wein', 'golderz', 'schmuck', 'seide', 'gewaender'];
    const free = I => I.work - I.need - s.b.filter(b => b.o === 0 && b.i === I.id && b.c < 1).reduce((a, b) => a + B[b.t].w, 0);
    let needHomes = false;
    for (const g of order) { const t = PRODUCER[g], d = B[t]; if (!dm[g] || !s.unlocked[t]) continue; const have = this.cnt(t), want = Math.ceil(dm[g] / (60 / d.time) - .15); if (have >= want) continue; if (Math.max(...s.isl.filter(i => i.o === 0).map(i => i.stock[g])) >= s.isl[0].cap * .8) continue;
      const i = this.resAt(t); if (i < 0) { this.goal = d.fert || d.dep; this.settle(); continue; }
      if (free(s.isl[i]) < d.w - (have ? 0 : 3)) { needHomes = i; if (i) { if (this.cnt('haus', i) < 12) { if (!this.cnt('fischer', i)) go('fischer', i); go('haus', i); } } if (!i) break; continue; }
      const r = go(t, i); if (r === 'ok') return; if (r === 'arm' && i === 0 && !d.fert) { if (have === 0 && !['erz','eisen'].includes(g)) return; } }
    // Dienste
    for (const t of ['markt', 'brunnen', 'kapelle', 'wirtshaus', 'schule', 'theater']) { if (!s.unlocked[t]) continue; const un = s.b.filter(h => h.t === 'haus' && h.o === 0 && h.i === 0 && !s.b.some(q => q.t === t && q.o === 0 && q.i === 0 && Math.hypot(q.x + B[t].s / 2 - h.x - 1, q.z + B[t].s / 2 - h.z - 1) < B[t].rad)).length; if (un > (this.cnt(t, 0) ? 5 : 0) && this.cnt(t, 0) < Math.ceil(this.cnt('haus', 0) / 11)) { const r = go(t); if (r === 'ok' || r === 'arm') return; } }
    for (const I of s.isl) if (I.o === 0 && I.id) { if (I.homes > 2) for (const t of ['markt']) if (!this.cnt(t, I.id)) go(t, I.id); if (this.cnt('haus', I.id) && !this.cnt('fischer', I.id)) go('fischer', I.id); }
    if (s.unlocked.lager && this.cnt('lager') < Math.min(4, s.popTotal() / 90)) { go('lager'); }
    if (s.unlocked.werft && !this.cnt('werft') && s.stats.settled) { go('werft'); }
    if (s.unlocked.wachturm && !this.cnt('wachturm')) { go('wachturm'); }
    if (!saving && (needHomes === 0 || H.mood > .66) && this.cnt('haus') < 60 && !(H.stock.holz < 14 && this.cnt('haus') > 7)) go('haus');
  }
  settle() { const s = this.s; if (s.ships.some(q => q.task)) return; const r = this.goal; const I = s.w.islands.filter(q => s.isl[q.id].o < 0 && (q.fert.includes(r) || q.deps.includes(r))); if (!I.length) { this.say('kein' + r, 'keine freie Insel für ' + r); this.buy(r); return; }
    const miss = ['hopfen', 'erz', 'gewuerze', 'trauben', 'golderz', 'seide'].filter(q => this.resHave(q) < 0); I.sort((a, b) => miss.filter(q => b.fert.includes(q) || b.deps.includes(q)).length - miss.filter(q => a.fert.includes(q) || a.deps.includes(q)).length);
    const ship = s.ships.find(q => q.o === 0 && !s.routeOf(q)) || s.ships.find(q => q.o === 0); if (!ship) return; const e = I[0], r2 = s.settle(ship.id, e.id, e.best.x, e.best.z, 0); if (r2.ok) this.say('s' + e.id, `Siedlerschiff nach ${e.name} (${e.fert.concat(e.deps)})`); }
  resHave(r) { const I = this.s.w.islands.find(q => this.s.isl[q.id].o === 0 && (q.fert.includes(r) || q.deps.includes(r))); return I ? I.id : -1; }
  buy(r) { const s = this.s; for (const a of s.ai) if (IR.D.NEIGHBORS[a.id - 1].sells.includes(r) && s.isl[0].stock[r] < 10 && s.gold > 900) s.deal(a.id, 'kauf', r, 20, 0); }
  routes() {
    const s = this.s, col = s.mine().filter(I => I.id); const ships = s.ships.filter(q => q.o === 0 && !q.task);
    const per = ships.map(() => []); if (!ships.length) return; col.forEach((I, n) => { const raw = ['hopfen', 'erz', 'gewuerze', 'trauben', 'golderz', 'seide'].filter(g => this.cnt(PRODUCER[g], I.id)); const l = per[n % ships.length]; for (const g of raw) l.push({ g, from: I.id, to: 0, n: Math.floor(40 / raw.length / Math.ceil(col.length / ships.length)) }); for (const [g, k, q] of [['ziegel', 15, 12], ['holz', 20, 12], ['werkzeug', 4, 5], ['kleidung', 6, 6], ['stein', 15, 5]]) if (I.stock[g] < q) l.push({ g, from: 0, to: I.id, n: g === 'werkzeug' ? 4 : 8, keep: k }); });
    ships.forEach((sh, n) => { const ord = per[n]; if (!ord.length) return; const key = JSON.stringify(ord.map(o => o.g + o.from)), r = s.routeOf(sh); if (!r || (r.key !== key && s.time - (r.t0 || 0) > 90)) { const q = s.addRoute(sh.id, ord); q.key = key; q.t0 = s.time; } });
  }
  campaign() { const s = this.s, c = s.camp; if (c.over) return; if (c.m === 4) { if (!s.stats.sold) { const g = IR.D.NEIGHBORS[0].buys.find(g => s.isl[0].stock[g] > 12); if (g) s.deal(1, 'verkauf', g, 8, 0); } if (!s.stats.contracts) s.propose(1, 'verkauf', 'fisch', 8, 0); } if (c.m === 5 && !s.stats.feasts) s.feast(0); }
}
export function run(o) {
  const s = new IR.Sim(o); if (o.mode === 'kampagne') s.camp = new IR.Campaign(s); const bot = new Bot(s, o.log); const max = (o.max || 120) * 60; const t0 = Date.now(); const ms = {}; let n = 0;
  while (s.time < max) { s.step(.2); if (++n % 10 === 0) bot.think(); for (const e of s.ev) { if (e.t === 'upgrade' && e.first) { ms['T' + e.tier] = (s.time / 60).toFixed(1); if (o.log) console.log(`  ${(s.time / 60).toFixed(1)} min  *** Erste ${TIERS[e.tier].name}`); } if (e.t === 'mission') { ms['M' + (e.m + 1)] = (s.time / 60).toFixed(1); if (o.log) console.log(`  ${(s.time / 60).toFixed(1)} min  === Auftrag ${e.m + 1} erfüllt`); } if (e.t === 'msg' && o.log > 1) console.log('       ', (s.time / 60).toFixed(1), e.txt); } s.ev.length = 0;
    if (o.log && n % 1500 === 0) console.log(`  ${(s.time / 60).toFixed(0)}min Gold ${s.gold | 0} Bilanz ${s.bal.net | 0} Pop ${s.isl[0].pop.map(p => p | 0)} Häuser ${bot.cnt('haus')} Geb ${s.b.filter(b => b.o === 0).length} Stimmung ${s.isl[0].mood.toFixed(2)} Arbeit ${s.isl[0].work | 0}/${s.isl[0].need} | ${bot.block} | ${Object.entries(s.isl[0].stock).filter(e => e[1] >= 1).map(e => e[0] + (e[1] | 0)).join(' ')}`);
    if (o.mode === 'kampagne' ? s.camp.over : s.popTier(3) >= (o.goal || 20)) break; }
  if (o.mode === 'kampagne' ? s.camp.over : s.popTier(3) >= (o.goal || 20)) ms.fertig = (s.time / 60).toFixed(1); return { s, bot, ms, real: Date.now() - t0 };
}
if (process.argv[1].endsWith('bot.mjs')) { const [, , seed = '4711', diff = 'normal', mode = 'frei', max = '90', log = '1'] = process.argv; const r = run({ seed: +seed, diff, mode, max: +max, log: +log }); console.log(r.ms, 'Rechenzeit', r.real, 'ms'); console.log(r.s.problems().slice(0, 10).map(p => `${p.t || ''} ${p.ids.length}x ${p.txt} -> ${p.fix}`).join('\n')); }
