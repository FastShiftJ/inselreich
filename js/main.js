/* Inselreich – Spielablauf: Eingaben, Bauen, Zeit, Speichern */
(function () {
'use strict';
const IR = globalThis.IR, D = IR.D, W = IR.World, { B, NEIGHBORS } = D, { N, clamp } = W, $ = id => document.getElementById(id);
const KEY = 'inselreich.', GRUEN = [.2, 1, .28], GELB = [1, .7, .08], ROT = [1, .16, .1];
const store = { get(k) { try { return localStorage.getItem(KEY + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(KEY + k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(KEY + k); } catch (e) { /* kein Speicher */ } } };

class Game {
  constructor() {
    this.touch = matchMedia('(pointer: coarse)').matches; this.opt = Object.assign({ musik: .55, effekte: .7, natur: .6, stumm: false, qual: 'auto' }, JSON.parse(store.get('opt') || '{}')); this.neu = { diff: 'normal', seed: 0 };
    this.view = new IR.View($('welt')); this.ton = new IR.Ton(); this.sim = null; this.speed = 1; this.lastSpeed = 1; this.hold = false; this.slot = 1; this.isl = 0; this.mode = null; this.sel = null; this.selShip = null; this.title = true; this.keys = {}; this.pt = new Map(); this.saveT = 0; this.hudT = 0; this.acc = 0; this.log = [];
    if (this.touch) this.view.quality = 1; this.ui = new IR.UI(this); this.view.onThunder = () => this.ton.sfx('donner', { v: .7 }); this.view.onBoom = () => {}; this.applyOpt(true); this.input();
    addEventListener('visibilitychange', () => { if (document.hidden) { if (!this.title) this.save(); this.ton.sleep(true); } else { this.last = 0; this.ton.sleep(false); } }); addEventListener('pagehide', () => { if (!this.title) this.save(); });
    // Grafikspeicher verloren (z. B. Handy im Hintergrund): Darstellung neu aufbauen, Spiel läuft weiter
    $('welt').addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; if (!this.title) this.save(); });
    $('welt').addEventListener('webglcontextrestored', () => { const v = this.view, { cam, goal, quality, auto, scale, sel, circ, circ2, grid, hi, ghost, onThunder, hideBadges } = v; for (const k of ['hTex', 'rTex', 'terr']) v[k] = null; Object.assign(v, new IR.View($('welt')), { cam, goal, quality, auto, scale, sel, circ, circ2, grid, hi, ghost, onThunder, hideBadges, terr: null, hTex: null, rTex: null }); v.setWorld(this.sim); this.lost = false; });
    addEventListener('resize', () => { if (this.sim) this.ui.all(); });
  }
  applyOpt(first) { const o = this.opt, t = this.ton; t.vol = { musik: o.musik, effekte: o.effekte, natur: o.natur }; t.stumm = !!o.stumm; t.apply(); const v = this.view; if (o.qual === 'auto') { if (!v.auto || first) { v.auto = true; v.quality = this.touch ? 1 : 2; } } else { v.auto = false; v.quality = +o.qual; v.scale = 1; } if (!first) store.set('opt', JSON.stringify(o)); }

  /* ---------- Spiel beginnen, laden, speichern ---------- */
  toTitle() { // Titelbild: eine belebte Nachbarinsel als Hintergrund
    this.title = true; this.mode = null; this.ui.win = null; this.ui.tray = false; this.ui.titel = 'start'; this.ui.msgs = []; this.sel = this.selShip = null; const s = new IR.Sim({ seed: 1207, diff: 'leicht' }), a = s.ai[0]; for (let i = 0; i < 90; i++) s.aiBuild(a, 1); s.day0 = .62; s.weather.t = 1e9; this.use(s); const k = s.get(s.isl[1].kontor); this.tc = { x: k.x + 1.5, z: k.z + 1.5 };
    Object.assign(this.view.cam, { x: this.tc.x, z: this.tc.z, yaw: k.r * Math.PI / 2 + .9, pitch: .42, dist: 34 }); Object.assign(this.view.goal, this.view.cam); this.speed = 1; this.ui.drawTitle(); this.ui.all(); this.ui.drawMsgs();
  }
  use(s) { this.sim = s; this.isl = 0; this.ui.set = null; this.ui.wisl = -1; this.ui.log = []; this.ui.msgs = []; this.ui.newIn = {}; this.ui.code = ''; this.view.setWorld(s); this.view.ghost = []; this.view.circ = this.view.grid = this.view.hi = null; this.view.hideBadges = this.title; }
  play(s, slot) { this.title = false; this.use(s); this.slot = slot; this.speed = this.lastSpeed = 1; this.saveT = 0; this.saveInfo = ''; this.select(null); this.camHome(); this.ui.drawTitle(); this.ui.tray = !this.touch && innerWidth > 1000 && innerHeight > 640; this.ui.cat = 'rohstoff'; this.ui.all(); this.ui.drawMsgs(); if (s.camp && s.camp.pending) this.ui.mission(); }
  camHome() { const s = this.sim, k = s.get(s.isl[this.isl].kontor); Object.assign(this.view.cam, { x: k.x + 1.5, z: k.z + 1.5, yaw: k.r * Math.PI / 2 + .55, pitch: .8, dist: 70 }); Object.assign(this.view.goal, this.view.cam, { dist: innerWidth < innerHeight ? 34 : 30 }); }
  start(o, slot) { const s = new IR.Sim({ mode: o.mode, diff: o.mode === 'kampagne' ? 'leicht' : o.diff, seed: o.seed || 1 + (Math.random() * 99999 | 0) }); if (o.mode === 'kampagne') s.camp = new IR.Campaign(s); s.ev.length = 0; this.play(s, slot); if (o.mode === 'frei') this.ui.msg({ txt: 'Willkommen! Baue zuerst einen Holzfäller am Wald, eine Fischerhütte an der Küste und Häuser am Weg.', kind: 'info', icon: 'stern' }); this.save(); }
  meta(i) { try { return JSON.parse(store.get('m' + i)); } catch (e) { return null; } }
  newest() { let b = 0, t = 0; for (const i of [1, 2, 3]) { const m = this.meta(i); if (m && m.at > t) { t = m.at; b = i; } } return b; }
  save() { const s = this.sim; if (!s || this.title) return false; const ok = store.set('s' + this.slot, JSON.stringify(s.save())) && store.set('m' + this.slot, JSON.stringify({ mode: s.mode, diff: s.diff, m: s.camp ? s.camp.m + 1 : 0, pop: Math.floor(s.popTotal()), time: s.time, at: Date.now() })); if (ok) this.saveInfo = 'zuletzt ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); else if (!this.saveWarn) { this.saveWarn = 1; this.ui.toast('Der Browser lässt kein Speichern zu. Nutze im Menü den Spielstand-Code.'); } this.saveT = 0; return ok; }
  del(i) { store.del('s' + i); store.del('m' + i); }
  loadSlot(i) { try { const s = IR.loadSim(JSON.parse(store.get('s' + i))); this.play(s, i); } catch (e) { this.ui.toast('Dieser Spielstand lässt sich nicht öffnen.'); this.ui.drawMsgs(); } }
  async exportCode() { const j = JSON.stringify(this.sim.save()); let c; try { const st = new Blob([j]).stream().pipeThrough(new CompressionStream('deflate-raw')), a = new Uint8Array(await new Response(st).arrayBuffer()); let b = ''; for (let i = 0; i < a.length; i += 8192) b += String.fromCharCode(...a.subarray(i, i + 8192)); c = 'IR1' + btoa(b); } catch (e) { c = 'IR0' + btoa(unescape(encodeURIComponent(j))); } this.ui.code = c; this.ui.drawWin(); const t = $('codeaus'); if (t) t.value = c; try { await navigator.clipboard.writeText(c); this.ui.toast('Code kopiert.', 'gut'); } catch (e) { if (t) { t.focus(); t.select(); } this.ui.toast('Markiere den Code und kopiere ihn selbst.', 'info'); } }
  async importCode(c) { try { c = c.replace(/\s+/g, ''); let j; const raw = atob(c.slice(3)); if (c.startsWith('IR1')) { const a = Uint8Array.from(raw, q => q.charCodeAt(0)); j = await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); } else if (c.startsWith('IR0')) j = decodeURIComponent(escape(raw)); else throw 0; const clean = (o, k) => typeof o === 'string' ? (k === 'tr' ? o : o.replace(/[<>&"]/g, '')) : Array.isArray(o) ? o.map(q => clean(q)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([q, v]) => [q.replace(/[<>&"]/g, ''), clean(v, q)])) : o; const s = IR.loadSim(clean(JSON.parse(j))); let slot = [1, 2, 3].find(i => !this.meta(i)); const go = i => { this.play(s, i); this.save(); this.ui.toast(`Geladen und auf Platz ${i} gesichert.`, 'gut'); }; if (slot) go(slot); else this.ui.ask({ t: 'Alle Plätze sind belegt', h: '<p>Soll der Code den ältesten Spielstand ersetzen?</p>', b: [['Abbrechen', 'zu'], ['Ersetzen', 'tun', 'rot']], f: () => go([1, 2, 3].sort((a, b) => this.meta(a).at - this.meta(b).at)[0]) }); } catch (e) { this.ui.toast('Das ist kein gültiger Spielstand-Code.'); } }

  /* ---------- Auswahl und Kamera ---------- */
  select(id, fly) { this.sel = id; this.selShip = null; this.view.sel = id; this.view.selShip = null; const b = id && this.sim.get(id), d = b && B[b.t]; this.view.circ = null; if (b) { const c = this.sim.center(b); if (d.rad && b.o === 0) this.view.circ = [c.x, c.z, d.rad, 1]; this.view.circ2 = [c.x, c.z, d.s / 2 + .15, 0]; if (b.o === 0) this.isl = b.i; if (fly) this.view.fly(c.x, c.z, Math.min(this.view.goal.dist, 26)); if (innerWidth <= 760) this.ui.tray = false; } else this.view.circ2 = null; this.ui.regal(); }
  selectShip(id) { this.select(null); this.selShip = id; this.view.selShip = id; }
  goIsl(i) { const s = this.sim, k = s.isl[i].kontor && s.get(s.isl[i].kontor), w = s.w.islands[i]; if (s.isl[i].o === 0) this.isl = i; this.view.fly(k ? k.x + 1.5 : w.x, k ? k.z + 1.5 : w.z, k ? 34 : 60); this.ui.all(); }
  setSpeed(v) { this.speed = v; if (v) this.lastSpeed = v; this.ui.hud(); }

  /* ---------- Bauen ---------- */
  setMode(m) {
    this.mode = m; const v = this.view; v.ghost = []; v.circ = v.circ2 = v.grid = v.hi = null; this.drag = null; if (m) { this.select(null); this.ui.tray = false; this.ui.win = null; if (m.k === 'bau') { const d = B[m.t]; v.hi = d.dep ? [D.DEPOSITS.indexOf(d.dep), 0, 0, 1] : null; if (this.touch || !this.mouse) this.firstSpot(m); else this.hover(this.mouse.x, this.mouse.y); } if (m.k === 'siedeln') { const b = this.sim.w.islands[m.isl].best; v.fly(b.x + 1.5, b.z + 1.5, 36); this.setGhost(b.x, b.z); } if (m.k === 'abriss' && m.id) this.markDel(m.id); if (m.k === 'weg') v.grid = [v.cam.x, v.cam.z, 26, 1]; }
    this.ui.all(); this.ui.schild();
  }
  firstSpot(m) { // sinnvoller erster Platz nahe der Bildmitte
    const s = this.sim, d = B[m.t], cx = Math.round(this.view.goal.x - d.s / 2), cz = Math.round(this.view.goal.z - d.s / 2); let best = null, bs = 1e9; const R = d.dep || d.coast || d.trees ? 32 : 16; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const r = Math.hypot(i, j); if (r > R || r > bs) continue; const c = s.canPlace(m.t, cx + i, cz + j, 0); if (!c.ok && !c.poor) continue; const vx = Math.floor(cx + i + d.s / 2 + Math.sin(this.view.goal.yaw) * (d.s / 2 + 1.6)), vz = Math.floor(cz + j + d.s / 2 + Math.cos(this.view.goal.yaw) * (d.s / 2 + 1.6)); const q = r + (c.info || []).filter(x => !x.good).length * 9 + (s.grid[vz * N + vx] ? 5 : 0); if (q < bs) { bs = q; best = [cx + i, cz + j]; } }
    if (best) { this.setGhost(best[0], best[1]); if (bs > 9) this.view.fly(best[0] + d.s / 2, best[1] + d.s / 2); } else this.setGhost(cx, cz);
  }
  setGhost(x, z) {
    const m = this.mode, s = this.sim, d = B[m.t], v = this.view; m.x = x; m.z = z; const c = m.c = m.k === 'siedeln' ? s.canPlace('kontor', x, z, 0, true) : s.canPlace(m.t, x, z, 0); if (m.k === 'siedeln' && c.ok && c.isl !== m.isl) { c.ok = false; c.why = 'Das ist eine andere Insel'; } if (m.k === 'siedeln') c.info = [];
    const cx = x + d.s / 2, cz = z + d.s / 2, y = Math.max(.3, W.heightAt(s.w, clamp(cx, 0, N), clamp(cz, 0, N))); const col = c.ok ? GRUEN : c.poor ? GELB : ROT; let r = c.r; if (r === undefined) { r = s.faceRoad(x, z, d.s); }
    v.ghost = [{ m: m.t === 'haus' ? 'haus0' : m.t, x: cx, y: y + .02, z: cz, r: r * Math.PI / 2, c: col, a: .88, s: 1 }]; v.grid = [cx, cz, 13, 1]; v.circ2 = [cx, cz, d.s / 2, 0]; v.circ = d.rad ? [cx, cz, d.rad, 1] : null;
    if (m.t === 'haus') { let mk = null, bd = 1e9; for (const b of s.b) if (b.t === 'markt' && b.o === 0) { const q = Math.hypot(b.x + 1.5 - cx, b.z + 1.5 - cz); if (q < bd) { bd = q; mk = b; } } if (mk && bd < 45) v.circ = [mk.x + 1.5, mk.z + 1.5, B.markt.rad, .6]; }
    this.ui.leiste(); this.ui.schild();
  }
  hover(px, py) { // Maus: Vorschau folgt dem Zeiger
    const m = this.mode; if (!m) return; const g = this.view.ground(px, py); if (!g) return; if (m.k === 'bau' || m.k === 'siedeln') { const s = B[m.t].s, x = Math.round(g.x - s / 2), z = Math.round(g.z - s / 2); if (x !== m.x || z !== m.z) this.setGhost(x, z); }
    if (m.k === 'weg' && !this.drag) { const k = this.tile(g); this.view.grid = [g.x, g.z, 13, 1]; const bad = this.roadBad(k); this.view.ghost = [this.plate(k, bad ? ROT : GRUEN)]; if (!m.path || m.path.length) { m.path = null; } }
    if (m.k === 'abriss' && !m.id) { const p = this.view.pick(px, py); this.view.ghost = []; if (p && p.b && p.b.o === 0) this.markDel(p.b.id, 1); else { const k = this.tile(g); if (this.sim.road[k] && this.sim.isl[this.sim.w.isl[k]].o === 0) this.view.ghost = [this.plate(k, ROT)]; } }
  }
  tile(g) { return clamp(Math.floor(g.z), 0, N - 1) * N + clamp(Math.floor(g.x), 0, N - 1); }
  roadBad(k) { const s = this.sim; if (s.road[k]) return null; const i = s.w.isl[k]; if (i >= 0 && s.isl[i].o !== 0) return 'Diese Insel gehört dir nicht'; return s.tileOk(k % N, (k / N) | 0); }
  plate(k, c) { const x = k % N + .5, z = ((k / N) | 0) + .5; return { m: 'kachel', x, y: Math.max(.05, W.heightAt(this.sim.w, x, z)) + .03, z, r: 0, c, a: .75, s: 1 }; }
  markDel(id, only) { const b = this.sim.get(id); if (!b) return; const c = this.sim.center(b), v = this.view; v.ghost = [{ m: v.meshOf(b), x: c.x, y: v.by(b), z: c.z, r: b.r * Math.PI / 2, c: ROT, a: .6, s: 1.03 }]; if (!only) { this.mode.id = id; v.circ2 = [c.x, c.z, B[b.t].s / 2, 0]; this.ui.leiste(); } }
  commit() {
    const m = this.mode, s = this.sim, ui = this.ui; if (!m || m.x === undefined) return;
    if (m.k === 'siedeln') { const r = s.settle(m.ship, m.isl, m.x, m.z, m.from); if (!r.ok) { ui.toast(r.why); return; } this.ton.sfx('hafen'); ui.msg({ txt: `Das Siedlerschiff macht sich bereit für ${s.isl[m.isl].name}.`, kind: 'gut', icon: 'schiff' }); this.setMode(null); return; }
    const r = s.place(m.t, m.x, m.z); if (!r.ok) { ui.toast(r.why); return; } this.isl = r.isl; this.drain(); const d = B[m.t]; if (m.t === 'schloss') { this.setMode(null); return; }
    if (this.lastPtr === 'touch') { let q = null; for (const [i, j] of [[d.s, 0], [-d.s, 0], [0, d.s], [0, -d.s]]) { const c = s.canPlace(m.t, m.x + i, m.z + j, 0); if ((c.ok || c.poor) && !(c.info || []).some(x => !x.good)) { q = [m.x + i, m.z + j]; break; } } this.setGhost(q ? q[0] : m.x, q ? q[1] : m.z); } else this.setGhost(m.x, m.z); ui.hud();
  }
  roadDrag(k) { const m = this.mode, s = this.sim; if (m.end === k && m.path) return; m.end = k; m.path = s.roadPath(m.from, k); let bad = m.path[m.path.length - 1] !== k; const add = m.path.filter(q => !s.road[q] && !this.roadBad(q)); m.kost = add.length * 2; const poor = m.kost > s.gold; this.view.ghost = m.path.map(q => this.plate(q, this.roadBad(q) ? ROT : poor ? GELB : GRUEN)); if (bad) this.view.ghost.push(this.plate(k, ROT)); this.ui.leiste(); }
  roadEnd() { const m = this.mode, s = this.sim; if (!m.path) return; const add = m.path.filter(q => !s.road[q]), r = s.placeRoad(m.path); if (r.n) { (m.undo = m.undo || []).push(add.filter(q => s.road[q])); if (m.undo.length > 20) m.undo.shift(); this.isl = s.w.isl[m.path[0]]; } if (r.why && (!r.n || r.why.includes('Taler'))) this.ui.toast(r.why); m.path = null; m.end = null; this.view.ghost = []; this.ui.leiste(); this.ui.hud(); }
  undoRoad() { const m = this.mode, l = m && m.undo && m.undo.pop(); if (!l) return; for (const k of l) if (this.sim.removeRoad(k)) this.sim.gold += 2; this.ton.sfx('weg'); this.ui.leiste(); }

  /* ---------- Eingaben ---------- */
  input() {
    const c = $('welt'), v = this.view; const pos = e => ({ x: e.clientX, y: e.clientY });
    c.addEventListener('contextmenu', e => e.preventDefault()); for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault()); document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
    c.addEventListener('pointerdown', e => {
      this.ton.start(); if (this.title) return; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); try { c.setPointerCapture(e.pointerId); } catch (x) { /* Zeiger schon weg */ } this.lastPtr = e.pointerType === 'mouse' ? 'mouse' : 'touch'; this.touch = this.lastPtr === 'touch'; const p = Object.assign(pos(e), { sx: e.clientX, sy: e.clientY, b: e.button, mv: 0, t: performance.now(), kind: e.pointerType }); this.pt.set(e.pointerId, p); if (this.touch) this.mouse = null;
      if (this.pt.size === 2) { if (this.drag) { this.drag = null; if (this.mode && this.mode.k === 'weg') { this.mode.path = null; v.ghost = []; } } for (const q of this.pt.values()) q.mv = 99; this.two = null; return; }
      if (this.pt.size > 1 || e.button !== 0) return; const m = this.mode, g = v.ground(p.x, p.y); this.drag = { k: 'pan' };
      if (m && g) { if (m.k === 'weg') { this.drag = { k: 'weg' }; m.from = this.tile(g); m.path = null; m.end = null; this.roadDrag(m.from); } else if (m.k === 'abriss') { const k = this.tile(g), pk = v.pick(p.x, p.y); if (this.sim.road[k] && !(pk && pk.b && pk.b.o === 0)) this.drag = { k: 'rad', n: 0 }; } else if (this.touch && m.x !== undefined) { const s = B[m.t].s, q = v.project(m.x + s / 2, .5, m.z + s / 2); if (q && Math.hypot(q.x - p.x, q.y - p.y) < 34 + s * 260 / v.cam.dist) this.drag = { k: 'geist', dx: m.x + s / 2 - g.x, dz: m.z + s / 2 - g.z }; } }
    });
    c.addEventListener('pointermove', e => {
      if (this.title) return; const p = this.pt.get(e.pointerId); if (e.pointerType === 'mouse') this.mouse = pos(e); if (!p) { if (e.pointerType === 'mouse') this.hover(e.clientX, e.clientY); return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.mv = Math.max(p.mv, Math.hypot(p.x - p.sx, p.y - p.sy));
      if (this.pt.size >= 2) { const [a, b] = [...this.pt.values()], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, w = Math.atan2(b.y - a.y, b.x - a.x); if (this.two) { let da = w - this.two.w; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; v.goal.yaw += da; this.zoom(this.two.d / d, cx, cy); v.pan(cx - this.two.cx, cy - this.two.cy); } this.two = { cx, cy, d, w }; return; }
      if (p.kind === 'mouse' && p.b !== 0) { if (p.mv > 4) { v.goal.yaw -= dx * .006; v.goal.pitch += dy * .005; } return; } const lim = p.kind === 'mouse' ? 5 : 9; if (p.mv < lim || !this.drag) return; const D0 = this.drag, g = v.ground(p.x, p.y);
      if (D0.k === 'pan') v.pan(dx, dy); else if (!g) return; else if (D0.k === 'weg') { this.roadDrag(this.tile(g)); this.edge = p; } else if (D0.k === 'rad') this.delRoad(this.tile(g)); else if (D0.k === 'geist') { const s = B[this.mode.t].s, x = Math.round(g.x + D0.dx - s / 2), z = Math.round(g.z + D0.dz - s / 2); if (x !== this.mode.x || z !== this.mode.z) this.setGhost(x, z); this.edge = p; }
    });
    const up = (e, cancel) => {
      const p = this.pt.get(e.pointerId); if (!p) return; this.pt.delete(e.pointerId); this.edge = null; if (this.pt.size) { this.two = null; for (const q of this.pt.values()) q.mv = 99; this.drag = this.pt.size === 1 ? { k: 'pan' } : null; return; } const dr = this.drag, m = this.mode; this.drag = null; this.two = null; if (cancel) { if (m && m.k === 'weg') { m.path = null; v.ghost = []; } return; }
      if (dr && dr.k === 'weg' && m) { this.roadEnd(); return; } const tap = p.mv < (p.kind === 'mouse' ? 5 : 9); if (!tap) return; if (p.b === 2) { if (m) this.ui.act.ende(); else { this.select(null); this.ui.hud(); } return; } if (p.b !== 0) return; this.tap(p);
    };
    c.addEventListener('pointerup', e => up(e)); c.addEventListener('pointercancel', e => up(e, true)); c.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !this.pt.size) this.mouse = null; });
    c.addEventListener('wheel', e => { if (this.title) return; e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * (e.ctrlKey ? .009 : .0016)), e.clientX, e.clientY); }, { passive: false });
    addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select')) return; const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === 'escape') { if (this.ui.dlg) return; if (this.mode) this.ui.act.ende(); else if (this.ui.win) this.ui.close(); else if (this.ui.tray) this.ui.act.regal(); else { this.select(null); this.ui.hud(); } return; } if (this.title || this.ui.dlg) return; if (k === ' ') { if (e.target.closest && e.target.closest('button')) e.target.blur(); e.preventDefault(); this.setSpeed(this.speed ? 0 : this.lastSpeed); } else if ('123'.includes(k)) this.setSpeed(+k); else if (k === 'b') this.ui.act.regal(); else if (k === 'r') this.ui.act.weg(); else if (k === 'x') this.ui.act.abriss(); else if (k === 'enter' && this.mode && e.target === document.body) this.commit(); this.keys[k] = 1; });
    addEventListener('keyup', e => { delete this.keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { this.keys = {}; });
  }
  zoom(f, px, py) { const v = this.view, g = v.goal, d0 = g.dist, d1 = clamp(d0 * f, 7, 150); if (Math.abs(d1 - d0) < .001) return; const p = v.ground(px, py); g.dist = d1; if (p && d1 < d0) { const k = 1 - d1 / d0; g.x += (p.x - g.x) * k; g.z += (p.z - g.z) * k; } if (this.lastPtr === 'touch') g.pitch = clamp(.52 + Math.log(d1 / 7) * .17, .5, 1.1); }
  delRoad(k) { const s = this.sim; if (s.removeRoad(k)) { s.gold += 1; this.ton.sfx('weg'); this.ui.kopf(); } }
  tap(p) {
    const m = this.mode, v = this.view, ui = this.ui, g = v.ground(p.x, p.y);
    if (m && (m.k === 'bau' || m.k === 'siedeln')) { if (!g) return; const s = B[m.t].s, x = Math.round(g.x - s / 2), z = Math.round(g.z - s / 2); if (p.kind === 'mouse') { this.setGhost(x, z); if (m.k === 'siedeln' && !m.c.ok) { ui.toast(m.c.why); return; } this.commit(); } else this.setGhost(x, z); return; }
    const h = v.pick(p.x, p.y);
    if (m && m.k === 'abriss') { if (h && h.b && h.b.o === 0) { if (h.b.t === 'kontor') { ui.toast('Das Kontor bleibt stehen.'); return; } this.markDel(h.b.id); if (this.sim.time - h.b.born < 15) ui.act.abreissen(h.b.id); v.ghost = this.mode && this.mode.id ? v.ghost : []; } else if (g) { this.delRoad(this.tile(g)); m.id = null; v.ghost = []; v.circ2 = null; ui.leiste(); } return; }
    if (h && h.ship) { this.selectShip(h.ship.id); this.ton.sfx('klick'); } else if (h && h.b) { this.select(h.b.id); const id = h.b.t; this.ton.sfx(id === 'kapelle' ? 'glocke' : id === 'kontor' || id === 'werft' ? 'hafen' : 'klick', { v: .5 }); } else this.select(null); ui.hud();
  }

  /* ---------- Ereignisse der Simulation hör- und sichtbar machen ---------- */
  near(x, z) { const c = this.view.cam; return clamp(1.25 - Math.hypot(x - c.x, z - c.z) / (c.dist * 1.1 + 12), 0, 1) * clamp(1.3 - c.dist / 130, .25, 1); }
  drain() {
    const s = this.sim, ev = s.ev, T = this.ton, v = this.view, ui = this.ui; if (!ev.length) return; const l = ev.splice(0); if (this.title) return; let dirty = false;
    for (const e of l) { const b = e.b && s.get(e.b), c = b ? s.center(b) : e, q = c.x !== undefined ? this.near(c.x, c.z) : 1;
      switch (e.t) {
        case 'msg': ui.msg(e); T.sfx({ schlecht: 'warnung', warn: 'warnung', gut: 'nachricht', info: 'nachricht', handel: 'muenze' }[e.kind] || 'nachricht'); break;
        case 'unlock': { const n = e.list.filter(k => !B[k].hidden); if (n.length) { ui.msg({ txt: `Neu: ${n.map(k => B[k].name).join(', ')}`, kind: 'gut', icon: 'schloss' }); for (const k of n) ui.newIn[B[k].cat] = 1; T.sfx('frei'); dirty = true; } break; }
        case 'build': T.sfx('bauen'); v.burst('staub', e.x, e.z, { s: 2 }); dirty = true; break; case 'road': T.sfx('weg'); break;
        case 'done': if (b) { T.sfx('fertig', { v: q }); if (q > .1) v.burst('stern', c.x, c.z); } dirty = true; break;
        case 'demolish': T.sfx('abriss'); v.burst('staub', e.x, e.z, { s: e.s }); dirty = true; break; case 'chop': if (q > .2) { T.sfx('holz', { v: q * .7 }); v.burst('blatt', e.x, e.z); } break;
        case 'upgrade': if (q > .05 || e.first) { T.sfx(e.first ? 'frei' : 'aufstieg', { v: Math.max(q, e.first ? 1 : 0) }); } if (b) v.burst('stern', c.x, c.z); break;
        case 'arrive': { const h = s.ships.find(o => o.id === e.s); if (h && this.near(h.x, h.z) > .3) T.sfx('hafen', { v: .5 * this.near(h.x, h.z) }); break; } case 'coin': case 'cargo': T.sfx('muenze', { v: Math.max(q, .3) }); break;
        case 'settled': this.isl = e.isl; this.goIsl(e.isl); T.sfx('auftrag'); { const k = s.get(s.isl[e.isl].kontor); if (k) v.burst('stern', k.x + 1.5, k.z + 1.5); } dirty = true; break;
        case 'offer': case 'newship': dirty = true; break; case 'splash': v.burst('wasser', e.x, e.z); break; case 'cannon': v.burst('kanone', e.x, e.z, e); T.sfx('kanone', { v: Math.max(.25, q) }); if (q > .3) v.shake = .4; break;
        case 'event': if (e.k === 'feuer' || e.k === 'piraten') T.sfx('alarm'); if (e.k === 'ernte' || e.k === 'fest') T.sfx('aufstieg'); if (e.k === 'sturm') T.sfx('donner', { v: .6 }); break;
        case 'step': ui.msg({ txt: 'Erledigt: ' + e.txt, kind: 'gut', icon: 'stern' }); T.sfx('fertig'); break; case 'mission': T.sfx('auftrag'); if (!s.camp.over) this.later = { t: 1.6, f: () => ui.mission(e) }; this.save(); break;
        case 'campaign': this.later = { t: 2, f: () => ui.ask({ t: 'Dein Inselreich erstrahlt!', h: `<p>Alle sechs Aufträge sind erfüllt. Am Hof spricht man von nichts anderem. Du kannst hier frei weiterbauen, zum Beispiel an deinem Schloss.</p>${ui.statsHtml()}`, b: [['Zum Titelbild', 'titel'], ['Weiterspielen', 'zu', 'haupt']] }) }; T.sfx('sieg'); this.fw = 12; this.save(); break;
        case 'victory': { const k = s.b.find(o => o.t === 'schloss' && o.o === 0); if (k) v.fly(k.x + 2.5, k.z + 2.5, 30); T.sfx('sieg'); this.fw = 14; this.later = { t: 5, f: () => ui.ask({ t: 'Das Schloss ist vollendet!', h: `<p>Aus zehn Siedlern ist ein großes Reich geworden. Du hast das Ziel des Spiels erreicht.</p>${ui.statsHtml()}`, b: [['Zum Titelbild', 'titel'], ['Weiterspielen', 'zu', 'haupt']] }) }; this.save(); break; }
      } }
    if (dirty) { ui.regal(); ui.drawWin(); }
  }
  mood(dt) { // Klangkulisse aus dem, was gerade im Bild ist
    this.mt = (this.mt || 0) - dt; if (this.mt > 0) return; this.mt = .4; const v = this.view, s = this.sim, c = v.cam, st = this.ton.st; let w = 0; for (let i = 0; i < 8; i++) { const a = i * .785, x = c.x + Math.cos(a) * c.dist * .45, z = c.z + Math.sin(a) * c.dist * .45; if (x < 0 || z < 0 || x >= N || z >= N || W.heightAt(s.w, x, z) < 0) w++; } st.night = v.night || 0; st.rain = v.wx.rain; st.wind = v.wx.wind; st.sea = .15 + .85 * w / 8; st.near = clamp(1.4 - c.dist / 55, 0, 1); st.menu = this.title ? 1 : 0; let n = 0, sh = 0, f = 0, fe = 0; for (const b of s.b) { const d = Math.hypot(b.x - c.x, b.z - c.z); if (d < 18) { n++; if (b.t === 'schaeferei') sh = 1; } if (b.fire) f = Math.max(f, clamp(1.3 - d / 40, 0, 1)); } for (const i of s.mine()) if (s.effects['fest' + i.id] > s.time) fe = 1; st.town = clamp(n / 14, 0, 1); st.sheep = sh; st.fire = f; st.fest = fe;
  }

  /* ---------- Hauptschleife ---------- */
  loop(ts) {
    requestAnimationFrame(t => this.loop(t)); const dt = this.last ? Math.min(.25, (ts - this.last) / 1000) : .016; this.last = ts; if (!this.sim || document.hidden || this.lost) return; this.tick(dt);
  }
  tick(dt) {
    const s = this.sim, v = this.view, ui = this.ui, run = this.speed > 0 && !this.hold, gdt = run ? Math.min(dt, .12) * this.speed : 0; if (gdt) { const n = Math.ceil(gdt / .13); for (let i = 0; i < n; i++) s.step(gdt / n); } this.drain();
    if (this.title) { v.goal.yaw += dt * .025; } else {
      const K = this.keys, m = dt * 620; let x = 0, y = 0; if (K.a || K.arrowleft) x += m; if (K.d || K.arrowright) x -= m; if (K.w || K.arrowup) y += m; if (K.s || K.arrowdown) y -= m; if (this.edge) { const p = this.edge, e = 46, q = dt * 380; if (p.x < e) x += q; if (p.x > innerWidth - e) x -= q; if (p.y < e + 50) y += q; if (p.y > innerHeight - e - 60) y -= q; } if (x || y) v.pan(x, y); if (K.q) v.goal.yaw -= dt * 1.6; if (K.e) v.goal.yaw += dt * 1.6; if (K['+'] || K['=']) v.goal.dist *= Math.exp(-dt * 1.6); if (K['-']) v.goal.dist *= Math.exp(dt * 1.6);
      if (this.later && (this.later.t -= dt) <= 0) { const f = this.later.f; this.later = null; f(); } if (this.fw > 0) { this.fw -= dt; if (Math.random() < dt * 2.4) { v.burst('rakete', v.cam.x + (Math.random() - .5) * 14, v.cam.z + (Math.random() - .5) * 14); this.ton.sfx('rakete'); } } else if (this.ton.st.fest && gdt && Math.random() < dt * .7) this.ton.sfx('rakete', { v: .5 });
      if (run && (this.saveT += dt) > 60) this.save();
      this.hudT -= dt; if (this.hudT <= 0) { this.hudT = .25; this.nIsl(); ui.hud(); ui.tickMsgs(); this.w2 = !this.w2; if (this.w2 && ui.win && ui.win !== 'menue') ui.drawWin(); if (this.mode && this.w2) { if ((this.mode.k === 'bau') && this.mode.x !== undefined) this.setGhost(this.mode.x, this.mode.z); } this.rg = (this.rg || 0) + 1; if (this.rg % 4 === 0) ui.regal(); }
      if (this.sel) { const b = s.get(this.sel); if (!b) this.select(null); } if (this.selShip && this.follow) { const q = s.ships.find(o => o.id === this.selShip); if (q) v.fly(q.x, q.z); }
    }
    this.mood(dt); v.frame(dt, gdt); if (this.mode) ui.schild();
  }
  nIsl() { // aktive Insel: die eigene Insel im Bild
    if (this.sel) return; const c = this.view.goal, s = this.sim; let b = -1, d = 1e9; for (const I of s.mine()) { const w = s.w.islands[I.id], q = Math.hypot(w.x - c.x, w.z - c.z) - w.r; if (q < d) { d = q; b = I.id; } } if (b >= 0 && d < 6 && b !== this.isl) { this.isl = b; this.ui.regal(); }
  }
}

function start(prev) {
  let G; try { G = globalThis.spiel = new Game(); } catch (e) { const d = document.createElement('div'); d.className = 'fehler'; d.innerHTML = '<div><h2>Inselreich braucht WebGL 2</h2><p>Dein Browser oder Gerät stellt gerade keine 3D-Grafik bereit. Aktualisiere den Browser oder schalte die Grafikbeschleunigung ein.</p></div>'; document.body.appendChild(d); console.error(e); return; }
  G.toTitle(); if (prev && prev.save) { try { G.play(IR.loadSim(prev.save), prev.slot || 1); } catch (e) { G.toTitle(); } } requestAnimationFrame(t => G.loop(t));
}
const hot = globalThis.claude && globalThis.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => { const G = globalThis.spiel; return G && !G.title ? { save: G.sim.save(), slot: G.slot } : {}; });
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
