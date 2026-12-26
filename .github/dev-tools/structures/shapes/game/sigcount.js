// node sigcount.js [out.ndjson] : walks to every signal of js/signals.js in the game that runs and asks the builder of the signals, with the cell the game
// has there, whether it builds this one (a track of the cell within reach, not in a tunnel). One line per signal: { i, x, z, built, cell, ms }.
// (Whether the tile has structure shapes at all, without which the span builder does not run: sigtiles.mjs.)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const out = process.argv[2] || '/tmp/claude-0/s/543019230490/scratchpad/ss/out3/sigcount.ndjson';
  const LON0 = 139.7671, LAT0 = 35.6812, D = Math.PI / 180, S0 = Math.sin(LAT0 * D), E2 = 0.00669438002290, W0 = Math.sqrt(1 - E2 * S0 * S0), MX = 6378137 / W0 * Math.cos(LAT0 * D) * D, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D;
  const done = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).i) : []);
  const H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=35.7089&lon=139.8282`, 400000);
    const n = await pg.evaluate(async () => { const m = await import('./js/signals.js?v=7'); window.__S = m; return m.SIGNALS.length; });
    for (let i = 0; i < n; i++) {
      if (done.has(i)) continue;
      const t0 = Date.now();
      const r = await pg.evaluate(async (i) => {
        const G = window.__tw, m = window.__S, s = m.SIGNALS[i], x = s[0], z = s[1];
        G.player.teleport(x, z, 0); G.focus = null;
        let c = null; for (let k = 0; k < 240; k++) { await new Promise((f) => setTimeout(f, 250)); c = G.world.cellAt(x, z); if (c && c.meshes && c.roads) break; c = null; }
        if (!c) return { i, x, z, built: null };
        const all = m.SIGNALS.splice(0, m.SIGNALS.length); m.SIGNALS.push(s);
        const pen = { ink() { return this; }, face() {}, both() {}, bar() {}, prism() {} };
        let built = -1, err = null; try { built = m.buildSignals(pen, c, { pole: 0, board: 0, dark: 0, green: 0, white: 0, plate: 0 }); } catch (e) { err = String(e); }
        m.SIGNALS.length = 0; for (const a of all) m.SIGNALS.push(a);
        return { i, x, z, built, err, cell: c.key, rails: c.roads.filter((r) => r.cls === 'rail' || r.cls === 'transit').length, elevated: c.meshes.some((q) => q.name === 'elevated') };
      }, i);
      r.ms = Date.now() - t0; r.errors = H.errs().length; fs.appendFileSync(out, JSON.stringify(r) + '\n');
    }
  } catch (e) { fs.appendFileSync(out + '.err', String(e.stack || e) + '\n'); }
  await H.close(); process.exit(0);
})();
