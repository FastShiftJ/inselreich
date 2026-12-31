/* Inselreich – Weltgenerator: acht Inseln, Rohstoffe, Wald, Seewege */
(function () {
'use strict';
const IR = globalThis.IR, D = IR.D;
const N = 300, V = N + 1;              // Kacheln je Seite / Eckpunkte je Seite
const T = { WATER: 0, SAND: 1, GRASS: 2, ROCK: 3 };

function rng(seed) {                    // mulberry32
  let a = seed >>> 0;
  const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = n => Math.floor(f() * n);
  f.range = (a, b) => a + f() * (b - a);
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  f.state = () => a; f.set = s => { a = s; };
  return f;
}
function hash2(x, y, s) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, o) { let v = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { v += a * vnoise(x, y, s + i * 17); t += a; a *= .5; x *= 2.03; y *= 2.03; } return v / t; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

function generate(seed) {
  for (let k = 0; k < 40; k++) {
    const w = tryGenerate(seed + k * 7919);
    if (w) { w.seed = seed; return w; }
  }
  throw new Error('Weltgenerierung fehlgeschlagen');
}

function tryGenerate(seed) {
  const R = rng(seed);
  const h = new Float32Array(V * V).fill(-4);
  const type = new Uint8Array(N * N), isl = new Int8Array(N * N).fill(-1), tree = new Uint8Array(N * N), dep = new Uint8Array(N * N);
  const cells = []; const outer = [0, 1, 2, 3, 5, 6, 7, 8];
  const corners = R.shuffle([0, 2, 6, 8]); const ai = [corners[0], 8 - corners[0]];
  const free = R.shuffle(outer.filter(c => !ai.includes(c))); free.pop(); // eine Zelle bleibt offenes Meer
  cells.push({ c: 4, kind: 'home' }, { c: ai[0], kind: 'ai' }, { c: ai[1], kind: 'ai' }); free.forEach(c => cells.push({ c, kind: 'free' }));
  const names = R.shuffle(D.ISLAND_NAMES.slice());
  const islands = cells.map((e, i) => {
    const gx = e.c % 3, gz = Math.floor(e.c / 3), r = e.kind === 'home' ? 29 : e.kind === 'ai' ? 25 : R.range(21, 26);
    const j = e.kind === 'home' ? 3 : 9;
    return { id: i, kind: e.kind, name: names[i], x: 50 + gx * 100 + R.range(-j, j), z: 50 + gz * 100 + R.range(-j, j), r, fert: [], deps: [], warm: gz === 2 || R() < .25 };
  });

  // Besondere Rohstoffe: jede kommt auf mindestens zwei freien Inseln vor, keine Insel hat mehr als drei
  const fr = islands.filter(i => i.kind === 'free');
  let bag = null;
  for (let t = 0; t < 200 && !bag; t++) {
    const pool = R.shuffle([...D.SPECIAL, ...D.SPECIAL, ...R.shuffle(D.SPECIAL.slice()).slice(0, 3)]);
    const g = fr.map((_, i) => pool.slice(i * 3, i * 3 + 3));
    if (g.every(a => new Set(a).size === 3)) bag = g;
  }
  if (!bag) return null;
  const addRes = (I, r) => { if (D.DEPOSITS.includes(r)) { if (!I.deps.includes(r)) I.deps.push(r); } else if (!I.fert.includes(r)) I.fert.push(r); };
  fr.forEach((I, i) => { bag[i].forEach(r => addRes(I, r)); if (R() < .5) addRes(I, 'weizen'); addRes(I, R() < .5 ? 'stein' : 'ton'); });
  const [H, A1, A2] = islands;
  ['weizen', 'stein', 'ton'].forEach(r => addRes(H, r));
  ['weizen', 'hopfen', 'gewuerze', 'erz', 'stein'].forEach(r => addRes(A1, r));
  ['weizen', 'trauben', 'seide', 'golderz', 'ton'].forEach(r => addRes(A2, r));

  // Höhen
  for (const I of islands) {
    const ext = Math.ceil(I.r * 1.55), s = seed + I.id * 101;
    const nm = I.deps.some(d => d !== 'ton') ? 1 + (I.r > 24 ? 1 : 0) : 1;
    I.mounts = [];
    for (let m = 0; m < nm; m++) { const a = R.range(0, 6.283), d = I.r * R.range(.3, .5); I.mounts.push({ x: I.x + Math.cos(a) * d, z: I.z + Math.sin(a) * d, r: R.range(5, 7.5), h: R.range(3.5, 6) }); }
    for (let z = Math.max(0, Math.floor(I.z - ext)); z <= Math.min(N, I.z + ext); z++) for (let x = Math.max(0, Math.floor(I.x - ext)); x <= Math.min(N, I.x + ext); x++) {
      const dx = x - I.x, dz = z - I.z, d = Math.hypot(dx, dz) / I.r;
      const e = 1 - d + (fbm(x * .055, z * .055, s, 3) - .5) * .85;      // >0 = Land
      let y;
      if (e < 0) y = Math.max(-4, e * 9);
      else { y = smooth(0, .16, e) * .62 + (fbm(x * .09, z * .09, s + 5, 2) - .5) * .22 * smooth(.1, .3, e);
        for (const m of I.mounts) { const md = Math.hypot(x - m.x, z - m.z) / m.r; if (md < 1.25) { const q = 1 - md + (fbm(x * .22, z * .22, s + 9, 3) - .5) * .7; if (q > 0) y += smooth(0, .9, q) * m.h * smooth(.05, .25, e); } } }
      const k = z * V + x; if (y > h[k]) h[k] = y;
    }
  }
  // Kacheln
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const a = h[z * V + x], b = h[z * V + x + 1], c = h[(z + 1) * V + x], d = h[(z + 1) * V + x + 1];
    const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d), k = z * N + x;
    if (mn < .06) { type[k] = T.WATER; continue; }
    type[k] = mx > 1.25 || mx - mn > .5 ? T.ROCK : mx < .46 ? T.SAND : T.GRASS;
    let best = 0, bd = 1e9; for (const I of islands) { const q = (x - I.x) ** 2 + (z - I.z) ** 2; if (q < bd) { bd = q; best = I.id; } }
    isl[k] = best;
  }
  // Kleine Eilande entfernen: nur die größte zusammenhängende Fläche je Insel bleibt
  const seen = new Uint8Array(N * N), comp = islands.map(() => []);
  for (let k = 0; k < N * N; k++) if (!seen[k] && isl[k] >= 0) {
    const id = isl[k], list = [k]; seen[k] = 1;
    for (let i = 0; i < list.length; i++) { const q = list[i]; for (const o of [1, -1, N, -N]) { const p = q + o; if (p >= 0 && p < N * N && !seen[p] && isl[p] === id) { seen[p] = 1; list.push(p); } } }
    comp[id].push(list);
  }
  for (const I of islands) {
    comp[I.id].sort((a, b) => b.length - a.length); I.tiles = comp[I.id][0] || [];
    for (const l of comp[I.id].slice(1)) for (const k of l) { isl[k] = -1; type[k] = T.WATER; const x = k % N, z = (k / N) | 0; for (const v of [z * V + x, z * V + x + 1, (z + 1) * V + x, (z + 1) * V + x + 1]) if (h[v] > -.35) h[v] = -.35; }
    if (I.tiles.length < 700) return null;
  }
  // Nach dem Absenken: Kacheln an gekappten Rändern prüfen
  for (const I of islands) {
    I.tiles = I.tiles.filter(k => { const x = k % N, z = (k / N) | 0; const mn = Math.min(h[z * V + x], h[z * V + x + 1], h[(z + 1) * V + x], h[(z + 1) * V + x + 1]); if (mn < .04) { type[k] = T.WATER; isl[k] = -1; return false; } return true; });
  }
  // Vorkommen
  const isGrass = (x, z) => x >= 0 && z >= 0 && x < N && z < N && type[z * N + x] === T.GRASS;
  for (const I of islands) {
    I.depSpots = [];
    const grass = I.tiles.filter(k => type[k] === T.GRASS);
    for (const r of I.deps) {
      let best = -1, bs = -1e9;
      for (let t = 0; t < 260; t++) {
        const k = grass[R.int(grass.length)], x = k % N, z = (k / N) | 0; let ok = 0;
        for (let dz = -3; dz <= 3; dz++) for (let dx = -4; dx <= 4; dx++) if (isGrass(x + dx, z + dz) && !dep[(z + dz) * N + x + dx]) ok++;
        if (ok < 60) continue;
        let md = 99; for (const m of I.mounts) md = Math.min(md, Math.hypot(x - m.x, z - m.z) - m.r);
        const dc = Math.hypot(x - I.x, z - I.z), sc = ok * .5 - (r === 'ton' ? dc * .1 : Math.abs(md) * .9) + R() * 3 + (I.kind === 'home' ? dc * .25 : 0);
        if (sc > bs) { bs = sc; best = k; }
      }
      if (best < 0) return null;
      const x = best % N, z = (best / N) | 0; I.depSpots.push({ r, x, z });
      for (let dz = -3; dz <= 3; dz++) for (let dx = -4; dx <= 4; dx++) if ((dx * dx) / 18 + (dz * dz) / 11 <= 1 && isGrass(x + dx, z + dz)) dep[(z + dz) * N + x + dx] = 1 + D.DEPOSITS.indexOf(r);
    }
    // Wald
    for (const k of I.tiles) {
      if (type[k] !== T.GRASS || dep[k]) continue; const x = k % N, z = (k / N) | 0;
      const f = fbm(x * .085, z * .085, seed + 777, 3) + (I.kind === 'home' ? Math.hypot(x - I.x, z - I.z) / I.r * .16 - .1 : 0);
      if (f > .53 && hash2(x, z, seed) < smooth(.51, .62, f) * .85 || hash2(x, z, seed + 3) < .03) tree[k] = 70 + hash2(x, z, 9) * 30;
    }
    I.size = I.tiles.length; if (I.tiles.filter(k => tree[k]).length < (I.kind === 'home' ? 260 : 60)) return null;
  }
  const w = { N, V, T, seed, h, type, isl, tree, dep, islands };
  buildSea(w);
  if (!islands.every(I => findCoast(w, I))) return null;
  // Jedes Vorkommen muss vom Kontor aus über Land erreichbar sein
  for (const I of islands) { const s0 = I.best.z * N + I.best.x, sn = new Set([s0]), q = [s0]; for (let i = 0; i < q.length; i++) for (const o of [1, -1, N, -N]) { const p = q[i] + o; if (!sn.has(p) && isl[p] === I.id && type[p] !== T.ROCK && type[p] !== T.WATER) { sn.add(p); q.push(p); } } if (!I.depSpots.every(d => sn.has(d.z * N + d.x)) || q.length < 500) return null; I.build = q.length; }
  return w;
}

