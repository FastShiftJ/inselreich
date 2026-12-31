/* Inselreich – Musik und Geräusche, vollständig im Browser erzeugt (WebAudio) */
(function () {
'use strict';
const IR = globalThis.IR, R = Math.random, mtof = m => 440 * Math.pow(2, (m - 69) / 12);

class Ton {
  constructor() { this.ctx = null; this.vol = { musik: .6, effekte: .7, natur: .6 }; this.stumm = false; this.pl = {}; this.last = {}; this.st = { night: 0, rain: 0, wind: .3, storm: 0, sea: .5, town: 0, near: 0, menu: 1, fest: 0, fire: 0 }; }

  /* Browser erlauben Ton erst nach dem ersten Tippen */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 12; lim.attack.value = .002; lim.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(lim);
    const g = () => { const q = c.createGain(); q.connect(this.master); return q; }; this.bus = { musik: g(), effekte: g(), natur: g() };
    // Hall: abklingendes Rauschen als Raumantwort
    const L = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, L, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += ((R() * 2 - 1) - lp) * (.5 - .38 * t); d[i] = lp * Math.pow(1 - t, 3.2); } }
    this.hall = c.createConvolver(); this.hall.buffer = ir; const hg = c.createGain(); hg.gain.value = .5; this.hall.connect(hg); hg.connect(this.bus.musik); this.hallFx = c.createConvolver(); this.hallFx.buffer = ir; const hf = c.createGain(); hf.gain.value = .35; this.hallFx.connect(hf); hf.connect(this.bus.effekte);
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), nd = n.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1; this.noise = n;
    this.apply(); this.nature(); this.nextT = c.currentTime + .6; this.stk = null; this.timer = setInterval(() => this.tick(), 120); if (c.state === 'suspended') c.resume().catch(() => {});
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.stumm ? 0 : 2.5, t, .15); for (const k in this.bus) this.bus[k].gain.setTargetAtTime(this.vol[k] * this.vol[k] * (k === 'natur' ? .9 : 1.15), t, .1); }
  sleep(on) { if (!this.ctx) return; if (on) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); }

  /* ---------- Instrumente ---------- */
  pluck(m) { // gezupfte Saite (Karplus-Strong), je Ton einmal berechnet
    if (this.pl[m]) return this.pl[m]; const sr = this.ctx.sampleRate, f = mtof(m), P = sr / f, N0 = Math.floor(P), frac = P - N0 - .5, L = Math.floor(sr * (m > 66 ? 1.9 : 2.7)), b = this.ctx.createBuffer(1, L, sr), d = b.getChannelData(0), ring = new Float32Array(N0 + 2); let lp = 0;
    for (let i = 0; i < ring.length; i++) { lp += ((R() * 2 - 1) - lp) * .42; ring[i] = lp; } const pick = Math.floor(N0 * .19); const ex = ring.slice(); for (let i = 0; i < ring.length; i++) ring[i] = ex[i] - .8 * ex[(i + pick) % ring.length];
    let p = 0, z = 0, ap = 0, x1 = 0; const dec = Math.pow(.001, 1 / (f * (m > 66 ? 2.4 : 3.6))), a = (1 - Math.max(.05, frac)) / (1 + Math.max(.05, frac)); let mx = 0;
    for (let i = 0; i < L; i++) { const x = ring[p], y = (x + z) * .5 * dec; z = x; const q = a * y + x1 - a * ap; x1 = y; ap = q; ring[p] = q; p = (p + 1) % N0; d[i] = x; mx = Math.max(mx, Math.abs(x)); }
    for (let i = 0; i < L; i++) d[i] *= .8 / mx * Math.min(1, (L - i) / 2000); return this.pl[m] = b;
  }
  laute(m, t, v, pan) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = this.pluck(m); f.type = 'lowpass'; f.frequency.value = 1500 + v * 3800; g.gain.value = v * .5; s.connect(f); f.connect(g); this.out(g, this.bus.musik, this.hall, .45, pan); s.start(t); }
  floete(m, t, d, v) { const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain(), vb = c.createOscillator(), vg = c.createGain(), f = mtof(m);
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f; o.frequency.setValueAtTime(f * .985, t); o.frequency.linearRampToValueAtTime(f, t + .07); vb.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * .006, t + Math.min(d, .6)); vb.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); g2.gain.value = .22;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .2, t + .06); g.gain.linearRampToValueAtTime(v * .15, t + d * .7); g.gain.linearRampToValueAtTime(0, t + d + .1); o.connect(g); o2.connect(g2); g2.connect(g);
    const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = this.noise; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 2; ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * .05, t + .03); ng.gain.linearRampToValueAtTime(v * .012, t + .16); ng.gain.linearRampToValueAtTime(0, t + d); n.connect(nf); nf.connect(ng); ng.connect(this.bus.musik);
    this.out(g, this.bus.musik, this.hall, .7, .18); for (const q of [o, o2, vb, n]) { q.start(t); q.stop(t + d + .2); } }
  flaeche(ms, t, d, v) { const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = .3; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .055, t + d * .35); g.gain.linearRampToValueAtTime(0, t + d * 1.25); for (const m of ms) for (const de of [-5, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = de; o.connect(f); o.start(t); o.stop(t + d * 1.3); } f.connect(g); this.out(g, this.bus.musik, this.hall, .6); }
  trommel(t, v, hi) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hi ? 210 : 125, t); o.frequency.exponentialRampToValueAtTime(hi ? 150 : 62, t + .12); g.gain.setValueAtTime(v * .3, t); g.gain.exponentialRampToValueAtTime(.001, t + (hi ? .13 : .3)); o.connect(g); this.out(g, this.bus.musik, this.hall, .25); o.start(t); o.stop(t + .35); this.zisch(t, .05, hi ? 2600 : 900, v * .05, this.bus.musik); }
  out(node, bus, hall, wet, pan) { const c = this.ctx; let n = node; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p); n = p; } n.connect(bus); if (wet) { const w = c.createGain(); w.gain.value = wet; n.connect(w); w.connect(hall); } }
  zisch(t, d, fr, v, bus, q, type, fr2) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type || 'bandpass'; f.frequency.setValueAtTime(fr, t); if (fr2) f.frequency.exponentialRampToValueAtTime(fr2, t + d); f.Q.value = q || 1; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(f); f.connect(g); g.connect(bus || this.bus.effekte); s.start(t, R() * 2); s.stop(t + d + .05); return g; }
  piep(t, f0, f1, d, v, type, bus, wet) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(g); this.out(g, bus || this.bus.effekte, this.hallFx, wet || 0); o.start(t); o.stop(t + d + .05); }

  /* ---------- Musik: kleine Volksweisen, jedes Mal neu ----------
     Ein Stück hat Tonart, Taktart, zwei Akkordfolgen und zwei Motive, die in der Form A A' B A' wiederkehren. */
  compose() {
    const n = this.st.night, fest = this.st.fest, modes = { dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], dur: [0, 2, 4, 5, 7, 9, 11], moll: [0, 2, 3, 5, 7, 8, 10] };
    const mk = fest ? 'mix' : n > .5 ? (R() < .6 ? 'moll' : 'dor') : (R() < .5 ? 'dur' : R() < .5 ? 'mix' : 'dor'), sc = modes[mk], root = [50, 52, 55, 57, 48][(R() * 5) | 0];
    const pr = { dur: [[0, 3, 4, 0], [0, 5, 3, 4], [5, 3, 0, 4], [0, 4, 5, 3]], mix: [[0, 6, 3, 0], [0, 3, 6, 0], [3, 0, 6, 0]], dor: [[0, 3, 0, 6], [0, 6, 3, 0], [2, 3, 0, 0]], moll: [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0]] }[mk];
    const beats = fest ? 3 : R() < .45 ? 3 : 4, bpm = fest ? 138 : n > .5 ? 62 + R() * 8 : 80 + R() * 16, pick = a => a[(R() * a.length) | 0];
    const motif = () => { // Rhythmus und Kontur über zwei Takte
      const rh = beats === 3 ? pick([[2, 1, 3], [1, 1, 1, 3], [1.5, .5, 1, 2, 1], [3, 2, 1]]) : pick([[2, 1, 1, 4], [1.5, .5, 2, 2, 2], [1, 1, 2, 3, 1], [3, 1, 4]]); let d = pick([0, 2, 4]); const l = []; for (const r of rh) { l.push([d, r]); d += pick([-2, -1, -1, 1, 1, 2]); d = Math.max(-2, Math.min(7, d)); } return l; };
    const A = { ch: pick(pr), m: [motif(), motif()] }, Bq = { ch: pick(pr), m: [motif(), motif()] };
    return { sc, root, beats, spb: 60 / bpm, form: [A, A, Bq, A], i: 0, bar: 0, n, fest, arp: pick([[0, 2, 1, 2], [0, 1, 2, 1], [0, 2, 3, 2]]), flute: n > .5 ? R() < .45 : R() < .75, drum: fest || (n < .4 && R() < .4), oct: 12 };
  }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return; const now = c.currentTime; this.natureTick(now); if (this.vol.musik < .01 || this.stumm) { this.nextT = now + .3; return; }
    if (this.nextT < now - 1) { this.nextT = now + .2; }
    while (this.nextT < now + .5) { if (!this.stk) this.stk = this.compose(); this.nextT = this.bar(this.stk, this.nextT); }
  }
  bar(S, t) {
    const sec = S.form[S.i], b = S.bar, deg = sec.ch[b % 4], q = S.spb, N0 = S.beats, note = d => S.root + 12 * Math.floor(d / 7) + S.sc[((d % 7) + 7) % 7], hum = () => (R() - .5) * .014, end = S.i === 3 && b === 7;
    const chord = [note(deg), note(deg + 2), note(deg + 4), note(deg + 7)];
    if (end) { this.laute(S.root - 12, t, .5, -.1); [0, 2, 4, 7].forEach((d, i) => this.laute(note(d), t + .05 * i, .5, .1)); if (S.flute) this.floete(note(7) + 12, t, q * 3, .7); S.i = 0; this.stk = null; return t + N0 * q + 7 + R() * 14; }
    this.laute(chord[0] - 12, t + hum(), .5, -.12); if (N0 === 4) this.laute(chord[2] - 12, t + 2 * q + hum(), .34, -.12);
    const st = S.n > .5 ? 1 : .5; for (let i = 0, k = 0; k < N0; i++, k += st) { if (R() < .1 && k > 0) continue; this.laute(chord[S.arp[i % 4]], t + k * q + hum(), (k % 1 === 0 ? .3 : .2) * (S.n > .5 ? .85 : 1), .16); }
    if (b % 2 === 0 && (S.n > .4 || S.i === 2)) this.flaeche([chord[0], chord[1], chord[2]], t, N0 * q * 2, S.n > .4 ? 1 : .7);
    if (S.drum && S.i > 0) for (let k = 0; k < N0; k++) { if (k === 0) this.trommel(t + hum(), .55); else if (k === N0 - 1 || (N0 === 4 && k === 2)) this.trommel(t + k * q + hum(), .3, 1); if (S.fest) this.trommel(t + (k + .5) * q, .16, 1); }
    if (b % 2 === 0) { // Melodie über zwei Takte
      const mo = sec.m[(b >> 1) % 2], vary = b >= 4 && S.i !== 0, base = sec.ch[b % 4] % 7; let k = 0; const lead = S.flute && (S.i === 1 || S.i === 2 || S.i === 3), last = b === 6;
      if (!(S.i === 0 && b < 2)) mo.forEach(([d, r], i) => { let dd = d + (base > 3 ? base - 7 : base); if (vary && i === mo.length - 1) dd += R() < .5 ? 1 : -1; if (last && i === mo.length - 1) dd = 0; const m = note(dd) + S.oct; if (m < 84 && !(R() < .06)) { if (lead) this.floete(m, t + k * q + hum(), r * q * .94, .8); if (!lead || S.fest) { this.laute(m, t + k * q + hum(), .52, .02); if (r >= 2 && R() < .4) this.laute(note(dd + 2) + S.oct, t + (k + r - .5) * q, .24, .05); } } k += r; });
    }
    if (++S.bar >= 8) { S.bar = 0; S.i++; } return t + N0 * q;
  }

  /* ---------- Natur ---------- */
  nature() {
    const c = this.ctx, mk = (type, f, q) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = .8 + R() * .3; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || .5; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.bus.natur); s.start(0, R() * 2); return { f: fl, g }; };
    this.N = { meer: mk('lowpass', 420), brandung: mk('bandpass', 1100, .4), wind: mk('bandpass', 360, 1.2), regen: mk('highpass', 2400), rausch: mk('bandpass', 700, .5), feuer: mk('bandpass', 900, .4) }; this.nb = {};
  }
  natureTick(now) {
    const s = this.st, N0 = this.N, set = (k, v) => N0[k].g.gain.setTargetAtTime(v, now, .5), w = .5 + .5 * Math.sin(now * .55), w2 = .5 + .5 * Math.sin(now * .37 + 1.3);
    set('meer', (.06 + .10 * s.sea) * (.6 + .5 * w)); set('brandung', .055 * s.sea * w * w * (.5 + w2)); set('wind', (.02 + .10 * s.wind) * (.5 + .7 * w2)); N0.wind.f.frequency.setTargetAtTime(280 + 260 * w2 * s.wind, now, .8); set('regen', .10 * s.rain); set('rausch', .05 * s.rain); set('feuer', s.fire * .08);
    const due = (k, a, b) => { if (!this.nb[k]) this.nb[k] = now + R() * a; if (now < this.nb[k]) return false; this.nb[k] = now + a + R() * b; return true; }, day = 1 - s.night, dry = 1 - Math.min(1, s.rain * 1.5), B = this.bus.natur;
    if (due('vogel', 1.6, 4.5) && day > .5 && dry > .5) { const f = 2300 + R() * 1700, n = 2 + (R() * 4 | 0), v = .012 + R() * .02; for (let i = 0; i < n; i++) this.piep(now + i * (.09 + R() * .07), f * (1 + R() * .25), f * (.8 + R() * .5), .06 + R() * .07, v, 'sine', B, .5); }
    if (due('moewe', 9, 16) && day > .3 && s.sea > .35) { const v = .02 * s.sea; for (let i = 0; i < 2 + (R() * 3 | 0); i++) this.piep(now + i * .34, 1250 + R() * 120, 820, .26, v, 'sawtooth', B, .6); }
    if (due('grille', .5, .5) && s.night > .55 && dry > .6) { const f = 4300 + R() * 300; for (let i = 0; i < 3; i++) this.piep(now + i * .055, f, f, .035, .006 * s.night, 'triangle', B); }
    if (due('eule', 22, 30) && s.night > .7) { this.piep(now, 430, 400, .28, .03, 'sine', B, .9); this.piep(now + .55, 420, 370, .6, .035, 'sine', B, .9); }
    if (due('knistern', .06, .16) && s.fire > .1) this.zisch(now, .03, 1500 + R() * 2500, .12 * s.fire, B);
    if (s.near > .4 && day > .4 && !s.menu) { if (due('hammer', 3, 6) && s.town > .2) { const f = 900 + R() * 900, n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) { this.piep(now + i * .3, f * 2.4, f * 2.3, .1, .008, 'triangle', B, .3); this.zisch(now + i * .3, .03, 2200, .02, B); } } if (due('schaf', 11, 18) && s.sheep) { const f = 330 + R() * 90; for (let i = 0; i < 6; i++) this.piep(now + i * .075, f * 1.04, f * .96, .08, .014, 'sawtooth', B, .3); } }
  }

  /* ---------- Geräusche ---------- */
  sfx(k, o) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.stumm) return; const t = c.currentTime + .004, min = { holz: .25, fertig: .12, muenze: .1, bauen: .08, weg: .07, klick: .03, hafen: 3 }[k] || .05; if (this.last[k] > t - min) return; this.last[k] = t; const v = o && o.v !== undefined ? o.v : 1; if (v < .03) return;
    const P = (a, b, d, vv, ty, w) => this.piep(a, b, b, d, vv * v, ty, null, w);
    switch (k) {
      case 'klick': this.piep(t, 720, 480, .05, .07, 'triangle'); break;
      case 'auf': this.piep(t, 420, 640, .09, .06, 'triangle'); break;
      case 'zu': this.piep(t, 600, 380, .09, .05, 'triangle'); break;
      case 'nein': this.piep(t, 210, 160, .14, .10, 'triangle'); this.piep(t + .11, 165, 130, .18, .10, 'triangle'); break;
      case 'bauen': for (let i = 0; i < 3; i++) { const q = t + i * .13; this.zisch(q, .06, 700 + R() * 300, .34 * v, null, 1.4); this.piep(q, 240 + R() * 40, 130, .08, .16 * v, 'triangle'); } break;
      case 'weg': this.zisch(t, .09, 1700, .16 * v, null, .8); this.zisch(t + .05, .07, 900, .16 * v, null, .8); break;
      case 'fertig': P(t, 659, .3, .05, 'triangle', .4); P(t + .09, 880, .5, .05, 'triangle', .4); break;
      case 'abriss': for (let i = 0; i < 6; i++) this.zisch(t + i * .05 + R() * .03, .16, 300 + R() * 700, .28 * v, null, .8); this.piep(t, 120, 45, .35, .26, 'sine'); break;
      case 'holz': this.zisch(t, .05, 1100, .16 * v, null, 2); this.zisch(t + .32, .05, 1000, .16 * v, null, 2); this.zisch(t + .8, .6, 1400, .07 * v, null, .5, 'bandpass', 500); break;
      case 'muenze': P(t, 1760, .12, .04, 'triangle', .3); P(t + .06, 2350, .3, .045, 'triangle', .3); P(t + .13, 2640, .35, .03, 'triangle', .3); break;
      case 'aufstieg': [523, 659, 784, 1047].forEach((f, i) => { P(t + i * .09, f, .45, .06, 'triangle', .6); }); break;
      case 'frei': [392, 523, 659, 784, 1047].forEach((f, i) => { P(t + i * .1, f, .7, .055, 'triangle', .7); P(t + i * .1, f * 2, .3, .015, 'sine', .5); }); break;
      case 'auftrag': [[0, 392], [.16, 523], [.32, 659], [.48, 784], [.8, 659], [.96, 1047]].forEach(([d, f]) => { P(t + d, f, .7, .075, 'triangle', .7); P(t + d, f / 2, .7, .05, 'sawtooth', .5); }); break;
      case 'glocke': for (const [m, a, d] of [[1, .09, 2.6], [2.01, .05, 1.8], [2.4, .035, 1.4], [3.02, .025, 1], [4.1, .015, .6]]) P(t, 440 * m, d, a, 'sine', .7); break;
      case 'hafen': this.piep(t, 146, 140, 1.1, .08 * v, 'sawtooth', null, .7); this.piep(t, 220, 212, 1.1, .04 * v, 'sawtooth', null, .7); break;
      case 'wasser': this.zisch(t, .5, 1800, .22 * v, null, .6, 'bandpass', 500); break;
      case 'kanone': this.piep(t, 130, 32, .7, .6 * v, 'sine', null, .6); this.zisch(t, .5, 900, .5 * v, null, .5, 'lowpass', 120); break;
      case 'rakete': this.zisch(t, .45, 700, .14 * v, null, 2, 'bandpass', 2600); this.zisch(t + 1.25, .7, 1500, .16 * v, null, .5, 'lowpass', 200); this.piep(t + 1.25, 120, 50, .3, .16 * v, 'sine', null, .6); for (let i = 0; i < 10; i++) this.zisch(t + 1.4 + R() * .7, .04, 3500, .03 * v); break;
      case 'donner': this.zisch(t, 2.6, 420, .5 * v, null, .4, 'lowpass', 60); this.zisch(t + .3, 1.8, 200, .4 * v, null, .5, 'lowpass', 50); break;
      case 'alarm': for (let i = 0; i < 4; i++) P(t + i * .22, i % 2 ? 587 : 698, .3, .09, 'triangle', .5); break;
      case 'nachricht': P(t, 784, .22, .04, 'triangle', .4); P(t + .1, 988, .3, .035, 'triangle', .4); break;
      case 'warnung': P(t, 523, .22, .055, 'triangle', .4); P(t + .13, 415, .35, .055, 'triangle', .4); break;
      case 'sieg': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { P(t + i * .18, f, 1, .08, 'triangle', .8); P(t + i * .18, f / 2, 1, .05, 'sawtooth', .6); }); break;
    }
  }
}
IR.Ton = Ton;
})();
