// The game without, or with failing, workers. usage: node t_workers.js [scenario …]   env ROOT.   One line PASS / FAIL per check, at the end the sums.
const { startNet } = require(process.env.NETJS || '/tmp/claude-0/s/543019230490/scratchpad/cw/tools/slownet.js'), { chromium, devices } = require('playwright');
const VQ = (/js\/main\.js\?(v=\d+)/.exec(require('fs').readFileSync(process.env.ROOT + '/index.html', 'utf8')) || [])[1];
let pass = 0, fail = 0;
const check = (ok, what, more) => { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more !== undefined ? '  ' + JSON.stringify(more) : '')); };
// what is done to window.Worker before the game runs: how(url, options) → what to do with it
const WRAP = (mode) => {
  const Real = window.Worker, all = window.__W = [];
  if (mode === 'none') { window.Worker = undefined; return; }
  if (mode === 'nocanvas') { delete window.OffscreenCanvas; window.OffscreenCanvas = undefined; return; }
  window.Worker = function (url, o) {
    let u = String(url), opt = o;
    const name = u.replace(/^.*\//, '').replace(/\?.*/, ''), mod = !!(o && o.type === 'module');
    if (mode === 'classic' && mod) opt = undefined;                                       // a browser that does not know module workers
    if (mode === 'cell404' && name === 'cellworker.js') u = u.replace('cellworker.js', 'nothere.js');
    if (mode === 'helper404' && name === 'helperworker.js') u = u.replace('helperworker.js', 'nothere.js');
    const w = opt ? new Real(u, opt) : new Real(u);
    if (mode === 'helpermute' && name === 'helperworker.js') w.postMessage = () => {};     // one that never answers
    all.push({ name, w });
    return w;
  };
};
const state = () => { const G = window.__tw; if (!G || !G.world) return null; const W = G.world, L = W.link, P = G.plateau; return { on: !!(G.ui && G.ui.started && !G.paused), cells: W.cells.size, ld: W.status.loading, failed: W.status.failed, mode: L.mode, restarts: L.restarts, up: L._up,
  err: !document.getElementById('error').classList.contains('hidden') ? document.getElementById('error-msg').textContent : '', todo: P ? P._wallDirty.size + P._cellDirty.size + P._seatDirty.size + P._queue.length : 0,
  tex: G.world._look && G.world._look.groundTex ? G.world._look.groundTex.image.width : 0, can: P ? P.stats.canopies : 0, built: W.stats.cellsBuilt, there: window.__there, y: W.terrainY(0, 0), tick: W.link.builder ? W.link.builder.stats : null }; };
async function game(mode, o = {}) {
  const N = await startNet({ root: process.env.ROOT, kbps: 200000, rtt: 40 });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [], warns = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); else if (m.type() === 'warning' && !/GPU stall|GL Driver/.test(m.text())) warns.push(m.text().slice(0, 160)); });
  if (mode) await pg.addInitScript(WRAP, mode);
  if (o.route) await o.route(ctx, pg);
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${o.q || 'low'}&plateau=${o.plateau ? 1 : 0}&lat=35.6814&lon=139.7656`, { timeout: 600000 });
  const T0 = Date.now(), el = () => (Date.now() - T0) / 1000;
  const until = async (f, secs, every = 300) => { const t = Date.now(); let s = null; while (Date.now() - t < secs * 1000) { s = await pg.evaluate(state).catch(() => null); if (s && f(s)) return Object.assign(s, { t: +((Date.now() - t) / 1000).toFixed(1) }); await pg.waitForTimeout(every); } return Object.assign(s || {}, { late: true, t: secs }); };
  return { N, br, ctx, pg, errs, warns, el, until, close: async () => { await br.close(); N.close(); } };
}
// the player is taken 700 m further: every cell there has to be built anew
const away = (g, dx, dz) => g.pg.evaluate(([dx, dz]) => { const G = window.__tw, p = G.player.pos; window.__there = undefined; G.world.whenReadyAt(p.x + dx, p.z + dz).then(() => { window.__there = true; }, () => { window.__there = false; }); G.player.pos.x += dx; G.player.pos.z += dz; }, [dx, dz]);
const own = (errs) => errs.filter((e) => !/Failed to load resource|net::ERR/.test(e));
const S = {
  async plain() {
    const g = await game('watch'), s = await g.until((s) => s.on && !s.ld, 150);
    check(!s.late && s.mode === 'worker' && s.cells >= 9, '[plain] playable, cells built in the worker', s);
    const names = await g.pg.evaluate(() => window.__W.map((w) => w.name));
    check(['cellworker.js', 'tileworker.js', 'terrainworker.js', 'helperworker.js'].every((n) => names.filter((m) => m === n).length === 1), '[plain] one worker of each kind', names);
    check(!own(g.errs).length, '[plain] no errors', g.errs); await g.close();
  },
  async classic() {
    const g = await game('classic', { plateau: true }), s = await g.until((s) => s.on && !s.ld, 170);
    check(!s.late && s.mode === 'here' && s.cells >= 9 && s.tex > 1, '[no module workers] playable, cells built on the main thread, textures painted', s);
    const o = await g.until((s) => !s.todo && s.can > 0, 60);
    check(!o.late, '[no module workers] the real models over streets and tracks are opened', o);
    check(!own(g.errs).length, '[no module workers] no errors', g.errs); await g.close();
  },
  async cell404() {
    const g = await game('cell404'), s = await g.until((s) => s.on && !s.ld, 170);
    check(!s.late && s.mode === 'here' && s.cells >= 9, '[cellworker.js cannot be loaded] playable, cells built on the main thread', s);
    check(!own(g.errs).length, '[cellworker.js cannot be loaded] no errors of its own', g.errs); await g.close();
  },
  async none() {
    const g = await game('none', { plateau: true }), s = await g.until((s) => s.on && !s.ld, 170);
    check(!s.late && s.mode === 'here' && s.cells >= 9 && s.tex > 1, '[no workers at all] playable', s);
    check(!own(g.errs).length, '[no workers at all] no errors', g.errs); await g.close();
  },
  async nocanvas() {
    const g = await game('nocanvas', { plateau: true, q: 'mid' }), s = await g.until((s) => s.on && !s.ld, 170);
    check(!s.late && s.mode === 'worker' && s.tex > 1, '[no canvas in workers] playable, textures painted on the main thread', s);
    check(!own(g.errs).length, '[no canvas in workers] no errors', g.errs); await g.close();
  },
  async helper404() {
    const g = await game('helper404', { plateau: true }), s = await g.until((s) => s.on && !s.ld, 170);
    check(!s.late && s.tex > 1, '[helperworker.js cannot be loaded] playable, textures painted on the main thread', s);
    const o = await g.until((s) => !s.todo && s.can > 0, 60);
    check(!o.late, '[helperworker.js cannot be loaded] the real models over streets and tracks are opened', o);
    check(!own(g.errs).length, '[helperworker.js cannot be loaded] no errors of its own', g.errs); await g.close();
  },
  async helpermute() {
    const g = await game('helpermute', { plateau: true }), s = await g.until((s) => s.on && !s.ld, 170);
    check(!s.late, '[helper worker silent] playable', s);
    const o = await g.until((s) => !s.todo && s.can > 0 && s.tex > 1, 120);
    check(!o.late, '[helper worker silent] textures painted and models opened on the main thread after all', o);
    check(!own(g.errs).length, '[helper worker silent] no errors', g.errs); await g.close();
  },
  async killed() {
    const g = await game('watch'), s = await g.until((s) => s.on && !s.ld, 150);
    check(!s.late && s.mode === 'worker', '[cell worker shut down] before: playable', s);
    const y0 = s.y;
    await g.pg.evaluate(() => window.__W.find((w) => w.name === 'cellworker.js').w.terminate());
    await away(g, 0, 700);
    const r = await g.until((s) => s.restarts === 1 && s.up, 60);
    check(!r.late && r.mode === 'worker', '[cell worker shut down] noticed, a new one has started', r);
    const c = await g.until((s) => s.there !== undefined && !s.ld, 90);
    check(!c.late && c.there === true && c.built > s.built, '[cell worker shut down] cells at a new place are built by the new one', c);
    await away(g, 0, -700); const b = await g.until((s) => s.there !== undefined && !s.ld, 90);
    check(!b.late && Math.abs(b.y - y0) < 1e-6, '[cell worker shut down] back again: the same ground', [y0, b.y]);
    await g.pg.evaluate(() => { const l = window.__W.filter((w) => w.name === 'cellworker.js'); l[l.length - 1].w.terminate(); });
    await away(g, 700, 0);
    const h = await g.until((s) => s.mode === 'here', 60);
    check(!h.late, '[cell worker shut down] a second time: the main thread takes over', h);
    const d = await g.until((s) => s.there !== undefined && !s.ld && s.cells >= 9, 120);
    check(!d.late && d.mode === 'here', '[cell worker shut down] cells are built there', d);
    check(!own(g.errs).length, '[cell worker shut down] no errors', g.errs);
    const n = await g.pg.evaluate(() => { const G = window.__tw, k = [...G.world.cells.values()].map((c) => c.key); return { cells: k.length, twice: k.length - new Set(k).size, groups: G.scene.children.filter((o) => k.length && [...G.world.cells.values()].some((c) => c.group === o)).length }; });
    check(n.twice === 0 && n.groups === n.cells, '[cell worker shut down] every cell stands once', n);
    await g.close();
  },
  async broken() {
    const g = await game('watch'), s = await g.until((s) => s.cells >= 2, 150);
    await g.pg.evaluate(() => { const w = window.__W.find((w) => w.name === 'cellworker.js').w; w.onmessage({ data: { type: 'broken', error: 'test' } }); });
    const r = await g.until((s) => s.on && !s.ld && s.restarts === 1, 150);
    check(!r.late && r.mode === 'worker', '[cell worker breaks while the title is shown] started again, playable', r);
    check(!own(g.errs).length, '[cell worker breaks while the title is shown] no errors', g.errs); await g.close();
  },
  async data() {
    const g = await game('watch'), s = await g.until((s) => s.on && !s.ld, 150);
    await g.pg.evaluate(() => { for (const n of ['tileworker.js', 'terrainworker.js']) { const w = window.__W.find((w) => w.name === n).w; w.onerror({ message: 'test', preventDefault() {} }); } });
    await away(g, 0, 2600);
    const c = await g.until((s) => s.there !== undefined && !s.ld && s.cells >= 9, 120);
    check(!c.late && c.there === true && c.mode === 'worker' && !c.failed, '[errors in tile and terrain worker] the cell worker decodes the map itself (another map tile)', c);
    const q = await g.pg.evaluate(() => [...window.__tw.world.cells.values()].map((c) => c.terrainQuality));
    check(q.length >= 9 && q.every((v) => v === 3), '[errors in tile and terrain worker] with all elevation data', q);
    check(!own(g.errs).length, '[errors in tile and terrain worker] no errors', g.errs); await g.close();
  },
  async lost() {
    let block = true, asked = 0;
    const g = await game('classic', { route: (ctx) => ctx.route(/cellbuilder\.js/, (r) => { asked++; return block ? r.abort() : r.continue(); }) }), s = await g.until((s) => !!s.err, 60);
    check(!s.late, '[the builder cannot be loaded at all] the game says so', s.err);
    block = false;
    await g.pg.click('#btn-error-retry');
    const c = await g.until((s) => s.on && !s.ld, 150);
    check(!c.late && c.cells >= 9, '[the builder cannot be loaded at all] 再試行 loads it, playable', Object.assign(c, { asked }));
    check(own(g.errs).filter((e) => !/the map cannot be built/.test(e)).length === 0, '[the builder cannot be loaded at all] no other errors', g.errs); await g.close();
  },
};
(async () => {
  const list = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(S);
  for (const k of list) { try { await S[k](); } catch (e) { check(false, '[' + k + '] ran through', e.message.slice(0, 300)); } }
  console.log(`== workers: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
