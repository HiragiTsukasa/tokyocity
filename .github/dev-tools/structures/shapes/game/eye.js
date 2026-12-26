// node eye.js <job.json> : like look.js, but the cameras are found in the running game: places from which the target is really seen
//   job: { tag, q, out, places: [{ name, lat, lon, t: { x, z, y, dx, dz, hw, g }, extra: [[x,y,z,tx,ty,tz] …] }] }   (t from mk2.mjs)
//   views made per place: eye (best free place 14–45 m beside, 1.6 m above the ground), eye2 (best on the other side), below (under the
//   deck, looking along it), beside (55–70 m beside, 9 m up, free line), above (55 m up). ROOT = checkout to serve.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const FIND = async (t) => {
  const G = window.__tw, THREE = await import('/lib/three.module.min.js'), W = G.world, rc = new THREE.Raycaster(), objs = [];
  G.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry && o.geometry.index && !/sky|cloud|sun|star|moon/i.test(o.name || '') && !(o.material && o.material.depthWrite === false)) objs.push(o); });
  const seen = (from, to, slack) => { const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]), L = d.length(); d.normalize(); rc.set(new THREE.Vector3(from[0], from[1], from[2]), d); rc.far = L; const h = rc.intersectObjects(objs, false); for (const x of h) { if (x.distance < 0.4) continue; return x.distance >= L - slack ? 1 : x.distance / L; } return 1; };
  const rx = -t.dz, rz = t.dx, P = (s, o) => [t.x + t.dx * s + rx * o, t.z + t.dz * s + rz * o], gy = (x, z) => W.groundY(x, z);
  const inside = (x, z) => { try { if (W.inFootprint && W.inFootprint(x, z, 0.8)) return true; const p = G.plateau; if (p && p.enabled && p.heightAt && p.heightAt(x, z) >= 0) return true; } catch (e) { /* no */ } return false; };
  const tgt = [[t.x, (t.g + t.y) / 2 + 0.5, t.z], [t.x + t.dx * 8, t.y - 1.2, t.z + t.dz * 8], [t.x - t.dx * 8, t.y - 1.2, t.z - t.dz * 8]];
  const out = { views: [], notes: [] };
  const best = (side, dmin, dmax, up) => {
    let b = null;
    for (let d = dmin; d <= dmax; d += 3) for (let s = -40; s <= 40; s += 5) {
      const [x, z] = P(s, side * (t.hw + d)); if (inside(x, z)) continue;
      const y = gy(x, z); if (!isFinite(y) || Math.abs(y - t.g) > 6 && up < 5) continue;
      const c = [x, y + up, z]; let v = 0; for (const q of tgt) v += seen(c, q, t.hw + 2.5);
      const sc = v / tgt.length - Math.abs(d - (dmin + dmax) / 2.2) * 0.004 - Math.abs(Math.abs(s) - 14) * 0.003;
      if (!b || sc > b.sc) b = { c, sc, v: v / tgt.length, d, s };
    }
    return b;
  };
  for (const side of [1, -1]) { const b = best(side, 14, 44, 1.6); if (b) { out.views.push([...b.c, t.x + t.dx * 4 * Math.sign(-b.s || 1), (t.g + t.y) / 2 + 0.8, t.z + t.dz * 4 * Math.sign(-b.s || 1)]); out.notes.push('eye side ' + side + ' seen ' + b.v.toFixed(2) + ' d ' + b.d + ' s ' + b.s); } else out.notes.push('eye side ' + side + ' none'); }
  { const [x, z] = P(-7, t.hw * 0.25), y = gy(x, z); out.views.push([x, y + 1.6, z, t.x + t.dx * 16 - rx * t.hw * 0.2, t.y - 1.4, t.z + t.dz * 16 - rz * t.hw * 0.2]); }
  { let b = null; for (const side of [1, -1]) { const c = best(side, 52, 70, 9); if (c && (!b || c.sc > b.sc)) b = c; } if (b) { out.views.push([...b.c, t.x, t.y - 2, t.z]); out.notes.push('beside seen ' + b.v.toFixed(2)); } else { const [x, z] = P(-25, t.hw + 60); out.views.push([x, t.y + 7, z, t.x, t.y - 2, t.z]); } }
  { const [x, z] = P(-45, t.hw + 40); out.views.push([x, t.y + 55, z, t.x, t.y, t.z]); }
  return out;
};
(async () => {
  const arg = process.argv[2], job = JSON.parse(fs.existsSync(arg) ? fs.readFileSync(arg, 'utf8') : arg), out = job.out || '/tmp/claude-0/s/543019230490/scratchpad/ss/out2', tag = job.tag || 'eye';
  fs.mkdirSync(out, { recursive: true });
  for (const pl of job.places) {
    const H = await G.start({ mobile: !!job.mobile, dpr: 1 }), t0 = Date.now(), rec = { name: pl.name, tag, root: process.env.ROOT || '' };
    try {
      await H.boot(`autostart=1&nosave=1&q=${job.q || 'mid'}${job.extra || ''}&lat=${pl.lat}&lon=${pl.lon}`, 400000); rec.bootS = Math.round((Date.now() - t0) / 100) / 10;
      await H.page.waitForTimeout(2000); rec.settleS = await H.settle(job.settle || 200000, job.quiet || 5);
      const st = await H.stat(); Object.assign(rec, { calls: st.calls, tris: st.tris, cells: st.cells });
      let views = (pl.extra || []).slice();
      if (pl.rel) views = await H.page.evaluate((V) => { const w = window.__tw.world; return V.map((v) => [v[0], v[1] + w.terrainY(v[0], v[2]), v[2], v[3], v[4] + w.terrainY(v[3], v[5]), v[5]]); }, views);      // (heights over the ground)
      if (pl.t) { const f = await H.page.evaluate(FIND, pl.t); rec.notes = f.notes; views = f.views.concat(views); }
      if (pl.eval) rec.eval = await H.page.evaluate(pl.eval);
      if (pl.auto) {      // (auto: an expression that lists things { x, z, g, ux, uz } in the running game; each of the first autoN is seen from above beside it and from the ground)
        const L = await H.page.evaluate(pl.auto); rec.auto = L;
        for (const b of L.slice(0, pl.autoN || 4)) views.push([b.x - b.uz * 24, b.g + 20, b.z + b.ux * 24, b.x, b.g + 3, b.z], [b.x + b.uz * 13 + b.ux * 6, b.g + 1.6, b.z - b.ux * 13 + b.uz * 6, b.x, b.g + 4, b.z]);
      }
      await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer), set = () => { const v = window.__V; if (v) { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(true); } return v; };
        G.renderer.render = (s, cam) => { if (cam === c) set(); f(s, cam); };
        if (G.player && G.player.group) G.player.group.visible = false; else if (G.player && G.player.mesh) G.player.mesh.visible = false;
        if (G.structures) { const u = G.structures.update.bind(G.structures); G.structures.update = (dt, x, z) => { const v = set(); return v ? u(dt, v[0], v[2]) : u(dt, x, z); }; } });
      rec.views = [];
      for (let k = 0; k < views.length; k++) {
        await H.page.evaluate((v) => { window.__V = v; }, views[k]); await H.page.waitForTimeout(pl.wait || 1600);
        const s2 = await H.stat(), f = `${out}/${tag}_${pl.name}_${k}.png`; await H.page.screenshot({ path: f, timeout: 120000 }); rec.views.push({ f, v: views[k].map((n) => +n.toFixed(1)), calls: s2.calls, tris: s2.tris });
      }
      rec.errors = H.errs().length; rec.err0 = H.errs().slice(0, 3); rec.warns = H.log.warns.slice(0, 3);
    } catch (e) { rec.failed = String(e.stack || e).slice(0, 400); rec.errors = H.errs().length; rec.err0 = H.errs().slice(0, 3); }
    fs.appendFileSync(`${out}/${tag}.ndjson`, JSON.stringify(rec) + '\n'); console.log(JSON.stringify(rec));
    await H.close();
  }
  process.exit(0);
})().catch((e) => { console.log('FAILED', e.stack); process.exit(1); });
