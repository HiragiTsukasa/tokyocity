// Behaviour with late data and changed settings, on any version of the game. usage: node t_behave.js [latedem quality saver online] env ROOT
const { startNet } = require('./slownet.js'), { chromium, devices } = require('playwright');
let pass = 0, fail = 0; const check = (ok, what, more) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more !== undefined ? '  ' + JSON.stringify(more).slice(0, 700) : '')); };
async function game(q, at, pre) {
  const N = await startNet({ root: process.env.ROOT, kbps: 200000, rtt: 40 }); if (pre) pre(N);
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text().slice(0, 240)); });
  await pg.goto(N.base + `?autostart=1&nosave=1&${q}&lat=${at[0]}&lon=${at[1]}`, { timeout: 600000 });
  const until = async (f, secs, arg) => { const t = Date.now(); while (Date.now() - t < secs * 1000) { if (await pg.evaluate(f, arg).catch(() => false)) return +((Date.now() - t) / 1000).toFixed(1); await pg.waitForTimeout(250); } return -1; };
  return { N, pg, errs, until, close: async () => { await br.close(); N.close(); } };
}
const playing = () => { const G = window.__tw; return !!(G && G.ui && G.ui.started && !G.paused); };
const quiet = () => { const G = window.__tw, W = G.world, P = G.plateau; return !W.status.loading && !(P && P.enabled && (P._queue.length + P._wallDirty.size + P._cellDirty.size + P._seatDirty.size)) && !(G.props._job || G.props.queue.length); };
// heights of the ground on a grid of 41 × 41 points, 8 m apart, around the player; quality of the elevation there
const ground = () => { const W = window.__tw.world, p = window.__tw.player.pos, o = []; for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) { const y = W.floorY(window.__p0 ? window.__p0.x + i * 8 : p.x + i * 8, window.__p0 ? window.__p0.z + j * 8 : p.z + j * 8); o.push(+y.toFixed(3)); } return o; };
const T = {
  async latedem() {
    const at = [35.6655, 139.7120], A = await game('q=low&plateau=0', at); await A.until(playing, 120); await A.until(quiet, 60); const want = await A.pg.evaluate(ground); await A.close();
    const g = await game('q=low&plateau=0', at, (N) => N.fail({ host: 'dem', mode: 'hang' }));
    const t = await g.until(playing, 150); check(t > 0, '[late elevation] playable while no elevation tile answers', t);
    await g.until(quiet, 40); const flat = await g.pg.evaluate(ground);
    check(flat.every((y) => isFinite(y)), '[late elevation] the ground without data is defined everywhere', { min: Math.min(...flat), max: Math.max(...flat) });
    await g.pg.evaluate(() => { const G = window.__tw, L = window.__L = { n: 0, off: 0, low: 0, holes: 0, y: [] }; const f = () => { const p = G.player, W = G.world; L.n++; if (!W.isReadyAt(p.pos.x, p.pos.z)) L.holes++; const d = p.groundY - (W.floorY(p.pos.x, p.pos.z, p.terrainY) + W.kerbAt(p.pos.x, p.pos.z, p.terrainY)); if (Math.abs(d) > 0.2) L.off++; if (d < -0.2) L.low++; const y = +p.groundY.toFixed(2); if (y !== L.y[L.y.length - 1]) L.y.push(y); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    g.N.lift();
    const eq = await g.until(([w]) => { const W = window.__tw.world, p = window.__tw.player.pos; let k = 0, m = 0; for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) m = Math.max(m, Math.abs(W.floorY(p.x + i * 8, p.z + j * 8) - w[k++])); window.__m = m; return m < 0.02; }, 150, [want]);
    const L = await g.pg.evaluate(() => ({ m: window.__m, ...window.__L }));
    check(eq >= 0, '[late elevation] once it arrives the ground becomes what it is with the data at once (s, largest difference)', [eq, L.m]);
    check(L.holes === 0, '[late elevation] there is ground under the player in every frame', L); check(L.low < 4, '[late elevation] he never stands below the ground for more than a few frames', [L.off, L.low]);
    check(!g.errs.length, '[late elevation] no errors', g.errs); await g.close();
  },
  async quality() {
    const g = await game('q=mid&plateau=1', [35.6814, 139.7656]); check(await g.until(playing, 150) > 0, '[quality] playable'); await g.until(quiet, 60);
    const see = () => { const G = window.__tw; return { cells: G.world.cells.size, tiles: G.plateau._shown.length, y: G.player.groundY, inst: [...G.world.cells.values()].reduce((s, c) => s + (c._propRev !== undefined ? 1 : 0), 0), sh: G.renderer.shadowMap.enabled, dup: new Set([...G.world.cells.values()].map((c) => c.gx + ',' + c.gy)).size }; };
    const r = {}; r.mid = await g.pg.evaluate(see);
    for (const q of ['low', 'high', 'mid']) { await g.pg.evaluate((q) => { window.__tw.ui._setQuality(q); }, q); await g.pg.waitForTimeout(1500); const t = await g.until(quiet, 120); r[q + (r[q] ? '2' : '')] = Object.assign(await g.pg.evaluate(see), { t }); }
    check(r.low.cells <= r.mid.cells && r.high.cells >= r.mid.cells && Math.abs(r.mid2.y - r.mid.y) < 0.01, '[quality] mid → low → high → mid while playing: cells follow, the player stays', r);
    check(Object.values(r).every((s) => s.dup === s.cells && s.t !== -1), '[quality] every cell once, nothing left undone'); check(!g.errs.length, '[quality] no errors', g.errs); await g.close();
  },
  async saver() {
    const g = await game('q=mid&plateau=1&lite=1', [35.6814, 139.7656]), t = await g.until(playing, 150); check(t > 0, '[data saver] playable', t); await g.until(quiet, 60);
    const s = await g.pg.evaluate(() => ({ cells: window.__tw.world.cells.size, tiles: window.__tw.plateau._shown.length, by: 0 })); s.mb = Object.fromEntries(Object.entries(g.N.by).map(([h, o]) => [h, +(o.sent / 1048576).toFixed(2)]));
    check(s.cells > 8, '[data saver] what is there, and what it cost (MB)', s); check(!g.errs.length, '[data saver] no errors', g.errs); await g.close();
  },
  async online() {
    const g = await game('q=low&plateau=0', [35.6814, 139.7656]); await g.until(playing, 120); await g.until(quiet, 60);
    g.N.fail({ host: 'map', mode: 'reset' }); g.N.fail({ host: 'dem', mode: 'reset' });
    await g.pg.evaluate(() => { const G = window.__tw; window.__p0 = { x: G.player.pos.x + 2600, z: G.player.pos.z + 1500 }; G.player.pos.x = window.__p0.x; G.player.pos.z = window.__p0.z; });
    const f = await g.until(() => window.__tw.world.status.failed, 90); check(f >= 0, '[online] no network at a new place: noticed (s)', f);
    g.N.lift(); await g.pg.evaluate(() => window.dispatchEvent(new Event('online')));
    // (as in the published version: the map waits for 再試行 on the banner, the event only wakes the elevation)
    await g.pg.evaluate(() => window.__tw.world.retry());
    const b = await g.until(() => { const W = window.__tw.world, p = window.__tw.player.pos; return !W.status.failed && W.isReadyAt(p.x, p.z) && W.surfaceQuality(p.x, p.z) >= 2; }, 60); check(b >= 0, '[online] network back, asked again: ground and elevation are there (s)', b);
    check(!g.errs.length, '[online] no errors', g.errs); await g.close();
  },
};
(async () => { for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(T)) { try { await T[k](); } catch (e) { check(false, '[' + k + '] ' + e.message.slice(0, 300)); } } console.log('== ' + pass + ' PASS, ' + fail + ' FAIL'); process.exit(0); })();