/* Kontorplatz: Küste mit Wasser davor, möglichst viel flaches Bauland dahinter */
function coastSide(w, x, z, s) {
  let best = -1, bn = 0;
  for (let r = 0; r < 4; r++) {
    let n = 0;
    for (let i = 0; i < s; i++) for (let o = 1; o <= 2; o++) {
      const [tx, tz] = r === 0 ? [x + i, z + s - 1 + o] : r === 1 ? [x + s - 1 + o, z + i] : r === 2 ? [x + i, z - o] : [x - o, z + i];
      if (tx < 0 || tz < 0 || tx >= w.N || tz >= w.N) continue;
      if (w.type[tz * w.N + tx] === 0) n += o === 1 ? .6 : 1;
    }
    if (n > bn) { bn = n; best = r; }
  }
  return bn >= s * .95 ? { r: best, n: bn } : null;
}
const DIRV = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function harbor(w, x, z, s, r) { // erster schiffbarer Punkt vor der Küste
  const [dx, dz] = DIRV[r]; let cx = x + s / 2, cz = z + s / 2, last = null;
  for (let i = 0; i < 26; i++) { cx += dx; cz += dz; const ix = Math.round(cx), iz = Math.round(cz); if (ix < 1 || iz < 1 || ix >= w.N || iz >= w.N) break; if (i >= s / 2 + 1 && w.h[iz * w.V + ix] < -.9) { last = { x: cx + dx * 1.2, z: cz + dz * 1.2 }; break; } }
  if (!last) return null;
  return nearestOpen(w, last.x, last.z) ? last : null;
}
function findCoast(w, I) {
  let best = null, bs = -1e9;
  for (const k of I.tiles) {
    const x = k % w.N, z = (k / w.N) | 0;
    if ((x + z) % 2) continue;
    let ok = true; for (let i = 0; i < 9 && ok; i++) { const q = (z + (i / 3 | 0)) * w.N + x + i % 3; if (w.isl[q] !== I.id || w.type[q] === 3 || w.dep[q]) ok = false; }
    if (!ok) continue; const c = coastSide(w, x, z, 3); if (!c) continue; const hb = harbor(w, x, z, 3, c.r); if (!hb) continue;
    let land = 0; for (let dz = -9; dz <= 11; dz += 2) for (let dx = -9; dx <= 11; dx += 2) { const q = (z + dz) * w.N + x + dx; if (w.isl[q] === I.id && w.type[q] !== 3) land++; }
    let sd = 0; for (const s of I.depSpots) { const d = Math.hypot(s.x - x, s.z - z); if (d < 9) sd += 8; }
    const sc = land + c.n - sd; if (sc > bs) { bs = sc; best = { x, z, r: c.r, hb }; }
  }
  I.best = best; return !!best;
}

