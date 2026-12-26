// node look.js <job.json | inline JSON> : boots the game at each place, waits until it has settled, writes numbers and pictures
//   job: { out: folder, q: 'mid', mobile: false, places: [{ name, lat, lon, views: [[x, y, z, tx, ty, tz] | { rel: [dx, dy, dz, tdx, tdy, tdz] }], eval: "js" }] }
//   ROOT = checkout to serve. Results: one line of JSON per place in <out>/<tag>.ndjson (tag = job.tag)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const arg = process.argv[2], job = JSON.parse(fs.existsSync(arg) ? fs.readFileSync(arg, 'utf8') : arg), out = job.out || '/tmp/claude-0/s/543019230490/scratchpad/ss/out', tag = job.tag || 'look';
  fs.mkdirSync(out, { recursive: true });
  for (const pl of job.places) {
    const H = await G.start({ mobile: !!job.mobile, dpr: 1 }), t0 = Date.now(), rec = { name: pl.name, tag, root: process.env.ROOT || '' };
    try {
      await H.boot(`autostart=1&nosave=1&q=${job.q || 'mid'}${job.extra || ''}&lat=${pl.lat}&lon=${pl.lon}`, 400000); rec.bootS = Math.round((Date.now() - t0) / 100) / 10;
      await H.page.waitForTimeout(2000); rec.settleS = await H.settle(job.settle || 200000, job.quiet || 5);
      const st = await H.stat(); Object.assign(rec, { calls: st.calls, tris: st.tris, geos: st.geos, cells: st.cells, pos: st.pos, pl: st.pl ? { tris: st.pl.tris, dc: st.pl.dc } : null });
      rec.el = await H.page.evaluate(() => { const G = window.__tw; let t = 0, n = 0, d = 0, dn = 0; for (const c of G.world.cells.values()) for (const m of (c.meshes || [])) { if (m.name === 'elevated') { t += m.geometry.index.count / 3; n++; if (m.userData.near) { d += (m.geometry.index.count - m.userData.near) / 3; dn++; } } } const S = G.structures; return { tris: t, meshes: n, detail: d, dmeshes: dn, lm: S ? Object.assign({}, S.stats) : null }; });
      if (job.still) { await H.page.evaluate(() => { const G = window.__tw; if (G.traffic && G.traffic.group) G.traffic.group.visible = false; }); await H.page.waitForTimeout(400); const s3 = await H.stat(); rec.stillCalls = s3.calls; rec.stillTris = s3.tris; }      // (cars, people and trains come and go: left out, the numbers of two runs can be compared)
      if (job.turn) {            // draw calls and triangles in eight directions from where the walker stands: the largest
        await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer); window.__R = f; G.renderer.render = (s, cam) => { const a = window.__A; if (cam === c && a !== undefined && a !== null) { c.lookAt(c.position.x + Math.sin(a) * 50, c.position.y - 1, c.position.z - Math.cos(a) * 50); c.updateMatrixWorld(true); } f(s, cam); }; });
        rec.turn = [];
        for (let k = 0; k < 8; k++) { await H.page.evaluate((a) => { window.__A = a; }, k * Math.PI / 4); await H.page.waitForTimeout(job.turnWait || 900); const s2 = await H.stat(); rec.turn.push([s2.calls, s2.tris]); if (job.share) { const q = await H.page.evaluate(async () => { const G = window.__tw, S = G.structures, w = (n) => new Promise((r) => { let k = 0; const f = () => (++k > n ? r() : requestAnimationFrame(f)); f(); }), I = () => [G.renderer.info.render.calls, G.renderer.info.render.triangles]; let lm = 0, a = null; if (S) { for (const m of S.group.children) if (m.visible) lm++; S.group.visible = false; await w(4); a = I(); S.group.visible = true; } else a = I(); let el = 0; for (const c of G.world.cells.values()) for (const m of (c.meshes || [])) if (m.name === 'elevated') { m.visible = false; el++; } await w(4); const b = I(); for (const c of G.world.cells.values()) for (const m of (c.meshes || [])) if (m.name === 'elevated') m.visible = true; await w(4); return { lmShown: lm, noLm: a, noEl: b, el }; }); (rec.share = rec.share || []).push(q); } }
        await H.page.evaluate(() => { window.__A = null; window.__tw.renderer.render = window.__R; });
        rec.maxCalls = Math.max(...rec.turn.map((t) => t[0])); rec.maxTris = Math.max(...rec.turn.map((t) => t[1]));
      }
      if (pl.eval) rec.eval = await H.page.evaluate(pl.eval);
      if (pl.views && pl.views.length) {
        await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer), set = () => { const v = window.__V; if (v) { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(true); } return v; };
          G.renderer.render = (s, cam) => { if (cam === c) set(); f(s, cam); };
          if (G.structures) { const u = G.structures.update.bind(G.structures); G.structures.update = (dt, x, z) => { const v = set(); return v ? u(dt, v[0], v[2]) : u(dt, x, z); }; } });
        rec.views = [];
        for (let k = 0; k < pl.views.length; k++) {
          let v = pl.views[k]; if (v.at) { const g = await H.page.evaluate(([x, z]) => { const w = window.__tw.world; return w.terrainY ? w.terrainY(x, z) : w.groundY(x, z); }, [v.at[0], v.at[1]]); v = [v.at[0] + v.at[2], g + v.at[3], v.at[1] + v.at[4], v.at[0], g + v.at[5], v.at[1]]; } else if (v.to) { const p = await H.page.evaluate(() => { const G = window.__tw, p = G.player.pos; return [p.x, G.world.groundY(p.x, p.z), p.z]; }); v = [p[0] + (v.off ? v.off[0] : 0), p[1] + 1.6 + (v.off ? v.off[1] : 0), p[2] + (v.off ? v.off[2] : 0), v.to[0], v.to[1], v.to[2]]; } else if (v.rel) { const p = await H.page.evaluate(() => { const p = window.__tw.player.pos; return [p.x, p.y, p.z]; }); v = [p[0] + v.rel[0], p[1] + v.rel[1], p[2] + v.rel[2], p[0] + v.rel[3], p[1] + v.rel[4], p[2] + v.rel[5]]; }
          await H.page.evaluate((v) => { window.__V = v; }, v); await H.page.waitForTimeout(pl.wait || 1800);
          const s2 = await H.stat(), f = `${out}/${tag}_${pl.name}_${k}.png`; await H.page.screenshot({ path: f, timeout: 120000 }); rec.views.push({ f, calls: s2.calls, tris: s2.tris });
        }
      }
      rec.errors = H.errs().length; rec.err0 = H.errs().slice(0, 3); rec.warns = H.log.warns.slice(0, 3);
    } catch (e) { rec.failed = String(e.stack || e).slice(0, 400); rec.errors = H.errs().length; rec.err0 = H.errs().slice(0, 3); }
    fs.appendFileSync(`${out}/${tag}.ndjson`, JSON.stringify(rec) + '\n'); console.log(JSON.stringify(rec));
    await H.close();
  }
  process.exit(0);
})().catch((e) => { console.log('FAILED', e.stack); process.exit(1); });
