// what stops the player on the real page: node probe.js x,z,y …  (tries 16 directions, 0.25 m)
const G0 = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => { const P = process.argv.slice(2).map((s) => s.split(',').map(Number)); const g = await import(process.env.ROOT + '/js/geo.js'); const ll = (p) => { const w = g.worldToLonLat(p[0], p[1]); return w; };
  const H = await G0.start({ mobile: true, dpr: 1 }); const a = ll(P[0]); await H.boot(`autostart=1&nosave=1&q=low&plateau=1&lite=0&lat=${a.lat}&lon=${a.lon}`, 400000);
  for (const p of P) { await H.page.evaluate((p) => { window.__tw.player.teleport(p[0], p[1], 0, p[2]); }, p); await H.settle(240000, 4);
    console.log(p.join(','), JSON.stringify(await H.page.evaluate((p) => { const W = window.__tw.world, [x, z, y] = p, R = {}; const add = (k, v) => { (R[k] = R[k] || []).push(v); };
      for (let i = 0; i < 16; i++) { const X = x + Math.cos(i * Math.PI / 8) * 0.5, Z = z + Math.sin(i * Math.PI / 8) * 0.5; if (W._fencePush(X, Z, 0.35, y)) add('fence', i); if (W._columnPush(X, Z, 0.35, y, true)) add('column', i); if (W._walls.size && W._wallPush(X, Z, 0.35, true)) add('modelwall', i); if (W._solid && W._solid(X, Z)) add('solid', i); if (!W._aloft(X, Z, y)) add('notaloft', i); const k = W._keep(X, Z, y); if (k) add(k.stop ? 'keepstop' : 'keep', i);
        for (const c of W.cells.values()) for (const b of c.buildings) { if (b.pass || X < b._x0 - .4 || X > b._x1 + .4 || Z < b._z0 - .4 || Z > b._z1 + .4) continue; const r = W._probe(b, c.tileRect, X, Z); if ((r.inside || r.d < 0.35) && !(b.baseY + b.h < y - .3)) add('house ' + (b.guess ? 'guess ' : '') + (b.name || '') + ' ' + b.baseY.toFixed(1) + '+' + b.h.toFixed(1) + (b.min ? ' min' + b.min : ''), i); } } 
      R.floor = W.floorY(x, z, y).toFixed(1); for (const k in R) if (Array.isArray(R[k])) R[k] = R[k].length; return R; }, p))); }
  await H.close(); process.exit(0); })();
