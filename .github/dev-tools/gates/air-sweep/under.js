// A walk along the streets that pass through opened real models: ROOT=<checkout> node under.js <points.json> <name,name…> [walks per place]
// The player is put on the street 5 m before the model and runs with the keys of the game to 5 m behind it. Right is: he arrives (within 2.5 m), had the model over him on the way,
// and stayed on the ground of the street (no jump of the floor of more than 0.6 m between two looks). One line per walk.
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [pf, names, count = '2'] = process.argv.slice(2), PP = JSON.parse(fs.readFileSync(pf));
(async () => {
  for (const name of names.split(',')) {
    const P = PP.find((p) => p.name === name || p.id === name); if (!P) { console.log('no', name); continue; }
    const H = await start({ mobile: true }), pg = H.page;
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=${P.lat}&lon=${P.lon}`, 200000); await H.settle(150000, 6);
      const rows = await pg.evaluate((count) => {
        const G = window.__tw, PL = G.plateau, W = G.world, out = [], c0 = G.player.pos;
        const S = []; for (const c of W.cells.values()) for (const r of c.roads) if (!r.tunnel && !['rail', 'transit', 'motorway'].includes(r.cls) && r.sub !== 'platform' && !(r.on && Array.from(r.on).some(Boolean))) S.push(r);
        for (const t of PL._shown) if (t.cut) for (const [i, C] of t.cut) {
          if (!C.cells || !C.cells.length) continue;
          const h = t.hm, mine = new Set(C.cells), on = (x, z) => mine.has(Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res));
          let best = null;
          for (const r of S) {
            const q = r.pts, L = []; for (let k = 0; k + 3 < q.length; k += 2) { const l = Math.hypot(q[k + 2] - q[k], q[k + 3] - q[k + 1]), m = Math.max(1, Math.round(l)); for (let j = 0; j < m; j++) L.push([q[k] + (q[k + 2] - q[k]) * j / m, q[k + 1] + (q[k + 3] - q[k + 1]) * j / m]); } L.push([q[q.length - 2], q[q.length - 1]]);
            for (let a = 0; a < L.length; a++) if (on(L[a][0], L[a][1])) { let b = a; while (b + 1 < L.length && on(L[b + 1][0], L[b + 1][1])) b++; const s = a - 5, e = b + 5; if (b - a >= 6 && b - a < 60 && s >= 0 && e < L.length) { const A = L[s], B = L[e], d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let w = 0; for (let k = s; k <= e; k++) w = Math.max(w, Math.abs((L[k][0] - A[0]) * (B[1] - A[1]) - (L[k][1] - A[1]) * (B[0] - A[0])) / d); if (w < 1.2 && (!best || b - a > best.len)) best = { model: t.key + '#' + i, cv: t.cv[i], len: b - a, s: A, e: B, cls: r.cls, w: r.width }; } a = b; }
          }
          if (best && Math.hypot(best.s[0] - c0.x, best.s[1] - c0.z) < 280 && W.isReadyAt(best.s[0], best.s[1])) out.push(best);
        }
        return out.sort((a, b) => b.len - a.len).slice(0, count);
      }, +count);
      if (!rows.length) console.log(JSON.stringify({ name, none: true }));
      for (const r of rows) {
        const [sx, sz] = r.s, [ax, az] = r.e, hdg = Math.atan2(ax - sx, -(az - sz));
        await pg.evaluate(([x, z, h]) => { const G = window.__tw; G.player.teleport(x, z, h); G.followCam.yaw = h; G.followCam.snap(); window.__p = []; window.__r = setInterval(() => { const p = G.player.pos; window.__p.push([p.x, p.z, G.player.groundY, G.plateau._shown.some((t) => { const h = t.hm; if (!t.open || p.x < h.x0 || p.x >= h.x1 || p.z < h.z0 || p.z >= h.z1) return false; return (t.open[Math.floor((p.z - h.z0) / h.res) * h.nx + Math.floor((p.x - h.x0) / h.res)] & 127) > 0; })]); }, 100); }, [sx, sz, hdg]);
        await pg.waitForTimeout(400); await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW');
        for (let t0 = Date.now(), last = [sx, sz], still = 0; Date.now() - t0 < 60000;) { await pg.waitForTimeout(200); const p = await pg.evaluate(() => { const q = window.__tw.player.pos; return [q.x, q.z]; }); if (Math.hypot(p[0] - ax, p[1] - az) < 1.5) break; if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.05) { if (++still >= 10) break; } else still = 0; last = p; }
        await pg.keyboard.up('KeyW'); await pg.keyboard.up('ShiftLeft');
        const q = await pg.evaluate(() => { clearInterval(window.__r); return window.__p; }), end = q[q.length - 1], left = Math.hypot(end[0] - ax, end[1] - az); let jump = 0; for (let k = 5; k < q.length; k++) jump = Math.max(jump, Math.abs(q[k][2] - q[k - 1][2]));
        console.log(JSON.stringify({ name, model: r.model, cv: r.cv, street: r.cls + ' ' + (r.w || 0).toFixed(1), through: r.len, arrived: left < 2.5, left: +left.toFixed(1), at: [Math.round(end[0]), Math.round(end[1])], under: +(q.filter((p) => p[3]).length / q.length).toFixed(2), jump: +jump.toFixed(2) }));
      }
      console.log(JSON.stringify({ name, errors: H.log.errors.length }));
    } catch (e) { console.log(name, 'FATAL', e.message.slice(0, 200)); }
    await H.close();
  }
  process.exit(0);
})();
