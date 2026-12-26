// What the main thread knows and draws of the map around a place, as numbers. usage: ROOT=… node dump.js <out.json> lat lon [query]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [out, lat, lon, q = 'plateau=0'] = process.argv.slice(2);
// ORDER=<dir>: the cells are built in the order written down there (roots made by mkorder.py)
const ORD = process.env.ORDER ? JSON.parse(fs.readFileSync(process.env.ORDER + '/' + out.replace(/.*\//, ''))).ord : null;
(async () => {
  const H = await start({ mobile: true, viewport: { width: 195, height: 422 }, init: ORD ? 'window.__ORD=' + JSON.stringify(ORD) : undefined });
  await H.boot(`autostart=1&nosave=1&q=mid&${q}&lat=${lat}&lon=${lon}`, 240000);
  const settle = await H.settle(240000, 6);
  const D = await H.page.evaluate(async ([la, lo]) => {
    const G = window.__tw, W = G.world; G.paused = true;
    const geo = await import('./js/geo.js?' + window.VQ), p = geo.lonLatToWorld(+lo, +la);
    const fnv = (h, a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return h >>> 0; };
    const o = { cells: {}, n: 0, at: [p.x, p.z] };
    o.pos = {};
    for (const c of W.cells.values()) {
      { const m = c.meshes.find((m) => m.name === 'elevated'); if (m) o.pos[c.gx + ',' + c.gy] = Array.from(m.geometry.attributes.position.array, (v) => Math.round(v * 1e5) / 1e5); }
      const r = o.cells[c.gx + ',' + c.gy] = { q: c.terrainQuality, b: c.buildings.length, d: c.decks.length, f: c.barriers.length, col: c.columns.length, w: c.water.length, roads: c.roads.length, m: {} };
      for (const m of c.meshes) { const g = m.geometry, x = { order: m.renderOrder, rs: m.receiveShadow, cs: m.castShadow };
        for (const k of Object.keys(g.attributes).sort()) { x[k] = [g.attributes[k].count, fnv(2166136261, g.attributes[k].array)]; o.n += g.attributes[k].array.length; }
        x.index = [g.index.count, fnv(2166136261, g.index.array)]; o.n += g.index.count; r.m[m.name] = x; }
      if (c.cutMat) r.mask = fnv(2166136261, c.cutMat.cut.tex.value.image.data);
    }
    const S = (n, f) => { const a = new Float64Array(n); f(a); return Array.from(a); }, N = 121, st = 3, X = (i) => p.x + (i - 60) * st, Z = (j) => p.z + (j - 60) * st;
    for (const k of ['terrainY', 'floorY', 'groundY']) o[k] = S(N * N, (a) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) a[j * N + i] = W[k](X(i), Z(j)); });
    let s = 12345; const R = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    o.collide = []; o.misc = [];
    for (let i = 0; i < 6000; i++) { const x = p.x + (R() - 0.5) * 340, z = p.z + (R() - 0.5) * 340, y = W.groundY(x, z), low = i % 3 === 0 ? y - 5 : y, c = W.collide(x, z, 0.35, low);
      o.collide.push(c.x, c.z, c.stop ? 1 : 0); o.misc.push(W.isBlocked(x, z, 0.35, true, low) ? 1 : 0, W.isWater(x, z) ? 1 : 0, W.roofY(x, z, low) === Infinity ? 1e9 : W.roofY(x, z, low), W.isAstray(x, z, low) ? 1 : 0, W.floorY(x, z, low), W.bridgeOver(x, z, 3) ? 1 : 0); }
    const T = W.townAt(p.x, p.z); o.town = T && (T.name || T);
    // what stands along the streets
    o.ord = window.__ordlog; o.left = window.__ORD ? window.__ORD.length : 0; let ni = 0; G.scene.traverse((m) => { if (m.isInstancedMesh && !/car|walker|train/i.test(m.name)) ni += m.count; }); o.inst = ni;
    return o;
  }, [lat, lon]);
  D.errors = H.log.errors; D.warns = H.log.warns; D.settle = settle;
  fs.writeFileSync(out, JSON.stringify(D)); console.log(out.replace(/.*\//, ''), 'cells', Object.keys(D.cells).length, 'values', D.n, 'errors', D.errors.length, 'warnings', D.warns.length, 'settle', settle, 'left', D.left);
  await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', out, e.message.slice(0, 300)); process.exit(1); });
