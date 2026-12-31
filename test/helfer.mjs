// Steuert das echte Spiel im Browser Bild für Bild (Software-Grafik ist zu langsam für Echtzeit)
import { open, OUT } from './shot.mjs';
export const GER = { pc: [1366, 768, 0], ipad: [1024, 768, 1], handy: [390, 780, 1], quer: [844, 390, 1] };
export async function spiel(ger, init) {
  const [w, h, touch] = GER[ger], { b, p, err } = await open({ page: '../index.html?x', w, h, touch, init }); await p.waitForFunction(() => globalThis.spiel && spiel.sim); await p.evaluate(() => { spiel.loop = () => {}; spiel.view.auto = false; spiel.view.scale = .5; });
  const T = { b, p, err, w, h, touch, ger, OUT, fails: [],
    tick: (n = 1, dt = .1) => p.evaluate(([n, dt]) => { const f = spiel.view.frame; for (let i = 0; i < n; i++) { if (i < n - 1) spiel.view.frame = function (d) { this.t += d; this.resize(); this.camTick(d); this.matrices(); }; else spiel.view.frame = f; spiel.hudT = 0; spiel.tick(dt); } spiel.view.frame = f; }, [n, dt]),
    shot: async k => { await p.evaluate(() => { spiel.view.scale = 1; spiel.view.frame(.02, 0); }); await p.screenshot({ path: `${OUT}/ui_${ger}_${k}.png` }); await p.evaluate(() => { spiel.view.scale = .5; }); },
    at: async (x, y) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); },
    klick: async (sel, i = 0) => { const r = await p.evaluate(([s, i]) => { const e = [...document.querySelectorAll(s)].filter(q => q.offsetParent !== null || q.getClientRects().length)[i]; if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y); return { x, y, ok: !!t && (e.contains(t) || t.contains(e)), was: t && t.outerHTML.slice(0, 90), w: r.width, h: r.height }; }, [sel, i]); if (!r) { T.fails.push('fehlt: ' + sel); return false; } if (!r.ok) T.fails.push(`verdeckt: ${sel} von ${r.was}`); await T.at(r.x, r.y); return r.ok; },
    ev: (f, a) => p.evaluate(f, a), pruef: (n, ok, x) => { if (!ok) T.fails.push(n + (x !== undefined ? ' ' + JSON.stringify(x) : '')); } };
  T.ende = async () => { const e = err.filter(m => !/GPU stall/.test(m)); console.log(ger, T.fails.length || e.length ? 'FEHLER' : 'OK', T.fails.slice(0, 12), e.slice(0, 6)); await b.close(); };
  return T;
}