/* Seekarte: grobes Raster für Schiffswege */
const C = 3, CN = N / C;
function buildSea(w) {
  const sea = new Uint8Array(CN * CN);
  for (let z = 0; z < CN; z++) for (let x = 0; x < CN; x++) {
    let ok = 1; for (let dz = -1; dz <= C + 1 && ok; dz++) for (let dx = -1; dx <= C + 1; dx++) { const vx = clamp(x * C + dx, 0, N), vz = clamp(z * C + dz, 0, N); if (w.h[vz * V + vx] > -.7) { ok = 0; break; } }
    sea[z * CN + x] = ok;
  }
  // nur das zusammenhängende offene Meer zählt
  const seen = new Uint8Array(CN * CN); let start = -1; for (let i = 0; i < CN && start < 0; i++) if (sea[i]) start = i;
  const q = [start]; seen[start] = 1;
  for (let i = 0; i < q.length; i++) { const x = q[i] % CN, z = (q[i] / CN) | 0; for (const [dx, dz] of DIRV) { const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= CN || b >= CN) continue; const k = b * CN + a; if (sea[k] && !seen[k]) { seen[k] = 1; q.push(k); } } }
  w.sea = seen;
}
function nearestOpen(w, x, z) {
  const cx = clamp(Math.floor(x / C), 0, CN - 1), cz = clamp(Math.floor(z / C), 0, CN - 1); let b = null, bd = 1e9;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const a = cx + dx, c = cz + dz; if (a < 0 || c < 0 || a >= CN || c >= CN || !w.sea[c * CN + a]) continue; const d = (a * C + 1.5 - x) ** 2 + (c * C + 1.5 - z) ** 2; if (d < bd) { bd = d; b = c * CN + a; } }
  return b === null ? null : { k: b };
}
function clearLine(w, a, b) { // Sichtlinie über Wasser
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 1.2);
  for (let i = 0; i <= n; i++) { const t = i / n, x = Math.floor((a.x + (b.x - a.x) * t) / C), z = Math.floor((a.z + (b.z - a.z) * t) / C); if (x < 0 || z < 0 || x >= CN || z >= CN || !w.sea[z * CN + x]) return false; }
  return true;
}
function seaPath(w, A, B) { // A*, danach geglättet
  const s = nearestOpen(w, A.x, A.z), g = nearestOpen(w, B.x, B.z); if (!s || !g) return [A, B];
  const M = CN * CN, dist = new Float32Array(M).fill(1e9), from = new Int32Array(M).fill(-1), heap = [];
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r[1]; };
  const gx = g.k % CN, gz = (g.k / CN) | 0; dist[s.k] = 0; push(s.k, 0);
  while (heap.length) {
    const k = pop(); if (k === g.k) break; const x = k % CN, z = (k / CN) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= CN || b >= CN) continue; const q = b * CN + a; if (!w.sea[q]) continue; const nd = dist[k] + (dx && dz ? 1.414 : 1); if (nd < dist[q] - 1e-4) { dist[q] = nd; from[q] = k; push(q, nd + Math.hypot(a - gx, b - gz)); } }
  }
  const pts = [{ x: B.x, z: B.z }]; let k = g.k; while (k >= 0) { pts.push({ x: (k % CN) * C + 1.5, z: ((k / CN) | 0) * C + 1.5 }); k = from[k]; }
  pts.push({ x: A.x, z: A.z }); pts.reverse();
  const out = [pts[0]]; let i = 1; out.push(pts[1]);
  while (i < pts.length - 2) { let j = pts.length - 2; while (j > i + 1 && !clearLine(w, pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  out.push(pts[pts.length - 1]); return out;
}
function heightAt(w, x, z) {
  x = clamp(x, 0, N - .001); z = clamp(z, 0, N - .001); const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, k = zi * V + xi, h = w.h;
  return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + V] * (1 - fx) + h[k + V + 1] * fx) * fz;
}
IR.World = { N, V, T, generate, rng, hash2, vnoise, fbm, clamp, smooth, coastSide, harbor, seaPath, heightAt, DIRV };
})();
