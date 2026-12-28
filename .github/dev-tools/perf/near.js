// A cell is built again beside the player: are its railings, treads and wall fittings in every picture?   node near.js <root dir under perfab> <place> [low|mid]
//   → for up to eight cells within reach of the details: in each of the 12 frames after the swap the triangles of the near part that are drawn (0 = they are missing)
const { open, sleep, PL } = require('./lib.js'), [root, place, q = 'mid'] = process.argv.slice(2);
(async () => {
  const { pg, errs, end } = await open(root, PL[place], q, { extra: '&plateau=0' });
  const out = await pg.evaluate(async () => {
    const G = window.__tw, W = G.world, P = G.player.pos, R = G.config.q.detail || 70, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), res = [];
    const near = (c) => { let n = 0; for (const m of c.meshes || []) { const u = m.userData; if (!u.near || !c.group.visible) continue; const r = m.geometry.drawRange, all = m.geometry.index.count; if (m.visible) n += Math.max(0, Math.min(all, r.start + r.count) - u.near); for (const p of u.pieces || []) if (p.visible && p.geometry.drawRange.start >= u.near) n += p.geometry.drawRange.count; } return n / 3; };
    const kind = (c) => (c.decks.some((d) => d.stair || d.path) ? 'footbridge ' : '') + (c.barriers.some((f) => f.top) ? 'wall ' : '') + (c.meshes.some((m) => m.name === 'roads' && m.userData.near) ? '(fittings with the streets) ' : '');
    G.player.update = () => {}; G.followCam.update = () => {};
    const L = [...W.cells.values()].filter((c) => (c.meshes || []).some((m) => m.userData.near)).map((c) => { let b = null, bd = 1e9; const put = (x, z) => { const d = Math.hypot(x - P.x, z - P.z); if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && d < bd) { bd = d; b = [x, z]; } }; for (const d of c.decks) if (d.pts && (d.stair || d.path)) put(d.pts[0], d.pts[1]); for (const f of c.barriers) if (f.top) put(f.pts[0], f.pts[1]); return [c.key, b, bd]; }).filter((e) => e[1]).sort((a, b) => a[2] - b[2]).slice(0, 8);
    const render = G.renderer.render; let watch = 0, frames = null, was = null;
    G.renderer.render = function (...a) { const r = render.apply(this, a); if (watch) { const c = W.cells.get(watch); if (c && c !== was && frames.length < 12) frames.push(Math.round(near(c))); } return r; };
    for (const [key, at] of L) {
      P.x = at[0]; P.z = at[1]; G.player.groundY = W.terrainY(at[0], at[1]); G.camera.position.set(at[0], W.terrainY(at[0], at[1]) + 2.6, at[1]); await sleep(900);
      for (let k = 0; k < 40 && W.status.loading; k++) await sleep(100);
      was = W.cells.get(key); if (!was || !was.meshes) continue; const before = Math.round(near(was)), swaps = W.terrainStats.rebuilds; frames = []; watch = key; W.link.post({ type: 'gone', list: [key, was.id] });
      for (let k = 0; k < 100 && frames.length < 12; k++) await sleep(60);
      watch = 0; res.push({ cell: key, what: kind(W.cells.get(key)), before, frames, swaps: W.terrainStats.rebuilds - swaps });
    }
    return res;
  });
  let none = 0, all = 0; for (const r of out) { console.log(r.what || 'other', '| before', r.before, '| frames after the swap', r.frames.join(' '), '| swaps', r.swaps); if (r.before) { all++; if (r.frames.some((n) => n === 0)) none++; } }
  console.log(root, place, q, 'errors', errs.length, errs.slice(0, 2), 'cells', all, 'with a picture without their near part', none); await end();
})().catch((e) => { console.error(e); process.exit(1); });
