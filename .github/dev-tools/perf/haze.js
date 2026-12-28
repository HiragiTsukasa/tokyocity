// Is anything missing where js/structures.js leaves pieces of streets and viaducts out beyond the haze? The same view is drawn with its rule, with every piece, and with its rule again.
//   node haze.js <root dir under perfab> <place> <low|mid> [views from each spot 12] [bare]      → per spot: pixels that differ (rule/all, rule/rule), and what the rule of the round before (all below 28 m) would have changed
// bare: without houses, trees and models, so that everything stands free against sky, skyline and water (more than can ever be seen in the game).
// Spots: streets, raised footways and high decks around the place, those with the most left out in view first. The cars stand still, nothing moves between the pictures.
const { open, settle, sleep, PL } = require('./lib.js'), [root, place, q, turns = '12', bare] = process.argv.slice(2);
(async () => {
  const t0 = Date.now(), { pg, errs, end } = await open(root, PL[place], q, { extra: '&plateau=0' });
  const spots = await pg.evaluate((turns) => {
    const G = window.__tw, W = G.world, P = G.player.pos, out = []; G.renderer.shadowMap.autoUpdate = false; let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, near = (x, z) => Math.hypot(x - P.x, z - P.z) < 170;
    for (const k of ['traffic', 'player', 'followCam', 'props']) { const u = G[k].update; G[k].update = () => {}; }
    const L = { street: [], foot: [], high: [] };
    for (const c of W.cells.values()) {
      for (const r of c.roads) if (!r.tunnel && !r.bridge && r.cls !== 'rail' && r.cls !== 'transit') for (let k = 0; k + 1 < r.pts.length; k += 2) if (near(r.pts[k], r.pts[k + 1])) L.street.push([r.pts[k], r.pts[k + 1], W.terrainY(r.pts[k], r.pts[k + 1]) + (rnd() < 0.5 ? 1.7 : 2.6)]);
      for (const d of c.decks) if (d.pts && d.ey && !d.low) for (let k = 0; k * 2 + 1 < d.pts.length; k++) { const x = d.pts[k * 2], z = d.pts[k * 2 + 1], h = d.ey[k] - W.terrainY(x, z); if (near(x, z) && h > 3.5) L[d.rail || d.motor || h > 9 ? 'high' : 'foot'].push([x, z, d.ey[k] + (d.motor || d.rail ? 2.6 : 1.7)]); }
    }
    // (what would be left out there, straight from the rule)
    const F = G.scene.fog, sc = (x, z, y) => { let n = 0; for (const c of W.cells.values()) for (const p of c.pieces || []) if (p.top <= F.color.g + 28 && Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1)) > F.far) n += p.mesh.geometry.drawRange.count; return n; };
    for (const [k, n] of [['street', 4], ['foot', 3], ['high', 4]]) { const l = []; for (let i = 0; i < 60 && L[k].length; i++) { const v = L[k][Math.floor(rnd() * L[k].length)]; if (v[2] === v[2]) l.push([k, ...v, sc(...v)]); } l.sort((a, b) => b[4] - a[4]); for (const v of l) if (out.filter((o) => o[0] === k).length < n && !out.some((o) => o[0] === k && Math.hypot(o[1] - v[1], o[2] - v[2]) < 25)) out.push(v); }
    return out;
  }, +turns);
  console.log(root, place, q, 'settled', ((Date.now() - t0) / 1000).toFixed(0) + ' s, spots', spots.length, 'errors', errs.length, errs.slice(0, 2));
  const all = { views: 0, rule: 0, again: 0, round: 0, max: 0 };
  for (const v of spots) {
    if (Date.now() - t0 > 205000) { console.log('(time is up)'); break; }
    await pg.evaluate((v) => { const G = window.__tw, c = G.camera; G.player.pos.x = v[1]; G.player.pos.z = v[2]; G.player.groundY = G.world.terrainY(v[1], v[2]); if (G.player.object3D) G.player.object3D.visible = false; c.position.set(v[1], v[3], v[2]); c.rotation.order = 'YXZ'; c.updateMatrixWorld(); }, v);
    await sleep(1200); await settle(pg, 8000, 700);
    const r = await pg.evaluate(({ v, turns, bare }) => {
      const G = window.__tw, S = G.structures, W = G.world, c = G.camera, R = G.renderer, gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, F = G.scene.fog, rule = S._beyond, o = { views: 0, rule: 0, again: 0, round: 0, max: 0, out: 0, worst: null, far: 0 };
      for (const e of S.items.values()) if (e.mesh && e.mesh.visible && Math.hypot(e.item.x - c.position.x, e.item.z - c.position.z) + e.item.r > F.far) o.far++;
      if (bare) { G.scene.traverse((m) => { if ((m.isMesh || m.isSprite) && (m.name === 'buildings' || m.isInstancedMesh)) m.visible = false; }); }
      const px = () => { R.render(G.scene, c); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; }, cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { n++; if (d > cmp.max) cmp.max = d; } } return n; };
      const each = (f) => { for (const k of W.cells.values()) for (const p of k.pieces || []) f(p); };
      for (let i = 0; i < turns; i++) { c.rotation.set((i % 3 - 1) * 0.06, i / turns * Math.PI * 2, 0); c.updateMatrixWorld(); o.views++;
        const a = px(); let gone = 0; each((p) => { if (!p.mesh.visible) gone += p.mesh.geometry.drawRange.count / 3; }); o.out = gone; const mx = cmp.max = 0;
        S._beyond = () => each((p) => { p.mesh.visible = true; }); const b = px(); const n = cmp(a, b); if (n && (!o.worst || n > o.worst[0])) o.worst = [n, i, cmp.max]; o.rule += n; o.max = Math.max(o.max, cmp.max);
        S._beyond = () => each((p) => { p.mesh.visible = p.top > F.color.g + 28 || Math.hypot(Math.max(p.x0 - c.position.x, 0, c.position.x - p.x1), Math.max(p.z0 - c.position.z, 0, c.position.z - p.z1)) < F.far + 6; }); o.round += cmp(px(), b);
        S._beyond = rule; o.again += cmp(px(), a); }
      delete S._beyond; return o; }, { v, turns: +turns, bare: !!bare });
    for (const k in all) all[k] = k === 'max' ? Math.max(all.max, r.max) : all[k] + r[k];
    console.log(v[0].padEnd(6), v.slice(1, 4).map((n) => n.toFixed(0)).join(' '), 'left out', Math.round(r.out / 100) / 10 + 'k triangles, bridges beyond the haze', r.far, '| different: rule', r.rule, 'max', r.max, 'again', r.again, 'round', r.round, r.worst || '');
  }
  console.log('ALL', root, place, q, bare || '', JSON.stringify(all)); await end();
})().catch((e) => { console.error(e); process.exit(1); });
