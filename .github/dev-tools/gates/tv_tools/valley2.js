// what stands in the water: per real model (tile, building number) its box, the share of its roof area over water, its height above the water.  node valley.js <lat,lon> [radius]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [lat, lon] = process.argv[2].split(',').map(Number), R = +(process.argv[3] || 260);
(async () => {
  const H = await G.start({ mobile: true, dpr: 1 }), pg = H.page;
  await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(240000, 4);
  const r = await pg.evaluate((R) => {
    const G = window.__tw, W = G.world, P = G.plateau, p0 = G.player.pos, B = new Map();
    for (const t of P.tiles.values()) { if (!t.group || !t.meshes) continue;
      t.meshes.forEach((m, k) => { const g = m.geometry, p = g.attributes.position.array, ix = g.index ? g.index.array : null, bid = t.bids[k], n = ix ? ix.length : p.length / 3;
        for (let i = 0; i + 2 < n; i += 3) { const a = ix ? ix[i] : i, b = ix ? ix[i + 1] : i + 1, c = ix ? ix[i + 2] : i + 2, key = t.key + '#' + bid[a]; let o = B.get(key); if (!o) B.set(key, o = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9, roof: 0, wet: 0, tris: 0 });
          const ax = p[a * 3] + t.ox, ay = p[a * 3 + 1], az = p[a * 3 + 2] + t.oz, bx = p[b * 3] + t.ox, by = p[b * 3 + 1], bz = p[b * 3 + 2] + t.oz, cx = p[c * 3] + t.ox, cy = p[c * 3 + 1], cz = p[c * 3 + 2] + t.oz;
          o.x0 = Math.min(o.x0, ax, bx, cx); o.x1 = Math.max(o.x1, ax, bx, cx); o.z0 = Math.min(o.z0, az, bz, cz); o.z1 = Math.max(o.z1, az, bz, cz); o.y0 = Math.min(o.y0, ay, by, cy); o.y1 = Math.max(o.y1, ay, by, cy); o.tris++;
          const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az); if (ny > 0) { const s = ny / 2, mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3; o.roof += s; if (W._wetAt(mx, mz)) o.wet += s; } } }); }
    const out = []; for (const [k, o] of B) { const mx = (o.x0 + o.x1) / 2, mz = (o.z0 + o.z1) / 2; if (Math.hypot(mx - p0.x, mz - p0.z) > R || o.wet < 12) continue; out.push({ k, mid: [+mx.toFixed(1), +mz.toFixed(1)], size: [+(o.x1 - o.x0).toFixed(0), +(o.z1 - o.z0).toFixed(0)], y: [+o.y0.toFixed(1), +o.y1.toFixed(1)], roof: +o.roof.toFixed(0), wet: +o.wet.toFixed(0), tris: o.tris }); }
    return out.sort((a, b) => b.wet - a.wet);
  }, R);
  for (const o of r) console.log(JSON.stringify(o)); console.log('URL', await pg.evaluate((k) => { const t = window.__tw.plateau.tiles.get(k); return t && t.leaf.url; }, r[0] && r[0].k.split('#')[0])); await H.close(); process.exit(0);
})();
