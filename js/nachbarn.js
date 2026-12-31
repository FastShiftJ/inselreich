/* Inselreich – Nachbarn, Handel, Ereignisse, Wetter, Speichern (Erweiterung der Simulation) */
(function () {
'use strict';
const IR = globalThis.IR, D = IR.D, W = IR.World, { B, GOODS, TIERS } = D, { N, clamp } = W, P = IR.Sim.prototype;
const TREATY = {
  handel: { name: 'Freihandel', rep: 55, cost: 300, info: '12 % bessere Preise bei jedem Handel', dur: 0 },
  insel: { name: 'Inselabkommen', rep: 45, cost: 400, info: 'Besiedelt 15 Minuten lang keine freie Insel', dur: 900 },
  schutz: { name: 'Schutzbund', rep: 70, cost: 600, info: 'Piraten kommen nur noch halb so oft', dur: 0 },
};
IR.TREATY = TREATY;

/* ---------- Straßenraster und Bauplätze (Nachbarn, Bauhilfe, Testspieler) ---------- */
P.anchor = function (i) { const k = this.get(this.isl[i].kontor); if (!k) return null; const r = (k.r + 2) % 4; const [dx, dz] = W.DIRV[r]; return { x: k.x + 1 + dx * 2, z: k.z + 1 + dz * 2 }; };
P.lattice = function (i, x, z) { const a = this.isl[i].anc || (this.isl[i].anc = this.anchor(i)); return ((z - a.z) % 7 + 7) % 7 === 0 || ((x - a.x) % 13 + 13) % 13 === 0; };
P.latticeRoads = function (i, max) { // erreichbare Rasterkacheln, nach Entfernung sortiert
  const a = this.anchor(i), out = [], seen = new Set(), q = [[a.z * N + a.x, 0]]; this.isl[i].anc = a; seen.add(q[0][0]);
  for (let n = 0; n < q.length; n++) { const [k, d] = q[n], x = k % N, z = (k / N) | 0; if (!this.road[k] && this.tileOk(x, z, i)) continue; out.push(k); if (d >= max) continue; for (const [dx, dz] of W.DIRV) { const p = (z + dz) * N + x + dx; if (!seen.has(p) && this.lattice(i, x + dx, z + dz)) { seen.add(p); q.push([p, d + 1]); } } }
  return out;
};
P.aiStreets = function (i, max) { for (const k of this.latticeRoads(i, max)) if (!this.road[k]) this.setRoad(k, 1); this.net(i); };
P.planSpot = function (i, t, score) { // bester Platz an einem verbundenen Weg, der keine künftige Straße verbaut
  const d = B[t], s = d.s, I = this.isl[i], seen = new Set(); let best = null, bs = -1e9;
  for (const k of I.roads) { if (this.rdist[k] < 0) continue; const x = k % N, z = (k / N) | 0;
    for (let o = 0; o < s; o++) for (const [ax, az] of [[x - o, z + 1], [x - o, z - s], [x + 1, z - o], [x - s, z - o]]) {
      const key = az * N + ax; if (seen.has(key)) continue; seen.add(key); let ok = true;
      for (let j = 0; j < s && ok; j++) for (let q = 0; q < s; q++) if (this.lattice(i, ax + q, az + j)) { ok = false; break; }
      if (!ok) continue; const c = this.canPlace(t, ax, az, I.o, true); if (!c.ok) continue;
      const v = score ? score(ax + s / 2, az + s / 2, this.rdist[k]) : -this.rdist[k]; if (v > bs) { bs = v; best = { x: ax, z: az, r: c.r }; } } }
  return best;
};

/* ---------- KI-Nachbarn ---------- */
P.aiBuild = function (a, i) {
  const mine = this.b.filter(b => b.i === i && b.o === a.id), n = mine.length, cnt = t => mine.reduce((s, b) => s + (b.t === t), 0); if (n > 46) return false;
  let t = 'haus'; if (n % 9 === 1 && !cnt('markt')) t = 'markt'; else if (n > 14 && !cnt('kapelle')) t = 'kapelle'; else if (n > 24 && !cnt('wirtshaus')) t = 'wirtshaus'; else if (n > 32 && !cnt('schule')) t = 'schule'; else if (n % 3 === 2) t = this.R.pick(['weizen', 'schaeferei', 'muehle', 'weberei', 'baeckerei', 'holz', 'milchhof', 'lager', 'park', 'fischer', 'ziegelei']); else if (n % 11 === 10) t = 'blumen';
  if (t === 'weizen' && !this.w.islands[i].fert.includes('weizen')) t = 'schaeferei';
  const sp = this.planSpot(i, t, (x, z, d) => -d + this.R() * 5); if (!sp) { if ((this.isl[i].ring = (this.isl[i].ring || 13) + 4) < 34) this.aiStreets(i, this.isl[i].ring); return false; }
  this.addB(t, sp.x, sp.z, sp.r, a.id, this.time < 25 ? 1 : 0, t === 'haus' ? Math.min(3, Math.floor(this.R() * (1 + this.time / 900 + (n > 20 ? 1 : 0)))) : 0); return true;
};
P.coverOk = function (i) { // Nie darf ein Nachbar die letzte erreichbare Quelle eines Rohstoffs besetzen
  for (const r of D.SPECIAL) if (!this.w.islands.some(q => q.id !== i && this.isl[q.id].o <= 0 && (q.fert.includes(r) || q.deps.includes(r)))) return false; return true;
};
P.aiTick = function () {
  for (const a of this.ai) {
    const D0 = D.NEIGHBORS[a.id - 1];
    if (this.time > a.grow) { a.grow = this.time + 26 + this.R() * 20; const l = this.isl.filter(I => I.o === a.id); this.aiBuild(a, this.R.pick(l).id); const hs = this.b.filter(b => b.o === a.id && b.t === 'haus' && b.tier < 3); if (hs.length && this.R() < .3 && this.time > 300) { const b = this.R.pick(hs); if (b.tier < 1 + this.time / 900) { b.tier++; this.bver++; } } }
    for (const g in a.pf) a.pf[g] += (1 - a.pf[g]) * .004;
    for (const k in a.treaty) if (a.treaty[k] > 1 && a.treaty[k] < this.time) { delete a.treaty[k]; this.msg(`Das ${TREATY[k].name} mit ${D0.name} ist ausgelaufen.`, 'info'); }
    if (this.time > a.next && !a.goal) {
      const n = this.isl.filter(I => I.o === a.id).length - 1, busy = this.camp && this.camp.m < 4; const f = this.isl.filter(I => I.o < 0 && !this.ai.some(q => q.goal === I.id) && this.coverOk(I.id));
      if (n >= this.df.aiMax || !f.length || a.treaty.insel || (busy && n >= 1) || (this.camp && this.camp.m < 3)) a.next = this.time + 60;
      else { a.goal = this.R.pick(f).id; a.go = this.time + 75; this.msg(`${D0.name} rüstet ein Siedlerschiff für ${this.isl[a.goal].name}. Wer zuerst ankommt, bekommt die Insel!`, 'warn', { isl: a.goal }); }
    }
    if (a.goal && a.go && this.time > a.go) { a.go = 0; if (this.isl[a.goal].o < 0) { const s = this.addShip('kogge', a.id, a.id, { job: { k: 'settle', isl: a.goal }, speed: 2.4 }), q = this.w.islands[a.goal].best; this.sail(s, q.hb.x, q.hb.z, a.goal); } else a.goal = null; }
    // Lebendige See: Handelsfahrten der Nachbarn
    if (this.time > (a.trip || 60)) { a.trip = this.time + 90 + this.R() * 80; if (this.ships.filter(s => s.o === a.id).length < 3) { const o = this.isl[a.id === 1 ? 2 : 1], s = this.addShip('handel', a.id, a.id, { job: { k: 'trip' }, speed: 2.3 }); const h = this.get(o.kontor).hb; this.sail(s, h.x, h.z, o.id); } }
    // Vertragsangebote
    if (this.time > a.offerT) { a.offerT = this.time + (260 + this.R() * 200); if (a.rep >= 25 && this.offers.length < 3 && this.popTotal() >= 30) { const o = this.makeOffer(a); if (o) { this.offers.push(o); this.emit('offer', { o }); this.msg(`${D0.name} schlägt einen Vertrag vor: ${this.offerText(o)}`, 'info', { win: 'nachbarn' }); } } }
  }
  this.offers = this.offers.filter(o => o.exp > this.time);
};
P.price = function (ai, dir, g) { const a = this.ai[ai - 1], n = D.NEIGHBORS[ai - 1]; const f = (dir === 'kauf' ? 1.45 * n.greed : .82 / n.greed) * (dir === 'kauf' ? 1 - (a.rep - 50) / 400 : 1 + (a.rep - 50) / 400) * (a.treaty.handel ? (dir === 'kauf' ? .88 : 1.12) : 1) * (a.pf[(dir === 'kauf' ? '+' : '-') + g] || 1); return Math.max(1, Math.round(GOODS[g].price * f * 10) / 10); };
P.canDeal = function (ai, dir, g, n, isl) { const nb = D.NEIGHBORS[ai - 1], a = this.ai[ai - 1]; if (a.rep < 10) return `${nb.name} will nicht mit dir handeln`; if (!(dir === 'kauf' ? nb.sells : nb.buys).includes(g)) return 'Diese Ware wird nicht gehandelt'; if (this.ships.filter(s => s.o === ai && s.job && s.job.k === 'deal').length >= 3) return 'Alle Schiffe des Nachbarn sind unterwegs'; if (dir === 'kauf' && this.gold < this.price(ai, dir, g) * n) return 'Dafür reichen deine Taler nicht'; if (dir !== 'kauf' && this.isl[isl].stock[g] < 1) return `Auf ${this.isl[isl].name} liegt kein ${GOODS[g].name}`; return null; };
P.deal = function (ai, dir, g, n, isl) {
  const e = this.canDeal(ai, dir, g, n, isl); if (e) return { ok: false, why: e }; const p = this.price(ai, dir, g), a = this.ai[ai - 1]; if (dir === 'kauf') { this.gold -= p * n; this.tradeLog.push([this.time, -p * n]); this.trade.out += p * n; }
  const key = (dir === 'kauf' ? '+' : '-') + g; a.pf[key] = clamp((a.pf[key] || 1) * (1 + (dir === 'kauf' ? .006 : -.007) * n), .45, 1.9);
  this.sendTrader(ai, isl, { k: 'deal', dir, g, n, p, isl }); return { ok: true, p };
};
P.sendTrader = function (ai, isl, job) { const s = this.addShip('handel', ai, ai, { job, speed: 3.4 }); if (job.dir === 'kauf') s.cargo[job.g] = job.n; const h = this.get(this.isl[isl].kontor).hb; this.sail(s, h.x + 2, h.z + 1, isl); return s; };
P.aiArrive = function (s) { s.wait = 5; s.next = s.job.k === 'home' ? 'weg' : 'tun'; };
P.aiShipNext = function (s, f) {
  const a = this.ai[s.o - 1], j = s.job, nb = D.NEIGHBORS[s.o - 1]; const home = () => { s.job = { k: 'home' }; const h = this.get(this.isl[a.id].kontor).hb; this.sail(s, h.x, h.z, a.id); };
  if (f === 'weg') { this.ships.splice(this.ships.indexOf(s), 1); return; }
  if (j.k === 'settle') { const I = this.isl[j.isl]; a.goal = null; a.next = this.time + this.df.ai * (.8 + this.R() * .5);
    if (I.o < 0) { I.o = a.id; const q = this.w.islands[j.isl].best; this.addB('kontor', q.x, q.z, q.r, a.id, 0); this.aiStreets(j.isl, 9); for (let k = 0; k < 4; k++) this.aiBuild(a, j.isl); this.emit('aisettle', { isl: j.isl, o: a.id }); this.msg(`${nb.name} hat ${I.name} besiedelt.`, 'warn', { isl: j.isl }); for (const q of this.ships) if (q.task && q.task.isl === j.isl && q.task.ph < 2) { this.msg(`${q.name} bricht die Siedlungsfahrt nach ${I.name} ab.`, 'warn'); const F = this.isl[q.task.from]; for (const g in D.SETTLE_COST) if (g === 'g') this.gold += D.SETTLE_COST.g; else F.stock[g] += D.SETTLE_COST[g]; q.task = null; } }
    home(); return; }
  if (j.k === 'deal' || j.k === 'vertrag') {
    const I = this.isl[j.isl], c = j.c ? this.contracts.find(q => q.id === j.c) : null;
    if (j.dir === 'kauf') { const n = Math.min(j.n, Math.max(0, I.cap + 40 - I.stock[j.g])); I.stock[j.g] += n; s.cargo = {}; if (j.k === 'vertrag') { const p = n * j.p; this.gold -= p; this.trade.out += p; this.tradeLog.push([this.time, -p]); } this.msg(`${nb.name} liefert ${Math.round(n)} ${GOODS[j.g].name} nach ${I.name}.`, 'handel'); if (c) this.contractDone(c, true); a.rep = Math.min(100, a.rep + 1); }
    else { const n = Math.min(j.n, Math.floor(I.stock[j.g])); if (n > 0) { I.stock[j.g] -= n; const p = n * j.p; this.gold += p; this.trade.in += p; this.tradeLog.push([this.time, p]); this.stats.sold += n; s.cargo[j.g] = n; this.msg(`${nb.name} kauft ${n} ${GOODS[j.g].name} für ${Math.round(p)} Taler.`, 'handel'); a.rep = Math.min(100, a.rep + 1.5); }
      if (c) this.contractDone(c, n >= j.n * .8); else if (!n) this.msg(`Das Handelsschiff von ${nb.name} fand kein ${GOODS[j.g].name} auf ${I.name}.`, 'warn'); }
    this.emit('coin', { x: s.x, z: s.z }); home(); return; }
  home();
};
P.makeOffer = function (a) {
  const nb = D.NEIGHBORS[a.id - 1], me = this.mine(); const I = this.R.pick(me); let dir, g;
  const sell = nb.buys.filter(q => me.some(i => i.stock[q] > 12)); const need = nb.sells.filter(q => { const u = me.reduce((s, i) => s + (i.use[q] || 0), 0); return u > 0 && me.every(i => i.stock[q] < 6); });
  let isl = I.id; if (need.length && this.R() < .6) { dir = 'kauf'; g = this.R.pick(need); isl = me.reduce((x, i) => (i.use[g] || 0) > (x.use[g] || 0) ? i : x, me[0]).id; } else if (sell.length) { dir = 'verkauf'; g = this.R.pick(sell); isl = me.reduce((x, i) => i.stock[g] > x.stock[g] ? i : x, me[0]).id; } else return null;
  const n = 8 + this.R.int(3) * 4; return { id: this.nid++, ai: a.id, dir, g, n, p: Math.round(this.price(a.id, dir, g) * (dir === 'kauf' ? .92 : 1.1) * 10) / 10, cyc: 5, every: 150, isl, exp: this.time + 150 };
};
P.offerText = function (o) { return o.dir === 'kauf' ? `${o.cyc}-mal ${o.n} ${GOODS[o.g].name} für je ${Math.round(o.n * o.p)} Taler nach ${this.isl[o.isl].name}` : `kauft ${o.cyc}-mal ${o.n} ${GOODS[o.g].name} für je ${Math.round(o.n * o.p)} Taler auf ${this.isl[o.isl].name}`; };
P.accept = function (id) { const o = this.offers.find(q => q.id === id); if (!o) return { ok: false, why: 'Das Angebot ist abgelaufen' }; this.offers = this.offers.filter(q => q !== o); this.contracts.push({ id: o.id, ai: o.ai, dir: o.dir, g: o.g, n: o.n, p: o.p, left: o.cyc, every: o.every, isl: o.isl, next: this.time + 15, miss: 0, total: o.cyc }); const a = this.ai[o.ai - 1]; a.rep = Math.min(100, a.rep + 3); this.stats.contracts++; return { ok: true }; };
P.propose = function (ai, dir, g, n, isl) { const a = this.ai[ai - 1], nb = D.NEIGHBORS[ai - 1]; if (a.rep < 35) return { ok: false, why: `${nb.name} kennt dich noch zu wenig (Ansehen ab 35)` }; if (this.contracts.filter(c => c.ai === ai).length >= 3) return { ok: false, why: 'Mehr als drei Verträge will der Nachbar nicht' }; if (!(dir === 'kauf' ? nb.sells : nb.buys).includes(g)) return { ok: false, why: 'Diese Ware wird nicht gehandelt' }; const o = { id: this.nid++, ai, dir, g, n, p: this.price(ai, dir, g), cyc: 6, every: 150, isl, exp: this.time + 60 }; this.offers.push(o); return this.accept(o.id); };
P.contractTick = function () { for (const c of this.contracts) if (c.left > 0 && this.time > c.next && this.isl[c.isl].o === 0) { c.next = this.time + c.every; c.left--; this.sendTrader(c.ai, c.isl, { k: 'vertrag', dir: c.dir, g: c.g, n: c.n, p: c.p, isl: c.isl, c: c.id }); } };
P.contractDone = function (c, ok) { const a = this.ai[c.ai - 1], nb = D.NEIGHBORS[c.ai - 1]; if (ok) { a.rep = Math.min(100, a.rep + 2); this.stats.delivered = (this.stats.delivered || 0) + 1; } else { c.miss++; a.rep = Math.max(0, a.rep - 6); this.msg(`Vertrag verletzt: Es fehlte ${GOODS[c.g].name} für ${nb.name}. Dein Ansehen sinkt.`, 'schlecht', { win: 'nachbarn' }); if (c.miss >= 2) c.left = 0; } if (c.left <= 0) { this.contracts = this.contracts.filter(q => q !== c); this.msg(c.miss >= 2 ? `${nb.name} kündigt den Vertrag über ${GOODS[c.g].name}.` : `Der Vertrag über ${GOODS[c.g].name} mit ${nb.name} ist erfüllt.`, c.miss >= 2 ? 'schlecht' : 'gut'); } };
P.gift = function (ai, n) { if (this.gold < n) return { ok: false, why: 'Dafür reichen deine Taler nicht' }; this.gold -= n; const a = this.ai[ai - 1]; const up = n / 25 * (a.rep > 70 ? .5 : 1); a.rep = Math.min(100, a.rep + up); return { ok: true, up }; };
P.sign = function (ai, k) { const a = this.ai[ai - 1], t = TREATY[k]; if (a.treaty[k]) return { ok: false, why: 'Besteht bereits' }; if (a.rep < t.rep) return { ok: false, why: `Ansehen ab ${t.rep} nötig` }; if (this.gold < t.cost) return { ok: false, why: `Kostet ${t.cost} Taler` }; this.gold -= t.cost; a.treaty[k] = t.dur ? this.time + t.dur : 1; if (k === 'insel') { const s = this.ships.find(q => q.o === ai && q.job && q.job.k === 'settle'); if (!s) a.goal = null; } this.stats.treaties = (this.stats.treaties || 0) + 1; return { ok: true }; };

/* ---------- Wetter ---------- */
P.weatherTick = function () {
  const w = this.weather; w.t--; if (w.t <= 0) { const r = this.R(); if (w.k === 'sturm') { w.k = 'regen'; w.t = 30; } else if (r < .48) { w.k = 'klar'; w.t = 90 + this.R() * 120; } else if (r < .72) { w.k = 'wolkig'; w.t = 60 + this.R() * 80; } else if (r < .92) { w.k = 'regen'; w.t = 45 + this.R() * 50; } else { w.k = 'nebel'; w.t = 40 + this.R() * 40; } }
  if (w.k === 'sturm') for (const s of this.ships) if (s.o === 0 && s.st === 'sail' && this.R() < .006) { const l = this.load(s); if (l > 2) { for (const g in s.cargo) s.cargo[g] = Math.floor(s.cargo[g] * .6); this.msg(`Im Sturm geht ein Teil der Ladung von „${s.name}“ über Bord.`, 'schlecht', { x: s.x, z: s.z }); } }
};
P.weatherText = function () { return { klar: 'Heiter', wolkig: 'Wolkig', regen: 'Regen', nebel: 'Nebel', sturm: 'Sturm' }[this.weather.k]; };

/* ---------- Ereignisse ---------- */
P.eventTick = function () {
  const t = this.time;
  for (const b of this.b) if (b.ship && b.o === 0 && !b.ruin) { b.ship.t -= this.isl[b.i].eff; if (b.ship.t <= 0) { const s = this.addShip(b.ship.type, 0, b.i); b.ship = null; this.msg(`Die Werft hat „${s.name}“ fertiggestellt. Gib dem Schiff eine Route!`, 'gut', { win: 'schiffe' }); this.emit('newship', { s: s.id }); } }
  if (this.choice && t > this.choice.exp) this.choose(1);
  if (t > this.nextEvent) { this.nextEvent = t + (110 + this.R() * 110) / this.df.event; const l = []; const me = this.mine();
    const farms = this.b.some(b => b.o === 0 && B[b.t].farm); if (farms) l.push('ernte', 'ernte'); if (t > 420) l.push('sturm', 'feuer', 'feuer'); if (me.some(I => I.homes > 3 && I.mood > .72)) l.push('fest', 'fest'); if (this.popTotal() > 50) l.push('gast'); if (l.length) this.event(this.R.pick(l)); }
  if (t > this.nextPirate) { let f = this.df.event * (this.ai.some(a => a.treaty.schutz) ? .5 : 1); this.nextPirate = t + (420 + this.R() * 300) / f; if (this.mine().length > 1 || this.maxT[1] >= 20) this.event('piraten'); }
};
P.event = function (k, o) {
  const me = this.mine(), I = (o && o.isl !== undefined) ? this.isl[o.isl] : this.R.pick(me);
  if (k === 'ernte') { this.effects.ernte = this.time + 180; this.msg('Gute Ernte! Drei Minuten lang bringen Höfe und Felder die Hälfte mehr ein.', 'gut'); this.emit('event', { k }); }
  else if (k === 'sturm') { this.weather.k = 'sturm'; this.weather.t = 55; this.msg('Ein Sturm zieht auf! Schiffe segeln langsamer und können Ladung verlieren.', 'warn'); this.emit('event', { k }); }
  else if (k === 'fest') { const J = this.R.pick(me.filter(q => q.homes > 3)) || I; this.effects['fest' + J.id] = this.time + 80; this.msg(`Auf ${J.name} wird gefeiert! Die Stimmung steigt.`, 'gut', { isl: J.id }); this.emit('event', { k, isl: J.id }); }
  else if (k === 'gast') { const g = 60 + Math.round(this.popTotal() * .8); this.gold += g; this.msg(`Ein reisender Kaufmann lobt deine Stadt und lässt ${g} Taler da.`, 'gut'); this.emit('event', { k }); }
  else if (k === 'feuer') { const c = this.b.filter(b => b.o === 0 && b.c >= 1 && !b.fire && !b.ruin && ['haus', 'baeckerei', 'weberei', 'schmelze', 'ziegelei', 'koehler', 'brauerei', 'werkzeug', 'wirtshaus', 'goldschmied'].includes(b.t)); if (c.length < 8) return false; const b = (o && o.b) || this.R.pick(c); b.fire = .01; this.stats.fires++; this.msg(`Feuer! ${B[b.t].name} auf ${this.isl[b.i].name} brennt.`, 'schlecht', { x: b.x, z: b.z, b: b.id }); this.emit('event', { k, b: b.id }); }
  else if (k === 'piraten') { if (this.pirate) return false; const h = this.get(I.kontor).hb; const e = [[4, 4], [N - 4, 4], [4, N - 4], [N - 4, N - 4], [N / 2, 3], [3, N / 2]].sort((a, b) => Math.hypot(b[0] - h.x, b[1] - h.z) - Math.hypot(a[0] - h.x, a[1] - h.z))[this.R.int(3)]; this.pirate = { x: e[0], z: e[1], a: 0, isl: I.id, st: 'kommt', path: W.seaPath(this.w, { x: e[0], z: e[1] }, h), pi: 1, t: 0 };
    const c = Math.round(120 + this.popTotal() * 1.2); this.msg(`Piraten nehmen Kurs auf ${I.name}!`, 'schlecht', { x: e[0], z: e[1] }); this.choice = { k: 'piraten', isl: I.id, cost: c, exp: this.time + 30, txt: `Piraten verlangen ${c} Taler, sonst plündern sie das Lager auf ${I.name}. Ein Wachturm oder ein bewaffnetes Schiff vertreibt sie.`, opt: [`${c} Taler zahlen`, 'Ablehnen'] }; this.emit('event', { k, isl: I.id }); }
  return true;
};
P.choose = function (i) { const c = this.choice; if (!c) return; this.choice = null; if (c.k === 'piraten' && i === 0 && this.pirate) { if (this.gold < c.cost) { this.msg('Dafür reichen deine Taler nicht. Die Piraten kommen näher!', 'schlecht'); return; } this.gold -= c.cost; this.msg('Die Piraten nehmen das Schutzgeld und drehen ab.', 'info'); this.pirateFlee(); } };
P.pirateFlee = function () { const p = this.pirate; if (!p) return; p.st = 'flieht'; this.choice = null; const e = p.x < N / 2 ? 3 : N - 3; p.path = W.seaPath(this.w, { x: p.x, z: p.z }, { x: e, z: p.z < N / 2 ? 3 : N - 3 }); p.pi = 1; };
P.movePirate = function (dt) {
  const p = this.pirate; let mv = 2.5 * (p.st === 'flieht' ? 1.4 : 1) * dt; p.t += dt;
  while (mv > 0 && p.path) { const q = p.path[p.pi], dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz); if (L > .01) { let da = Math.atan2(dx, dz) - p.a; while (da > Math.PI) da -= 6.28318; while (da < -Math.PI) da += 6.28318; p.a += clamp(da, -1.6 * dt, 1.6 * dt); } if (mv < L) { p.x += dx / L * mv; p.z += dz / L * mv; break; } p.x = q.x; p.z = q.z; mv -= L; if (++p.pi >= p.path.length) { p.path = null; } }
  if (p.st === 'flieht') { if (!p.path) this.pirate = null; return; }
  for (const b of this.b) if (b.o === 0 && b.t === 'wachturm' && b.c >= 1 && !b.ruin && b.con && !b.pause && Math.hypot(b.x + 1 - p.x, b.z + 1 - p.z) < B.wachturm.guard) { this.emit('cannon', { x: b.x + 1, z: b.z + 1, tx: p.x, tz: p.z }); this.stats.pirates++; this.gold += 150; this.msg('Der Wachturm hat die Piraten vertrieben! Die Krone zahlt 150 Taler Belohnung.', 'gut', { x: b.x, z: b.z }); this.pirateFlee(); return; }
  for (const s of this.ships) if (s.o === 0 && (s.st === 'sail' || s.armed) && Math.hypot(s.x - p.x, s.z - p.z) < 7) { if (s.armed) { this.emit('cannon', { x: s.x, z: s.z, tx: p.x, tz: p.z }); this.stats.pirates++; this.gold += 150; this.msg(`„${s.name}“ schlägt die Piraten in die Flucht! 150 Taler Belohnung.`, 'gut', { x: s.x, z: s.z }); } else { const l = this.load(s); if (l < 1) continue; for (const g in s.cargo) s.cargo[g] = Math.floor(s.cargo[g] / 2); this.msg(`Piraten überfallen „${s.name}“ und rauben die halbe Ladung.`, 'schlecht', { x: s.x, z: s.z }); this.emit('cannon', { x: p.x, z: p.z, tx: s.x, tz: s.z }); } this.pirateFlee(); return; }
  if (!p.path) { const I = this.isl[p.isl], l = Object.keys(GOODS).filter(g => I.stock[g] > 6).sort((a, b) => I.stock[b] * GOODS[b].price - I.stock[a] * GOODS[a].price).slice(0, 3); const txt = []; for (const g of l) { const n = Math.floor(I.stock[g] * .3); I.stock[g] -= n; txt.push(`${n} ${GOODS[g].name}`); } this.msg(`Piraten plündern ${I.name}${txt.length ? ' und nehmen ' + txt.join(', ') + ' mit' : ', finden aber nichts Wertvolles'}. Ein Wachturm schützt die Küste.`, 'schlecht', { isl: I.id }); this.emit('cannon', { x: p.x, z: p.z, tx: this.get(I.kontor).x, tz: this.get(I.kontor).z }); this.pirateFlee(); }
};
P.burn = function (b, dt) {
  const well = this.b.find(q => q.t === 'brunnen' && q.o === 0 && q.i === b.i && q.c >= 1 && Math.hypot(q.x + .5 - b.x - 1, q.z + .5 - b.z - 1) <= B.brunnen.rad + 1); b.fire += dt; b.well = well ? 1 : 0;
  if (well) { b.fight = (b.fight || 0) + dt; if (b.fight > 14) { b.fire = 0; b.fight = 0; this.msg(`Die Eimerkette vom Brunnen hat das Feuer gelöscht.`, 'gut', { x: b.x, z: b.z }); return; } }
  if (!well && b.fire > 25 && !b.spr) { b.spr = 1; const n = this.b.find(q => q.o === 0 && q.i === b.i && q !== b && !q.fire && !q.ruin && q.c >= 1 && Math.abs(q.x - b.x) < 4 && Math.abs(q.z - b.z) < 4 && ['haus', 'baeckerei', 'weberei'].includes(q.t)); if (n && this.R() < .35) { n.fire = .01; this.msg('Das Feuer greift auf ein Nachbarhaus über!', 'schlecht', { x: n.x, z: n.z, b: n.id }); } }
  if (b.fire > 50) { b.fire = 0; b.fight = 0; b.spr = 0; b.ruin = 1; b.pop = 0; if (b.inb) { b.out = 0; b.prog = 0; } this.bver++; if (B[b.t].store) { this.capOf(b.i); this.net(b.i); } this.msg(`${B[b.t].name} ist abgebrannt. Du kannst die Ruine reparieren.`, 'schlecht', { x: b.x, z: b.z, b: b.id }); }
};
P.extinguish = function (id) { const b = this.get(id); if (!b || !b.fire) return { ok: false, why: 'Hier brennt nichts' }; if (this.gold < 60) return { ok: false, why: 'Löschen kostet 60 Taler' }; this.gold -= 60; b.fire = 0; b.fight = 0; b.spr = 0; this.emit('splash', { x: b.x + 1, z: b.z + 1 }); return { ok: true }; };
P.repair = function (id) { const b = this.get(id); if (!b || !b.ruin) return { ok: false, why: 'Nicht beschädigt' }; const m = this.missing(B[b.t].cost, b.i, .5); if (m) return { ok: false, why: m }; this.pay(B[b.t].cost, b.i, .5); b.ruin = 0; b.c = .3; this.bver++; return { ok: true }; };
P.feastCost = { g: 150, fisch: 10, kleidung: 0 };
P.feast = function (i) { const I = this.isl[i]; if (!this.b.some(b => b.t === 'markt' && b.i === i && b.o === 0 && b.c >= 1)) return { ok: false, why: 'Dafür brauchst du einen Marktplatz' }; if (this.effects['fest' + i] > this.time) return { ok: false, why: 'Hier wird schon gefeiert' }; if ((this.effects['cd' + i] || 0) > this.time) return { ok: false, why: `Die Leute sind noch müde. Wieder möglich in ${Math.ceil((this.effects['cd' + i] - this.time) / 60)} min` }; const food = I.stock.brot >= 10 ? 'brot' : 'fisch', c = { g: 150, [food]: 10 }, m = this.missing(c, i); if (m) return { ok: false, why: m }; this.pay(c, i); this.effects['fest' + i] = this.time + 90; this.effects['cd' + i] = this.time + 300; this.stats.feasts++; this.msg(`Ein großes Fest auf ${I.name}! 90 Sekunden lang ist die Stimmung prächtig.`, 'gut', { isl: i }); this.emit('event', { k: 'fest', isl: i }); return { ok: true }; };
P.victory = function () { if (this.won) return; this.won = true; this.emit('victory', {}); };

/* ---------- Speichern ---------- */
P.save = function () {
  let tr = ''; for (const I of this.w.islands) for (const k of I.tiles) tr += String.fromCharCode(35 + (this.w.tree[k] >> 1));  // 35..85, frei von " und \
  const keep = ['seed', 'diff', 'mode', 'time', 'gold', 'nid', 'maxT', 'unlocked', 'weather', 'effects', 'nextEvent', 'nextPirate', 'crown', 'hist', 'stats', 'produced', 'trade', 'won', 'ai', 'contracts', 'offers', 'shipNo', 'routes'];
  const o = { v: 1 }; for (const k of keep) o[k] = this[k]; o.rs = this.R.state(); o.tr = tr;
  o.b = this.b.map(b => { const q = {}; for (const k in b) { if (k[0] === '_' || ['car', 'miss', 'con', 'te', 'well', 'hb', 'paid', 'wait', 'util', 'eff', 'upw'].includes(k)) continue; let v = b[k]; if (typeof v === 'number') v = Math.round(v * 1000) / 1000; if (v === 0 && ['pause', 'lock', 'ok', 'fire', 'fight', 'spr', 'ruin', 'prog'].includes(k)) continue; q[k] = v; } if (b.car && b.car.g) { q.inb = Object.assign({}, b.inb); if (b.car.g === B[b.t].out) q.out = b.out + b.car.n; else q.inb[b.car.g] += b.car.n; if (b.car.g2) q.inb[b.car.g2] += b.car.n2; } return q; });
  o.ships = this.ships.map(s => { const q = Object.assign({}, s); for (const k in q) if (k[0] === '_') delete q[k]; return q; }); o.pirate = this.pirate;
  o.isl = this.isl.map(I => ({ o: I.o, stock: I.stock, settlers: I.settlers, up: I.up, name: I.name, sup: I.sup, ring: I.ring, roads: [...I.roads] }));
  o.camp = this.camp ? this.camp.save() : null; o.pop = Math.round(this.popTotal()); return o;
};
IR.loadSim = function (o) {
  const s = new IR.Sim({ seed: o.seed, diff: o.diff, mode: o.mode, blank: 1 });
  for (const k of ['time', 'gold', 'nid', 'maxT', 'unlocked', 'weather', 'effects', 'nextEvent', 'nextPirate', 'crown', 'hist', 'stats', 'produced', 'trade', 'won', 'ai', 'contracts', 'offers', 'shipNo', 'routes']) if (o[k] !== undefined && o[k] !== null) s[k] = o[k];
  s.R.set(o.rs); let n = 0; for (const I of s.w.islands) for (const k of I.tiles) { const v = (o.tr.charCodeAt(n++) - 35) << 1; s.w.tree[k] = v; }
  o.isl.forEach((q, i) => { const I = s.isl[i]; I.o = q.o; I.stock = q.stock ? Object.assign(s.newStock(), q.stock) : null; I.settlers = q.settlers; I.up = q.up; I.name = q.name; I.sup = q.sup || {}; I.ring = q.ring; for (const k of q.roads) { s.road[k] = 1; I.roads.add(k); } I.rv++; });
  for (const q of o.b) { const d = B[q.t]; if (!d) continue; const b = Object.assign({}, q); if (d.out) Object.assign(b, { inb: q.inb || {}, prog: q.prog || 0, out: q.out || 0, util: .6, car: null, pause: q.pause || 0, eff: 1 }); if (b.t === 'haus') { b.miss = []; b.ok = 0; b.lock = q.lock || 0; } s.b.push(b); s.bm.set(b.id, b); for (let j = 0; j < d.s; j++) for (let k = 0; k < d.s; k++) s.grid[(b.z + j) * N + b.x + k] = b.id; if (b.t === 'kontor') { s.isl[b.i].kontor = b.id; b.hb = W.harbor(s.w, b.x, b.z, 3, b.r); } }
  s.ships = o.ships; s.pirate = o.pirate || null; for (const I of s.isl) { if (I.o === 0) s.capOf(I.id); s.net(I.id); }
  if (o.camp) { s.camp = new IR.Campaign(s); s.camp.load(o.camp); } s.second(); s.ev.length = 0; return s;
};
})();
