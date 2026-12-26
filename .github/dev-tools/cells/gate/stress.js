// Cells dropped while the worker builds them: the player is thrown from place to place faster than they can be built, quality and settings change
// meanwhile, then it has to come to rest with exactly the cells that belong there. usage: ROOT=… node stress.js <seed> [query]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
let seed = +process.argv[2] || 1; const R = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const Q = process.argv[3] || 'plateau=1&lite=1'; let pass = 0, fail = 0; const check = (ok, w, m) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + w + ' ' + (m === undefined ? '' : JSON.stringify(m).slice(0, 600))); };
(async () => {
  const H = await start({ mobile: true, viewport: { width: 195, height: 422 } }), pg = H.page;
  await H.boot(`autostart=1&nosave=1&q=low&${Q}&lat=35.6814&lon=139.7656`, 240000);
  // worker messages must reach the error log of this harness
  await pg.evaluate(() => { const b = new Blob(['console.warn("probe-from-worker")'], { type: 'text/javascript' }); new Worker(URL.createObjectURL(b)); }); await pg.waitForTimeout(800);
  check(H.log.warns.some((w) => /probe-from-worker/.test(w)), 'what workers write to the console is seen'); H.log.warns.length = 0;
  await H.settle(120000, 4);
  const see = () => pg.evaluate(() => { const G = window.__tw, W = G.world, P = G.plateau, K = [...W.cells.values()], R = G.config.q.viewRadius, p = G.player.pos; let need = 0, miss = 0;
    for (const c of K) if (!W._near(c)) need++;
    const g = W._cellCoord(p.x, p.z), gx = g.gx, gy = g.gy; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const r = W._cellRect(gx + a, gy + b), dx = Math.max(r.x0 - p.x, 0, p.x - r.x1), dz = Math.max(r.z0 - p.z, 0, p.z - r.z1); if (Math.hypot(dx, dz) < R && !W.cells.has((gx + a) * 1048576 + gy + b)) miss++; }
    return { cells: K.length, builder: W._state && W._state.stats ? W._state.stats.cells : null, far: need, miss, groups: G.scene.children.filter((o) => /^cell /.test(o.name || '')).length, ld: W.status.loading, inbox: W._inbox ? W._inbox.length : 0, wait: W._waiters.length, mode: W.link && W.link.mode, restarts: W.link && W.link.restarts, y: p.y, g: W.groundY(p.x, p.z, p.y), geos: G.renderer.info.memory.geometries, all: (() => { const s = new Set(); G.scene.traverse((o) => { if (o.geometry) s.add(o.geometry); }); return s.size; })(), tex: G.renderer.info.memory.textures, q: G.config.quality, decks: W._nDecks, decks2: K.reduce((s, c) => s + c.decks.length, 0), nan: K.filter((c) => !c.lat || !c.meshes || !c.meshes.length).length }; });
  const a0 = await see(); check(a0.miss === 0 && a0.cells === a0.groups, 'at rest before', a0);
  const PL = [[0, 0], [260, 0], [0, 620], [-6300, 2500], [-6000, 2300], [900, -900], [0, 0], [3000, 3200], [-3300, -100]];
  for (let round = 0; round < (+process.env.ROUNDS || 3); round++) {
    for (let k = 0; k < 9; k++) {
      const [x, z] = PL[Math.floor(R() * PL.length)], how = R();
      await pg.evaluate(([x, z, how]) => { const G = window.__tw, W = G.world; window.__w = window.__w || { ok: 0, no: 0 }; if (how < 0.4) W.whenReadyAt(x, z).then(() => window.__w.ok++, () => window.__w.no++); if (how > 0.3) { G.player.pos.x = x; G.player.pos.z = z; } if (how > 0.9) W.retry(); if (how > 0.8 && how < 0.87) window.__tw.ui._setQuality(how < 0.83 ? 'mid' : 'low'); if (how < 0.1) W.forget(x, z); }, [x, z, how]);
      await pg.waitForTimeout(100 + R() * 1400);
    }
    await pg.evaluate(() => { const G = window.__tw; G.ui._setQuality('low'); G.player.pos.x = 0; G.player.pos.z = 0; });
    await pg.waitForTimeout(1500); const t = await H.settle(150000, 4), s = await see();
    check(t !== null && s.miss === 0 && s.far === 0 && s.cells === s.groups && s.decks === s.decks2 && !s.nan && s.wait === 0, 'round ' + round + ': at rest again with every cell that belongs there', Object.assign(s, { t }));
    if (s.builder !== null) check(Math.abs(s.builder - s.cells) <= 0, 'round ' + round + ': the builder counts the same cells', [s.builder, s.cells]);
  }
  await pg.waitForTimeout(32000); const e = await see(); check(e.cells <= a0.cells + 6 && e.geos <= e.all && e.all <= a0.all * 1.25 + 10, 'nothing left behind once the last places are given up', [a0, e]);
  check(!H.log.errors.length && !H.log.warns.length && (e.restarts || 0) === 0, 'no errors, no warnings', [H.log.errors, H.log.warns]);
  console.log('== stress ' + pass + ' PASS ' + fail + ' FAIL'); await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', e.message); process.exit(1); });
