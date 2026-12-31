/* Inselreich – Simulation (ohne Darstellung, läuft auch in Node) */
(function () {
'use strict';
const IR = globalThis.IR, D = IR.D, W = IR.World, { B, GOODS, TIERS, SHIPS } = D, { N, V, clamp } = W;
const OUT_CAP = 6, IN_CAP = 6, CARRY = 5, WALK = 1.9;
const FOOD = { weizen: 1, hopfen: 1, gewuerz: 1, weinberg: 1, seidenfarm: 1, milchhof: 1, schaeferei: 1 };

class Sim {
  constructor(o) {
    o = o || {};
    this.seed = (o.seed || 1) >>> 0; this.diff = o.diff || 'normal'; this.mode = o.mode || 'frei';
    this.df = D.DIFF[this.diff]; this.w = W.generate(this.seed); this.R = W.rng(this.seed ^ 0x5bd1e995);
    this.time = 20; this.day0 = .31; this.gold = this.df.gold; this.nid = 1;
    this.b = []; this.bm = new Map(); this.grid = new Int32Array(N * N); this.road = new Uint8Array(N * N);
    this.rdist = new Int16Array(N * N).fill(-1); this.rnext = new Int32Array(N * N).fill(-1); this.rstore = new Int32Array(N * N).fill(-1);
    this.ships = []; this.routes = []; this.ev = []; this.contracts = []; this.offers = []; this.maxT = [10, 0, 0, 0];
    this.unlocked = {}; this.weather = { k: 'klar', t: 90, v: 0 }; this.effects = {}; this.pirate = null; this.nextEvent = 330; this.nextPirate = 780; this.crown = 0;
    this.hist = []; this.stats = { built: 0, sold: 0, traded: 0, contracts: 0, pirates: 0, fires: 0, feasts: 0, settled: 0 }; this.produced = {}; this.trade = { in: 0, out: 0 }; this.tradeLog = [];
    this.isl = this.w.islands.map(I => ({ id: I.id, name: I.name, o: -1, stock: null, cap: 0, sup: {}, pop: [0, 0, 0, 0], settlers: 0, work: 0, need: 0, eff: 1, mood: 0, up: [1, 1, 1], roads: new Set(), rv: 0, tv: 0, kontor: null, use: {}, made: {}, rateM: {}, rateU: {} }));
    this.roadVer = 1; this.bver = 1; this.acc1 = 0; this.accT = 0; this.won = false; this.camp = null;
    this.ai = D.NEIGHBORS.map((n, i) => ({ id: i + 1, rep: i ? 42 : 55, next: this.df.ai * (i ? .8 : 1.1), grow: 20, treaty: {}, pf: {}, goal: null, offerT: 240 + i * 130 }));
    if (!o.blank) this.setup();
  }
  /* ---------- Hilfen ---------- */
  emit(t, d) { if (this.ev.length < 400) this.ev.push(Object.assign({ t }, d)); }
  msg(txt, kind, at) { this.emit('msg', { txt, kind: kind || 'info', at }); }
  get(id) { return this.bm.get(id); }
  mine() { return this.isl.filter(i => i.o === 0); }
  popTotal() { let s = 0; for (const i of this.isl) if (i.o === 0) s += i.pop[0] + i.pop[1] + i.pop[2] + i.pop[3] + i.settlers; return s; }
  popTier(t) { let s = 0; for (const i of this.isl) if (i.o === 0) for (let k = t; k < 4; k++) s += i.pop[k]; return s; }
  hour() { return ((this.time / D.DAY + this.day0) % 1) * 24; }
  isUnlocked(id) { return !!this.unlocked[id]; }
  center(b) { const s = B[b.t].s / 2; return { x: b.x + s, z: b.z + s }; }

  setup() {
    const H = this.w.islands[0], p = H.best, me = this.isl[0]; me.o = 0;
    me.stock = this.newStock(); this.addB('kontor', p.x, p.z, p.r, 0, 1);
    me.stock.holz = this.df.holz; me.stock.fisch = 10; me.stock.werkzeug = 4; me.settlers = 10;
    this.addShip('kogge', 0, 0);
    this.ai.forEach((a, i) => { const id = i + 1, q = this.w.islands[id].best, I = this.isl[id]; I.o = a.id; this.addB('kontor', q.x, q.z, q.r, a.id, 1); this.aiStreets(id, 13); for (let k = 0; k < 9; k++) this.aiBuild(a, id); });
    this.net(0); this.checkUnlocks(true); this.second();
  }
  newStock() { const s = {}; for (const g in GOODS) s[g] = 0; return s; }

  /* ---------- Bauen ---------- */
  checkUnlocks(silent) {
    for (let t = 0; t < 4; t++) { const p = t === 0 ? this.popTotal() : this.popTier(t); if (p > this.maxT[t]) this.maxT[t] = p; }
    const neu = [];
    for (const k in B) if (!this.unlocked[k]) { const [t, n] = B[k].un; if (Math.floor(this.maxT[t] + 1e-6) >= n) { this.unlocked[k] = 1; neu.push(k); } }
    if (neu.length && !silent) { this.emit('unlock', { list: neu }); }
  }
  tileOk(x, z, isl) { if (x < 0 || z < 0 || x >= N || z >= N) return 'Außerhalb der Karte'; const k = z * N + x; if (this.w.type[k] === 0) return 'Hier ist Wasser'; if (this.w.type[k] === 3) return 'Hier ist es zu felsig'; if (isl !== undefined && this.w.isl[k] !== isl) return 'Andere Insel'; if (this.grid[k]) return 'Hier steht schon etwas'; if (this.road[k]) return 'Hier verläuft ein Weg'; return null; }
  canPlace(t, x, z, o, free) {
    const d = B[t], s = d.s; o = o || 0;
    if (x < 0 || z < 0 || x + s > N || z + s > N) return { ok: false, why: 'Außerhalb der Karte' };
    const kk = z * N + x; let id = this.w.isl[kk]; if (id < 0) id = this.w.isl[(z + s - 1) * N + x + s - 1];
    let depn = 0;
    if (id < 0) return { ok: false, why: 'Hier ist Wasser' };
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const e = this.tileOk(x + i, z + j, id); if (e) return { ok: false, why: e, isl: id }; const dp = this.w.dep[(z + j) * N + x + i]; if (dp) { if (d.dep && D.DEPOSITS[dp - 1] === d.dep) depn++; } }
    const I = this.isl[id], WI = this.w.islands[id]; let r;
    if (d.fert && !WI.fert.includes(d.fert)) return { ok: false, why: `${D.RES_NAME[d.fert]} wächst auf ${I.name} nicht`, isl: id };
    if (d.dep && depn < 5) return { ok: false, why: WI.deps.includes(d.dep) ? `Muss auf einem ${D.RES_NAME[d.dep]}vorkommen stehen (farbige Fläche)` : `Auf ${I.name} gibt es kein ${D.RES_NAME[d.dep]}vorkommen`, isl: id };
    if (d.coast) { const c = W.coastSide(this.w, x, z, s); if (!c) return { ok: false, why: 'Muss direkt an der Küste stehen', isl: id }; r = c.r; if (t === 'kontor' && !W.harbor(this.w, x, z, s, r)) return { ok: false, why: 'Hier ist das Wasser zu flach für Schiffe', isl: id }; }
    if (!free) {
      if (I.o !== o) return { ok: false, why: I.o < 0 ? 'Diese Insel ist noch nicht besiedelt' : `Die Insel gehört ${D.NEIGHBORS[I.o - 1].name}`, isl: id };
      if (!this.unlocked[t]) return { ok: false, why: 'Noch nicht freigeschaltet', isl: id };
      const m = this.missing(d.cost, id); if (m) return { ok: false, why: m, isl: id, poor: 1 };
    }
    if (r === undefined) r = this.faceRoad(x, z, s);
    return { ok: true, isl: id, r, info: this.placeInfo(t, x, z, id) };
  }
  faceRoad(x, z, s) { // Tür zum Weg drehen
    let best = 0, bn = 0; for (let r = 0; r < 4; r++) { let n = 0; for (let i = 0; i < s; i++) { const [a, b] = r === 0 ? [x + i, z + s] : r === 1 ? [x + s, z + i] : r === 2 ? [x + i, z - 1] : [x - 1, z + i]; if (a >= 0 && b >= 0 && a < N && b < N && this.road[b * N + a]) n++; } if (n > bn) { bn = n; best = r; } } return best;
  }
  placeInfo(t, x, z, id) {
    const d = B[t], s = d.s, out = []; const near = this.edgeRoad(x, z, s);
    if (d.trees) { const e = this.treeEff(x + s / 2, z + s / 2, d.rad); out.push({ good: e > .7, txt: `Wald in Reichweite: ${Math.round(e * 100)} %` }); }
    if (d.serv || t === 'brunnen' || d.deco) { let n = 0; for (const b of this.b) if (b.t === 'haus' && b.i === id && Math.hypot(b.x + 1 - x - s / 2, b.z + 1 - z - s / 2) <= d.rad) n++; out.push({ good: n > 0, txt: `${n} ${n === 1 ? 'Haus' : 'Häuser'} im Umkreis` }); }
    if (t !== 'kontor' && !d.deco && t !== 'brunnen') { if (!near.any && !this.touchStore(x, z, s, id)) out.push({ good: false, txt: 'Noch kein Weg daneben' }); else if (near.any && !near.conn && !this.touchStore(x, z, s, id)) out.push({ good: false, txt: 'Der Weg führt noch nicht zum Lager' }); }
    if (t === 'haus' && out.length === 0) { const m = this.b.some(b => b.t === 'markt' && b.i === id && b.o === 0 && Math.hypot(b.x + 1.5 - x - 1, b.z + 1.5 - z - 1) <= B.markt.rad); if (!m && this.b.some(b => b.t === 'markt' && b.i === id)) out.push({ good: false, txt: 'Außer Reichweite des Marktplatzes' }); }
    return out;
  }
  missing(cost, id, mul) {
    const I = this.isl[id], m = []; mul = mul || 1;
    for (const g in cost) { if (g === 'g') { if (this.gold < cost.g * mul) m.push(`${Math.ceil(cost.g * mul - this.gold)} Taler`); } else if (!I.stock || I.stock[g] + 1e-6 < cost[g] * mul) m.push(`${Math.ceil(cost[g] * mul - (I.stock ? I.stock[g] : 0))} ${GOODS[g].name}`); }
    if (!m.length) return null; const big = I.stock && Object.keys(cost).some(g => g !== 'g' && cost[g] * mul > I.cap);
    return 'Es fehlen ' + m.join(', ') + (big ? `. Dein Lager fasst nur je ${I.cap}, baue zuerst ein Lagerhaus` : '');
  }
  upMissing(t, I) { // Aufstieg: Baustoffe plus Reserve; der allererste Aufstieg einer Stufe darf an die Reserve
    const up = TIERS[t].up, m = [], first = !this.maxT[t + 1], R = D.RESERVE[this.maxT[3] ? 3 : this.maxT[2] ? 2 : this.maxT[1] ? 1 : 0]; for (const g in up) { const need = up[g] + (first ? 0 : R[g] || 0); if (I.stock[g] < need) m.push(`${Math.ceil(need - I.stock[g])} ${GOODS[g].name}`); }
    return m.length ? 'Es fehlen ' + m.join(', ') + (first ? '' : ' (eine Reserve bleibt für deine Bauten im Lager)') : null; }
  pay(cost, id, mul) { mul = mul || 1; for (const g in cost) if (g === 'g') this.gold -= cost.g * mul; else this.isl[id].stock[g] -= cost[g] * mul; }
  addB(t, x, z, r, o, done, tier) {
    const d = B[t], i = this.w.isl[z * N + x], b = { id: this.nid++, t, x, z, r, o, i, c: done ? 1 : 0, born: this.time };
    if (d.out) { b.prog = 0; b.inb = {}; b.out = 0; b.util = 0; b.car = null; b.pause = 0; b.eff = 1; if (d.in) for (const g in d.in) b.inb[g] = 0; }
    if (t === 'haus') { b.tier = tier || 0; b.pop = o ? 6 : 0; b.sat = o ? 1 : 0; b.ok = 0; b.lock = 0; b.miss = []; b.v = (x * 7 + z * 13) % 4; }
    if (d.serv) b.pause = 0;
    this.b.push(b); this.bm.set(b.id, b);
    for (let j = 0; j < d.s; j++) for (let k = 0; k < d.s; k++) { const q = (z + j) * N + x + k; this.grid[q] = b.id; if (this.w.tree[q]) { this.w.tree[q] = 0; this.isl[i].tv++; } }
    if (t === 'kontor') { const I = this.isl[i]; I.kontor = b.id; b.hb = W.harbor(this.w, x, z, 3, r); }
    if (d.store) this.capOf(i);
    this.bver++; return b;
  }
  capOf(i) { let c = 0; for (const b of this.b) if (b.i === i && b.o === 0 && B[b.t].store && b.c >= 1 && !b.ruin) c += B[b.t].store; this.isl[i].cap = Math.max(60, c); }
  place(t, x, z) {
    const c = this.canPlace(t, x, z, 0); if (!c.ok) return c;
    this.pay(B[t].cost, c.isl); const b = this.addB(t, x, z, c.r, 0, 0); this.stats.built++; b.paid = 1;
    this.net(c.isl); this.emit('build', { b: b.id, x: x + B[t].s / 2, z: z + B[t].s / 2 }); c.b = b; return c;
  }
  placeRoad(list) { // Liste von Kachelindizes; baut so viele wie bezahlbar
    let n = 0, id = -1, why = null;
    for (const k of list) { const x = k % N, z = (k / N) | 0; if (this.road[k]) continue; const e = this.tileOk(x, z); if (e) { why = e; continue; } const i = this.w.isl[k]; if (this.isl[i].o !== 0) { why = 'Diese Insel gehört dir nicht'; continue; } if (this.gold < 2) { why = 'Es fehlen Taler'; break; } this.gold -= 2; this.setRoad(k, 1); id = i; n++; }
    if (n) { this.net(id); this.emit('road', { n }); } return { n, why };
  }
  setRoad(k, v) { const i = this.w.isl[k], I = this.isl[i]; this.road[k] = v; if (v) { I.roads.add(k); if (this.w.tree[k]) { this.w.tree[k] = 0; I.tv++; } } else I.roads.delete(k); I.rv++; this.roadVer++; }
  roadPath(a, b) { // Weg-Vorschau: A* über freie Kacheln, bestehende Wege sind billig
    if (a === b) return [a]; const id = this.w.isl[a]; if (id < 0 || this.w.isl[b] !== id) return [a];
    const bx = b % N, bz = (b / N) | 0, dist = new Map([[a, 0]]), from = new Map(), dirOf = new Map(), open = [[0, a]]; let it = 0;
    while (open.length && it++ < 9000) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [, k] = open[m]; open[m] = open[open.length - 1]; open.pop();
      if (k === b) { const p = [b]; let c = b; while (c !== a) { c = from.get(c); p.push(c); } return p.reverse(); }
      const x = k % N, z = (k / N) | 0, dk = dist.get(k);
      for (let r = 0; r < 4; r++) { const nx = x + W.DIRV[r][0], nz = z + W.DIRV[r][1]; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const q = nz * N + nx; if (this.w.isl[q] !== id || this.w.type[q] === 3 || this.w.type[q] === 0 || this.grid[q]) continue; const nd = dk + (this.road[q] ? .5 : 1) + (dirOf.get(k) !== undefined && dirOf.get(k) !== r ? .35 : 0); if (!dist.has(q) || nd < dist.get(q) - 1e-6) { dist.set(q, nd); from.set(q, k); dirOf.set(q, r); open.push([nd + (Math.abs(nx - bx) + Math.abs(nz - bz)) * .6, q]); } }
    }
    return [a];
  }
  demolish(id, silent) {
    const b = this.get(id); if (!b || b.o !== 0) return { ok: false, why: 'Das gehört dir nicht' };
    if (b.t === 'kontor') return { ok: false, why: 'Das Kontor ist das Herz der Siedlung und bleibt stehen' };
    const d = B[b.t], fresh = this.time - b.born < 15 && !b.ruin, f = fresh ? 1 : .5;
    if (!silent) for (const g in d.cost) if (g === 'g') this.gold += d.cost.g * f; else this.isl[b.i].stock[g] = Math.min(this.isl[b.i].cap, this.isl[b.i].stock[g] + Math.floor(d.cost[g] * f));
    this.removeB(b); this.net(b.i); this.emit('demolish', { x: b.x + d.s / 2, z: b.z + d.s / 2, s: d.s }); return { ok: true, fresh };
  }
  removeB(b) { const s = B[b.t].s; for (let j = 0; j < s; j++) for (let k = 0; k < s; k++) this.grid[(b.z + j) * N + b.x + k] = 0; this.b.splice(this.b.indexOf(b), 1); this.bm.delete(b.id); if (B[b.t].store) this.capOf(b.i); this.bver++; }
  removeRoad(k) { if (!this.road[k] || this.isl[this.w.isl[k]].o !== 0) return false; this.setRoad(k, 0); this.net(this.w.isl[k]); return true; }

  /* ---------- Wegenetz ---------- */
  *edge(x, z, s) { for (let i = 0; i < s; i++) { yield (z + s) * N + x + i; yield (z - 1) * N + x + i; yield (z + i) * N + x + s; yield (z + i) * N + x - 1; } }
  net(i) { // Abstand jeder Wegkachel zum nächsten Lager (Breitensuche)
    const I = this.isl[i], q = []; for (const k of I.roads) { this.rdist[k] = -1; this.rnext[k] = -1; this.rstore[k] = -1; }
    for (const b of this.b) if (b.i === i && B[b.t].store && b.c >= 1 && !b.ruin) for (const k of this.edge(b.x, b.z, B[b.t].s)) if (this.road[k] && this.rdist[k] < 0) { this.rdist[k] = 0; this.rstore[k] = b.id; q.push(k); }
    for (let n = 0; n < q.length; n++) { const k = q[n]; for (const o of [1, -1, N, -N]) { const p = k + o; if (this.road[p] && this.rdist[p] < 0) { this.rdist[p] = this.rdist[k] + 1; this.rnext[p] = k; this.rstore[p] = this.rstore[k]; q.push(p); } } }
    for (const b of this.b) if (b.i === i) b.con = this.link(b);
  }
  edgeRoad(x, z, s) { let any = false, best = -1, bd = 1e9; for (const k of this.edge(x, z, s)) if (this.road[k]) { any = true; if (this.rdist[k] >= 0 && this.rdist[k] < bd) { bd = this.rdist[k]; best = k; } } return { any, conn: best >= 0, k: best, d: bd }; }
  touchStore(x, z, s, i) { for (const k of this.edge(x, z, s)) { const b = this.bm.get(this.grid[k]); if (b && b.o === 0 && B[b.t].store && b.c >= 1 && !b.ruin) return b; } return null; }
  link(b) { const s = B[b.t].s; if (B[b.t].store) return { st: b.id, k: -1, d: 0 }; const t = this.touchStore(b.x, b.z, s, b.i); if (t) return { st: t.id, k: -1, d: 0 }; const e = this.edgeRoad(b.x, b.z, s); return e.conn ? { st: this.rstore[e.k], k: e.k, d: e.d + 1 } : null; }
  pathOf(b) { const c = b.con, a = this.center(b), pts = [[a.x, a.z]]; if (!c) return null; let k = c.k, last = -1; while (k >= 0) { pts.push([k % N + .5, ((k / N) | 0) + .5]); last = k; k = this.rnext[k]; } const s = this.get(last >= 0 ? this.rstore[last] : c.st); if (!s) return null; const e = this.center(s); pts.push([e.x, e.z]);
    // Türpunkte statt Gebäudemitte
    if (pts.length > 2) { pts[0] = [(pts[0][0] + pts[1][0] * 2) / 3, (pts[0][1] + pts[1][1] * 2) / 3]; const n = pts.length - 1; pts[n] = [(pts[n][0] + pts[n - 1][0] * 2) / 3, (pts[n][1] + pts[n - 1][1] * 2) / 3]; } return { pts, st: s.id }; }

  /* ---------- Zeitschritt ---------- */
  step(dt) {
    this.time += dt; this.acc1 += dt;
    for (const b of this.b) {
      if (b.c < 1) { b.c = Math.min(1, b.c + dt / (4 + B[b.t].s * 2)); if (b.c >= 1) { b.c = 1; if (b.o === 0) { this.emit('done', { b: b.id }); if (B[b.t].store) { this.capOf(b.i); this.net(b.i); } if (b.t === 'schloss') this.victory(); } } continue; }
      if (b.o !== 0) continue;
      if (b.fire) this.burn(b, dt);
      if (B[b.t].out) this.produce(b, dt);
    }
    for (let i = this.ships.length - 1; i >= 0; i--) this.moveShip(this.ships[i], dt);
    if (this.pirate) this.movePirate(dt);
    while (this.acc1 >= 1) { this.acc1 -= 1; this.second(); }
  }
  treeEff(x, z, rad) { let n = 0; for (let j = Math.floor(z - rad); j <= z + rad; j++) for (let i = Math.floor(x - rad); i <= x + rad; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; if ((i + .5 - x) ** 2 + (j + .5 - z) ** 2 <= rad * rad && this.w.tree[j * N + i] >= 60) n++; } return clamp(n / 14, 0, 1); }
  produce(b, dt) {
    const d = B[b.t], I = this.isl[b.i]; let run = 0;
    if (b.ruin || b.fire || b.pause) b.wait = 'aus';
    else if (!b.con) b.wait = 'weg';
    else {
      if (b.prog <= 0) { // neuer Durchgang
        let miss = null; if (d.in) for (const g in d.in) if ((b.inb[g] || 0) < d.in[g]) { miss = g; break; }
        if (b.out >= OUT_CAP) b.wait = 'voll'; else if (miss) b.wait = miss; else { if (d.in) for (const g in d.in) b.inb[g] -= d.in[g]; b.prog = 1e-6; b.wait = null; }
      }
      if (b.prog > 0) { run = b.eff; b.prog += dt * b.eff / d.time; b.wait = null; if (b.prog >= 1) { b.prog = 0; b.out++; this.produced[d.out] = (this.produced[d.out] || 0) + 1; I.made[d.out] = (I.made[d.out] || 0) + 1; if (d.trees) this.chop(b); } }
      this.carry(b, dt, I, d);
    }
    if (b.car && (b.ruin || !b.con || b.pause || b.fire)) this.carry(b, dt, I, d);
    b.util += (run - b.util) * Math.min(1, dt / 25);
  }
  chop(b, only) { // Baum fällen und nachpflanzen; only = nur pflanzen
    const x = b.x + 1, z = b.z + 1, r = B.holz.rad; let full = [], empty = [];
    for (let j = z - r; j <= z + r; j++) for (let i = x - r; i <= x + r; i++) { if (i < 0 || j < 0 || i >= N || j >= N || (i + .5 - x) ** 2 + (j + .5 - z) ** 2 > r * r) continue; const k = j * N + i; if (this.w.isl[k] !== b.i) continue; const t = this.w.tree[k]; if (t >= 90) full.push(k); else if (!t && this.w.type[k] === 2 && !this.grid[k] && !this.road[k] && !this.w.dep[k] && !this.nearRoad(k)) empty.push(k); }
    const I = this.isl[b.i]; if (!only && full.length > 12) { const k = this.R.pick(full); this.w.tree[k] = 12; I.tv++; this.emit('chop', { x: k % N + .5, z: ((k / N) | 0) + .5 }); }
    if (only || full.length > 12) { if (empty.length && full.length < 34 && (only || this.R() < .6)) { this.w.tree[this.R.pick(empty)] = 10; I.tv++; } }
  }
  nearRoad(k) { return this.road[k + 1] || this.road[k - 1] || this.road[k + N] || this.road[k - N]; }
  carry(b, dt, I, d) { // Träger pendelt sichtbar zwischen Betrieb und Lager
    let c = b.car;
    if (!c) {
      if (!b.con || b.pause || b.ruin || b.fire) return;
      let want = null, low = false; if (d.in) for (const g in d.in) { if (b.inb[g] <= IN_CAP - 3 && I.stock[g] >= 1) want = want || g; if (b.inb[g] < 1.5 && I.stock[g] >= 1) low = true; }
      const room = I.stock[d.out] < I.cap - .5; const goOut = b.out >= 1 && room && (b.out >= Math.min(3, d.time > 16 ? 2 : 3) || low);
      if (!goOut && !(want && (low || b.out > 0))) return;
      const p = this.pathOf(b); if (!p) return; const n = room ? Math.min(CARRY, Math.floor(b.out)) : 0; b.out -= n;
      c = b.car = { p: p.pts, st: p.st, s: 0, f: 0, back: 0, g: n ? d.out : null, n }; return;
    }
    let mv = WALK * dt; const P = c.p, nseg = P.length - 1;
    while (mv > 0) {
      const a = P[c.s], e = P[c.s + 1], L = Math.hypot(e[0] - a[0], e[1] - a[1]) || .01, left = c.back ? c.f * L : (1 - c.f) * L;
      if (mv < left) { c.f += (c.back ? -1 : 1) * mv / L; break; } mv -= left;
      if (!c.back) { if (c.s + 1 >= nseg) { this.atStore(b, c, I, d); c.back = 1; c.f = 1; break; } c.s++; c.f = 0; }
      else { if (c.s === 0) { if (c.g) { if (c.g === d.out) b.out += c.n; else b.inb[c.g] += c.n; if (c.g2) b.inb[c.g2] += c.n2; } b.car = null; break; } c.s--; c.f = 1; }
    }
  }
  atStore(b, c, I, d) {
    if (c.g) { const n = Math.min(c.n, Math.max(0, I.cap - I.stock[c.g])); I.stock[c.g] += n; c.n -= n; if (c.n > .01) return; c.g = null; c.n = 0; }
    if (d.in) for (const g in d.in) { const n = Math.min(CARRY, Math.floor(I.stock[g]), Math.ceil(IN_CAP - b.inb[g])); if (n > 0) { I.stock[g] -= n; if (!c.g) { c.g = g; c.n = n; } else { c.g2 = g; c.n2 = n; } } }
  }

  /* ---------- Wirtschaft im Sekundentakt ---------- */
  second() {
    this.weatherTick();
    let tax = 0, up = 0; const taxT = [0, 0, 0, 0], upC = {};
    const servs = {}, decos = []; const w = this.weather.k, harvest = this.effects.ernte > this.time;
    for (const b of this.b) if (b.o === 0 && b.c >= 1 && !b.ruin && !b.fire) { const d = B[b.t]; if (d.serv && !b.pause && b.con) (servs[b.i + d.serv] = servs[b.i + d.serv] || []).push([b.x + d.s / 2, b.z + d.s / 2, d.rad * d.rad]); if (d.deco) decos.push([b.x + d.s / 2, b.z + d.s / 2, d.rad * d.rad, d.deco]); }
    for (const I of this.isl) { if (I.o !== 0) continue; I.need = 0; I.pop = [0, 0, 0, 0]; I.homes = 0; I.moodS = 0; }
    for (const b of this.b) { if (b.o !== 0 || b.c < 1) continue; const d = B[b.t], I = this.isl[b.i]; if (b.t === 'haus') { I.pop[b.tier] += b.pop; continue; } if (!b.pause && !b.ruin) I.need += d.w; const u = d.up * (b.pause ? .5 : 1); if (u) { up += u; upC[d.cat] = (upC[d.cat] || 0) + u; } }
    for (const I of this.isl) {
      if (I.o !== 0) continue; I.work = I.settlers; for (let t = 0; t < 4; t++) I.work += I.pop[t] * TIERS[t].work;
      I.eff = I.need > 0 ? clamp(I.work / I.need, .1, 1) : 1;
      // Treibholz: verhindert, dass man ohne Holz festsitzt
      if (I.stock.holz < 12) I.stock.holz += .16; if (I.stock.fisch < 3 && I.pop[0] < 1) I.stock.fisch += .02;
      // Verbrauch
      const use = {}; for (let t = 0; t < 4; t++) for (const g in TIERS[t].needs) use[g] = (use[g] || 0) + I.pop[t] / 10 * TIERS[t].needs[g] * this.df.use / 60;
      I.use = use; for (const g in GOODS) { const u = use[g] || 0; let r; if (u > 0) { const got = Math.min(u, I.stock[g]); I.stock[g] -= got; r = got / u; } else r = I.stock[g] >= 1 ? 1 : 0; I.sup[g] = (I.sup[g] || 0) + (r - (I.sup[g] || 0)) * (r > (I.sup[g] || 0) ? .2 : .045); }
    }
    const fest = {}; for (const i in this.effects) if (i.startsWith('fest') && this.effects[i] > this.time) fest[i.slice(4)] = 1;
    for (const b of this.b) {
      if (b.o !== 0 || b.c < 1) continue; const d = B[b.t], I = this.isl[b.i];
      if (d.out) { let e = I.eff; if (d.trees) { if (((this.time | 0) + b.id) % 6 === 0 || b.te === undefined) { b.te = this.treeEff(b.x + 1, b.z + 1, d.rad); if (!b.pause && !b.ruin && b.te < 1) { this.chop(b, 1); this.chop(b, 1); } } e *= Math.max(.2, b.te); }
        if (d.farm || b.t === 'milchhof' || b.t === 'schaeferei') { if (harvest) e *= 1.5; else if (w === 'regen') e *= 1.1; } if (b.t === 'fischer' && w === 'sturm') e *= .4; if (this.gold < -300) e *= .6; if (fest[b.i]) e *= .9; b.eff = e; }
      if (b.t === 'haus') { const t = TIERS[b.tier]; let sw = 0, sv = 0; b.miss.length = 0;
        if (b.ruin || b.fire) { b.pop = Math.max(0, b.pop - .3); b.sat = 0; continue; }
        if (!b.con) { b.miss.push('weg'); b.sat += (0 - b.sat) * .1; b.pop = Math.max(0, b.pop - .1); b.ok = 0; continue; }
        for (const g in t.needs) { const wt = g === t.main ? 1.5 : 1, s = I.sup[g]; sw += wt; sv += wt * s; if (s < .8) b.miss.push(g); }
        for (const s of t.serv) { sw += .8; let hit = false; const l = servs[b.i + s]; if (l) for (const q of l) if ((q[0] - b.x - 1) ** 2 + (q[1] - b.z - 1) ** 2 <= q[2]) { hit = true; break; } if (hit) sv += .8; else b.miss.push('@' + s); }
        let bonus = fest[b.i] ? .2 : 0, dc = 0; for (const q of decos) if ((q[0] - b.x - 1) ** 2 + (q[1] - b.z - 1) ** 2 <= q[2]) dc += q[3]; bonus += Math.min(.1, dc);
        b.sat += (clamp(sv / sw + bonus, 0, 1) - b.sat) * .12; const tgt = t.cap * Math.min(1, .28 + .85 * b.sat); b.pop += clamp(tgt - b.pop, -.12, .28);
        const inc = b.pop / 10 * t.tax * (.45 + .55 * b.sat) * this.df.tax; tax += inc; taxT[b.tier] += inc; I.homes++; I.moodS += b.sat;
        // Aufstieg
        if (b.tier < 3) { b.ok = !b.miss.length && b.pop > t.cap * .93 ? b.ok + 1 : 0; b.upw = 0; if (b.ok > 14) { if (b.lock || !I.up[b.tier]) b.upw = 'gesperrt'; else { const m = this.upMissing(b.tier, I); if (m) b.upw = m; else if (this.time >= (I.nextUp || 0)) { I.nextUp = this.time + 5; this.pay(t.up, b.i); b.tier++; b.ok = 0; this.bver++; const first = !this.maxT[b.tier]; this.emit('upgrade', { b: b.id, tier: b.tier, first }); if (first) this.msg(`Die ersten ${TIERS[b.tier].name} wohnen jetzt auf ${I.name}!`, 'gut', { x: b.x, z: b.z }); } } } }
      }
    }
    for (const I of this.isl) if (I.o === 0) I.mood = I.homes ? I.moodS / I.homes : .6;
    // Handel & Schiffsunterhalt
    let su = 0; for (const s of this.ships) if (s.o === 0) su += s.type === 'handel' ? 12 : 5; up += su; upC.schiffe = su;
    this.gold += (tax - up) / 60; this.bal = { tax, up, taxT, upC, net: tax - up };
    this.tradeLog = this.tradeLog.filter(e => this.time - e[0] < 300); this.bal.trade = this.tradeLog.reduce((a, e) => a + e[1], 0) / Math.min(5, Math.max(1, this.time / 60));
    if (this.gold < 60 && this.bal.net <= 0 && this.time > this.crown) { this.crown = this.time + 300; this.gold += 600; this.msg('Die Krone schickt 600 Taler Hilfsgeld. Prüfe in der Übersicht, welche Betriebe zu viel Unterhalt kosten.', 'warn'); }
    const T = Math.floor(this.time);
    if (T % 10 === 0) { this.hist.push([T, Math.round(this.gold), Math.round(this.popTotal()), Math.round(this.moodAll() * 100), Math.round(this.bal.net)]); if (this.hist.length > 240) this.hist = this.hist.filter((_, i) => i % 2 || i > 200); }
    if (T % 4 === 0) this.growTrees();
    if (T % 30 === 0) for (const I of this.isl) if (I.o === 0) { I.rateM = I.made; I.made = {}; for (const g in I.rateM) I.rateM[g] *= 2; }
    this.checkUnlocks(); this.routeInfo(); this.aiTick(); this.eventTick(); this.contractTick();
    if (this.camp) this.camp.tick();
  }
  moodAll() { let s = 0, n = 0; for (const I of this.isl) if (I.o === 0 && I.homes) { s += I.moodS; n += I.homes; } return n ? s / n : .6; }
  growTrees() { const t = this.w.tree; for (const I of this.isl) { let ch = 0; for (const k of this.w.islands[I.id].tiles) if (t[k] && t[k] < 95) { const o = t[k] / 20 | 0; t[k] += 3; if ((t[k] / 20 | 0) !== o) ch = 1; } if (ch) I.tv++; } }

  /* ---------- Warum läuft etwas nicht? ---------- */
  why(b) { // Liste {sev 0..2, code, txt, fix}
    const d = B[b.t], I = this.isl[b.i], out = []; if (b.o !== 0) return out; const add = (sev, code, txt, fix) => out.push({ sev, code, txt, fix });
    if (b.c < 1) return out;
    if (b.fire) add(2, 'feuer', 'Es brennt!', 'Tippe auf „Löschen“. Ein Brunnen in der Nähe löscht künftig von allein.');
    if (b.ruin) { add(2, 'ruine', 'Nach dem Brand zerstört', 'Reparieren kostet die Hälfte der Baukosten.'); return out; }
    if (b.pause) { add(0, 'pause', 'Betrieb ruht auf deinen Wunsch', 'Mit „Weiterarbeiten“ geht es los.'); return out; }
    if (!b.con && !d.deco && b.t !== 'brunnen' && b.t !== 'schloss') add(2, 'weg', 'Kein Weg zum Kontor oder Lagerhaus', 'Baue einen Weg, der dieses Gebäude mit dem Kontor oder einem Lagerhaus verbindet.');
    if (b.t === 'haus') {
      const t = TIERS[b.tier]; for (const m of b.miss) { if (m === 'weg') continue; if (m[0] === '@') { const s = m.slice(1), has = this.b.some(q => q.i === b.i && q.o === 0 && B[q.t].serv === s && q.c >= 1); const bid = s; add(b.sat < .45 ? 2 : 1, 'dienst:' + s, `Wunsch: ${D.SERV_NAME[s]}`, !this.unlocked[bid] ? this.unlockText(bid) : has ? `Zu weit entfernt. Baue näher an diesem Haus noch ein Gebäude: ${D.SERV_NAME[s]}.` : `Baue in der Nähe: ${D.SERV_NAME[s]}.`); }
        else add(m === t.main && b.sat < .6 ? 2 : 1, 'ware:' + m, `Es fehlt ${GOODS[m].name}`, this.supplyHint(m, b.i)); }
      if (b.upw && b.upw !== 'gesperrt') add(1, 'aufstieg', 'Bereit zum Aufstieg, aber es fehlt Baustoff', b.upw + '.');
      return out;
    }
    if (d.out && b.con) {
      if (I.eff < .7) add(I.eff < .45 ? 2 : 1, 'arbeiter', `Zu wenig Arbeitskräfte (${Math.floor(I.work)} von ${I.need})`, 'Baue mehr Wohnhäuser auf dieser Insel oder lass unwichtige Betriebe ruhen.');
      if (d.trees && b.te < .5) add(b.te < .25 ? 2 : 1, 'baeume', `Zu wenig Wald (${Math.round(b.te * 100)} %)`, 'Der Holzfäller pflanzt nach. Lass Platz um ihn frei oder baue ihn näher am Wald.');
      const lazy = b.util < .55 && this.time - b.born > 30;
      if (b.wait === 'voll') { if (I.stock[d.out] >= I.cap - 1) add(0, 'lagervoll', `Lager voll: ${GOODS[d.out].name}`, 'Kein Problem, es ist genug da. Verkaufe den Überschuss an Nachbarn oder baue ein Lagerhaus.'); else if (lazy) add(1, 'fern', `Das Lager ist weit weg (${b.con.d} Felder)`, 'Ein Lagerhaus in der Nähe verkürzt den Weg des Trägers.'); }
      else if (b.wait && GOODS[b.wait] && lazy) { const g = b.wait; if (I.stock[g] < 1) add(2, 'ware:' + g, `Es fehlt ${GOODS[g].name}`, this.supplyHint(g, b.i)); else if (b.con.d > 14) add(1, 'fern', `Der Träger ist lange unterwegs (${b.con.d} Felder)`, 'Ein Lagerhaus in der Nähe hilft.'); }
      if (b.t === 'fischer' && this.weather.k === 'sturm') add(0, 'sturm', 'Bei Sturm bleiben die Netze fast leer', 'Das legt sich wieder.');
      if (this.gold < -300) add(1, 'pleite', 'Die Kasse ist leer, alle arbeiten langsamer', 'Sieh in der Übersicht nach, was am meisten kostet.');
    }
    if (d.serv && !out.length && !this.b.some(h => h.t === 'haus' && h.i === b.i && Math.hypot(h.x + 1 - b.x - d.s / 2, h.z + 1 - b.z - d.s / 2) <= d.rad)) add(0, 'leer', 'Keine Häuser im Umkreis', 'Baue Wohnhäuser innerhalb des Kreises.');
    return out;
  }
  unlockText(id) { const [t, n] = B[id].un; if (this.unlocked[id]) return ''; return t === 0 ? `Freigeschaltet ab ${n} Bewohnern.` : `Freigeschaltet ab ${n} ${n === 1 ? TIERS[t].one : TIERS[t].name}.`; }
  supplyHint(g, i) {
    const p = D.PRODUCER[g], d = B[p], I = this.isl[i], WI = this.w.islands[i];
    const local = this.b.filter(b => b.o === 0 && b.t === p && b.i === i && b.c >= 1), any = this.b.some(b => b.o === 0 && b.t === p && b.i !== i);
    if (!this.unlocked[p]) return this.unlockText(p) + ' Bis dahin können Nachbarn liefern.';
    const can = (!d.fert || WI.fert.includes(d.fert)) && (!d.dep || WI.deps.includes(d.dep));
    if (local.length) { const bad = local.find(b => b.util < .5 && this.time - b.born > 40); if (bad && !this._deep) { this._deep = 1; const r = this.why(bad)[0]; this._deep = 0; if (r && r.sev) return `${d.name} auf ${I.name}: ${r.txt}. ${r.fix}`; } return `Die vorhandenen Betriebe reichen nicht. Baue noch ein Gebäude: ${d.name}.`; }
    if (can) return `Baue: ${d.name}.`;
    if (any) return `${d.name} gibt es bei dir auf einer anderen Insel. Richte eine Handelsroute nach ${I.name} ein.`;
    const isl = this.w.islands.find(q => this.isl[q.id].o === 0 && q.id !== i && ((!d.fert || q.fert.includes(d.fert)) && (!d.dep || q.deps.includes(d.dep)))) || this.w.islands.find(q => this.isl[q.id].o < 0 && ((!d.fert || q.fert.includes(d.fert)) && (!d.dep || q.deps.includes(d.dep))));
    const r = D.RES_NAME[d.fert || d.dep]; const sell = D.NEIGHBORS.find(a => a.sells.includes(g));
    return isl ? `${r} gibt es hier nicht. ${this.isl[isl.id].o === 0 ? 'Baue auf' : 'Besiedle'} ${isl.name}${sell ? ` oder kaufe bei ${sell.name}` : ''}.` : sell ? `Kaufe bei ${sell.name}.` : `${r} gibt es hier nicht.`;
  }
  problems() { // zusammengefasst für die Übersicht
    const m = new Map(); for (const b of this.b) { if (b.o !== 0) continue; for (const p of this.why(b)) { if (!p.sev) continue; const k = b.i + '|' + (b.t === 'haus' ? 'haus' : b.t) + '|' + p.code; let e = m.get(k); if (!e) m.set(k, e = { sev: p.sev, code: p.code, txt: p.txt, fix: p.fix, t: b.t, i: b.i, ids: [] }); e.ids.push(b.id); e.sev = Math.max(e.sev, p.sev); } }
    const l = [...m.values()]; for (const r of this.routes) if (r.prob) l.push({ sev: 1, code: 'route', txt: `Route von „${(this.ships.find(s => s.id === r.ship) || {}).name}“: ${r.prob}`, fix: r.fix || '', route: r.id, ids: [] });
    return l.sort((a, b) => b.sev - a.sev || b.ids.length - a.ids.length);
  }

  /* ---------- Schiffe und Routen ---------- */
  addShip(type, o, isl, extra) { const k = this.get(this.isl[isl].kontor), n = this.ships.filter(s => s.o === o).length; const s = Object.assign({ id: this.nid++, type, o, name: o ? '' : D.SHIP_NAMES[(this.shipNo = (this.shipNo || 0) + 1, this.shipNo - 1) % D.SHIP_NAMES.length], x: k.hb.x, z: k.hb.z, a: k.r * Math.PI / 2, at: isl, path: null, pi: 0, cargo: {}, st: 'dock', wait: 0, armed: 0, v: 0 }, extra); this.ships.push(s); return s; }
  load(s) { let n = 0; for (const g in s.cargo) n += s.cargo[g]; return n; }
  sail(s, x, z, to) { s.path = W.seaPath(this.w, { x: s.x, z: s.z }, { x, z }); s.pi = 1; s.st = 'sail'; s.to = to; s.at = null; }
  sailIsl(s, i) { const k = this.get(this.isl[i].kontor); if (s.at === i && s.st === 'dock') return true; const j = this.ships.filter(q => q.o === 0).indexOf(s) % 5, dv = W.DIRV[(k.r + 1) % 4], du = W.DIRV[k.r], l = [0, 1, -1, 2, -2][j] * 2.3, q = Math.abs(l) * .35; let x = k.hb.x + dv[0] * l + du[0] * q, z = k.hb.z + dv[1] * l + du[1] * q; if (W.heightAt(this.w, x, z) > -.7) { x = k.hb.x + du[0] * j * .8; z = k.hb.z + du[1] * j * .8; } this.sail(s, x, z, i); return false; }
  moveShip(s, dt) {
    if (s.st === 'sail') {
      const d = SHIPS[s.type] || SHIPS.kogge; let sp = (s.speed || d.speed) * (this.weather.k === 'sturm' ? .55 : 1); s.v += (sp - s.v) * Math.min(1, dt); let mv = s.v * dt; s.dist = (s.dist || 0) + mv;
      while (mv > 0 && s.path) { const p = s.path[s.pi], dx = p.x - s.x, dz = p.z - s.z, L = Math.hypot(dx, dz); if (L > .01) { const ta = Math.atan2(dx, dz); let da = ta - s.a; while (da > Math.PI) da -= 6.28318; while (da < -Math.PI) da += 6.28318; s.a += clamp(da, -1.6 * dt, 1.6 * dt); } if (mv < L) { s.x += dx / L * mv; s.z += dz / L * mv; break; } s.x = p.x; s.z = p.z; mv -= L; if (++s.pi >= s.path.length) { s.path = null; s.st = 'dock'; s.at = s.to; s.wait = 4; s.v = 0; this.arrive(s); } }
      return;
    }
    if (s.o !== 0) { if (s.wait > 0) s.wait -= dt; else if (s.next) { const f = s.next; s.next = null; this.aiShipNext(s, f); } return; }
    if (s.wait > 0) { s.wait -= dt; return; }
    if (s.task) this.settleStep(s); else this.routeStep(s);
  }
  arrive(s) { if (s.o === 0) this.emit('arrive', { s: s.id }); else this.aiArrive(s); }
  routeOf(s) { return this.routes.find(r => r.ship === s.id); }
  stops(r) { const l = []; for (const o of r.ord) { if (!l.includes(o.from)) l.push(o.from); if (!l.includes(o.to)) l.push(o.to); } return l.filter(i => this.isl[i].o === 0); }
  addRoute(ship, ord, once) { this.routes = this.routes.filter(r => r.ship !== ship); const r = { id: this.nid++, ship, ord: ord.map(o => ({ g: o.g, from: o.from, to: o.to, n: o.n, keep: o.keep || 0 })), on: 1, once: once ? 1 : 0, i: 0, moved: {}, prob: null }; this.routes.push(r); const s = this.ships.find(q => q.id === ship); if (s) { s.wait = Math.min(s.wait, 1); } return r; }
  delRoute(id) { this.routes = this.routes.filter(r => r.id !== id); }
  routeStep(s) {
    const r = this.routeOf(s); if (!r || !r.on) return; const st = this.stops(r); if (st.length < 2) { r.prob = 'Es fehlt ein Ziel'; return; }
    r.i %= st.length; const here = st[r.i];
    if (s.at !== here) { this.sailIsl(s, here); s.fresh = 1; return; }
    // am Ziel: ausladen, einladen
    const I = this.isl[here], cap = SHIPS[s.type].cap; let moved = 0, stuck = null;
    for (const o of r.ord) if (o.to === here && s.cargo[o.g] > 0) { const n = Math.min(s.cargo[o.g], Math.max(0, Math.floor(I.cap - I.stock[o.g]))); if (n > 0) { I.stock[o.g] += n; s.cargo[o.g] -= n; moved += n; r.moved[o.g] = (r.moved[o.g] || 0) + n; this.stats.traded += n; } if (s.cargo[o.g] > .5) stuck = o.g; else delete s.cargo[o.g]; }
    // Restladung ohne Auftrag (z. B. nach einer Routenänderung) löschen, sonst blockiert sie den Laderaum
    for (const g in s.cargo) if (!r.ord.some(o => o.g === g)) { const n = Math.min(s.cargo[g], Math.max(0, Math.floor(I.cap - I.stock[g]))); I.stock[g] += n; s.cargo[g] -= n; if (s.cargo[g] < .5) delete s.cargo[g]; }
    const sum = r.ord.reduce((a, o) => a + (o.from === here ? o.n : 0), 0), fair = Math.min(1, cap / Math.max(1, sum)); // Laderaum gerecht aufteilen
    for (const o of r.ord) if (o.from === here) { const have = s.cargo[o.g] || 0, n = Math.min(Math.floor(o.n * fair) - have, Math.floor(I.stock[o.g] - o.keep), cap - this.load(s)); if (n > 0) { I.stock[o.g] -= n; s.cargo[o.g] = have + n; moved += n; } }
    if (moved) this.emit('cargo', { s: s.id, x: s.x, z: s.z });
    r.prob = stuck ? `Lager auf ${I.name} ist voll mit ${GOODS[stuck].name}` : r.prob;
    const wants = r.ord.some(o => o.from === here && !(s.cargo[o.g] >= 1)), any = this.load(s) >= 1;
    if (wants && !any && (s.idle = (s.idle || 0) + 1) < 6) { s.wait = 5; return; } // kurz auf Ware warten
    s.idle = 0; if (r.once && !any && r.i > 0 && Object.keys(r.moved).length) { this.delRoute(r.id); this.msg(`${s.name} hat die Lieferung abgeschlossen.`, 'gut'); return; }
    s.wait = 2.5; r.i++;
  }
  routeInfo() {
    for (const r of this.routes) { r.prob = null; r.fix = ''; if (!r.on) continue; const s = this.ships.find(q => q.id === r.ship); if (!s) continue; if (this.stops(r).length < 2) { r.prob = 'Es fehlt ein Ziel'; continue; }
      for (const o of r.ord) { const F = this.isl[o.from], Z = this.isl[o.to]; if (F.o !== 0 || Z.o !== 0) continue; if ((s.cargo[o.g] || 0) < 1 && F.stock[o.g] - o.keep < 1 && !(F.rateM[o.g] > 0)) { r.prob = `Auf ${F.name} liegt kein ${GOODS[o.g].name}`; r.fix = this.supplyHint(o.g, o.from); break; } if (Z.stock[o.g] >= Z.cap - 1 && (s.cargo[o.g] || 0) > 1) { r.prob = `Lager auf ${Z.name} ist voll mit ${GOODS[o.g].name}`; r.fix = 'Baue dort ein Lagerhaus oder verringere die Menge.'; break; } } }
  }
  buyShip(type, i) { const d = SHIPS[type]; const y = this.b.find(b => b.t === 'werft' && b.i === i && b.c >= 1 && !b.ruin); if (!y) return { ok: false, why: 'Dafür brauchst du eine Werft auf dieser Insel' }; if (y.ship) return { ok: false, why: 'Die Werft baut bereits ein Schiff' }; if (this.maxT[d.un[0]] < d.un[1]) return { ok: false, why: `Ab ${d.un[1]} ${TIERS[d.un[0]].name}` }; const m = this.missing(d.cost, i); if (m) return { ok: false, why: m }; this.pay(d.cost, i); y.ship = { type, t: d.time }; return { ok: true }; }
  armShip(id) { const s = this.ships.find(q => q.id === id); if (!s || s.armed) return { ok: false, why: 'Schon bewaffnet' }; if (s.at === null || s.at === undefined) return { ok: false, why: 'Das Schiff muss im Hafen liegen' }; const m = this.missing(D.ARM_COST, s.at); if (m) return { ok: false, why: m }; if (!this.b.some(b => b.t === 'werft' && b.o === 0 && b.c >= 1)) return { ok: false, why: 'Dafür brauchst du eine Werft' }; this.pay(D.ARM_COST, s.at); s.armed = 1; return { ok: true }; }

  /* ---------- Siedeln ---------- */
  canSettle(shipId, isl, from) { const s = this.ships.find(q => q.id === shipId); if (!s) return 'Kein Schiff gewählt'; if (s.task) return 'Das Schiff ist schon unterwegs'; if (this.isl[isl].o >= 0) return 'Diese Insel ist schon besiedelt'; return this.missing(D.SETTLE_COST, from); }
  settle(shipId, isl, x, z, from) {
    const e = this.canSettle(shipId, isl, from); if (e) return { ok: false, why: e }; const c = this.canPlace('kontor', x, z, 0, true); if (!c.ok) return c; if (c.isl !== isl) return { ok: false, why: 'Das ist eine andere Insel' };
    const s = this.ships.find(q => q.id === shipId); this.pay(D.SETTLE_COST, from); const back = {}; for (const g in s.cargo) back[g] = s.cargo[g]; s.task = { isl, x, z, r: c.r, from, ph: 0 }; return { ok: true };
  }
  settleStep(s) {
    const t = s.task; if (t.ph === 0) { if (s.at !== t.from) { this.sailIsl(s, t.from); return; } t.ph = 1; s.wait = 3; return; }
    if (t.ph === 1) { const hb = W.harbor(this.w, t.x, t.z, 3, t.r); t.ph = 2; this.sail(s, hb.x, hb.z, t.isl); return; }
    const I = this.isl[t.isl]; s.task = null;
    if (I.o >= 0) { this.msg(`${D.NEIGHBORS[I.o - 1].name} war schneller und hat ${I.name} besiedelt. Dein Schiff bringt alles zurück.`, 'schlecht'); const F = this.isl[t.from]; for (const g in D.SETTLE_COST) if (g === 'g') this.gold += D.SETTLE_COST.g; else F.stock[g] += D.SETTLE_COST[g]; s.at = null; this.sailIsl(s, t.from); return; }
    this.found(t.isl, t.x, t.z, t.r);
  }
  found(i, x, z, r) { const I = this.isl[i]; I.o = 0; I.stock = this.newStock(); I.settlers = 10; this.addB('kontor', x, z, r, 0, 0); this.capOf(i); I.cap = 60; I.stock.holz = 25; I.stock.ziegel = 15; I.stock.fisch = 5; this.net(i); this.stats.settled++; this.emit('settled', { isl: i }); this.msg(`${I.name} ist besiedelt! Zehn Siedler gehen an Land.`, 'gut', { x, z }); for (const a of this.ai) if (a.goal === i) { a.rep = Math.max(0, a.rep - 6); a.goal = null; this.msg(`${D.NEIGHBORS[a.id - 1].name} wollte ${I.name} auch haben und ist verstimmt.`, 'warn'); } }
  buildBest(i) { return this.w.islands[i].best; }
}
IR.Sim = Sim; IR.SIMC = { OUT_CAP, IN_CAP, CARRY, WALK };
})();
