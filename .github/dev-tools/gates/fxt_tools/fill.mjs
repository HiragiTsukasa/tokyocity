// water.fill, cut, seatDeck, deckAt on every cell of some map tiles: exceptions, NaN, side of the shores, heights
import { make, WT } from './hy.mjs';
import { surface } from './surf.mjs';
import { seatDeck, deckAt, FACE } from '/home/user/tokyocity/js/water.js';
const only = (process.argv[2] || '').split(',').filter(Boolean), K = 8, KN = 15;
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
const T = { cells: 0, wet: 0, exc: 0, nan: 0, side: 0, sideN: 0, low: 0, shorePts: 0, decks: 0, deckNan: 0, under: 0, underN: 0, quads: 0, quadFold: 0, steps: 0, maxStep: 0, msFill: 0, msDeck: 0, weirs: 0, rails: 0, deckOff: 0 };
const faces = {}, bad = [];
const list = WT.list.filter((p) => !only.length || only.includes(p.name));
for (const p of list) {
  const { t, H, at } = await make();
  const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    T.cells++;
    const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
    const cell = { x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1] };
    const run = (g) => { let a = performance.now(); for (;;) { const r = g.next(), b = performance.now(); if (b - a > T.maxStep) { T.maxStep = b - a; T.at = p.name + ' ' + cx + ',' + cy; } T.steps++; a = b; if (r.done) return r.value; } };
    try {
      const roads = ls(1), dis = new Set(); for (let i = 0; i < roads.length; i += 14) if (roads[i + 12] >= 0) dis.add(roads[i + 12]);
      let a = performance.now(); run(tw.prepare([...dis])); T.msDeck += performance.now() - a;
      a = performance.now(); run(tw.fill(cell, ls(3), ls(4))); T.msFill += performance.now() - a;
      if (!cell.opening && !dis.size) continue;
      const { lat } = surface(H, t, tile.tx * K + cx, tile.ty * K + cy);
      if (cell.opening) {
        T.wet++;
        for (const s of cell.opening.surf) for (const v of s.y) if (!(v > -20 && v < 2200)) { T.nan++; bad.push([p.name, cx, cy, 'surf', v]); break; }
        for (const q of cell.opening.quads) { T.quads++; for (const v of q.y) if (!(v > -20 && v < 2200)) T.nan++; const P = q.p; let ar = 0; for (let i = 0, j = 3; i < 4; j = i++) ar += P[j*2]*P[i*2+1]-P[i*2]*P[j*2+1]; const cr = (i, j, k) => (P[j*2]-P[i*2])*(P[k*2+1]-P[i*2+1])-(P[j*2+1]-P[i*2+1])*(P[k*2]-P[i*2]); const s = [cr(0,1,2),cr(1,2,3),cr(2,3,0),cr(3,0,1)].map(Math.sign); if (new Set(s.filter((x) => x)).size > 1) T.quadFold++; }
        for (const s of cell.shores) {
          faces[s.face] = (faces[s.face] || 0) + 1; if (s.rail) { T.rails++; }
          if (s.face === FACE.WEIR) T.weirs++;
          for (let k = 0; k < s.n; k++) { T.shorePts++; const x = s.p[k*2], z = s.p[k*2+1], y = lat.heightAt(x, z); if (!(s.lv[k] > -20)) T.nan++; if (s.face >= 0 && s.face !== FACE.POOL && x >= cell.x0 && x <= cell.x1 && z >= cell.z0 && z <= cell.z1 && y - s.lv[k] < 0.15) { T.low++; if (y - s.lv[k] < -0.3) bad.push([p.name, cx, cy, 'shore under water', x.toFixed(0), z.toFixed(0), y.toFixed(2), s.lv[k].toFixed(2)]); } }
          for (let k = 0; k + 1 < s.n; k++) { const ax = s.p[k*2], az = s.p[k*2+1], ex = s.p[k*2+2]-ax, ez = s.p[k*2+3]-az, l = Math.hypot(ex, ez); if (l < 0.6) continue; const mx = ax+ex/2, mz = az+ez/2, wx = mx - ez/l*0.12, wz = mz + ex/l*0.12, dx = mx + ez/l*0.12, dz = mz - ex/l*0.12;
            if (mx < cell.x0 + 0.3 || mx > cell.x1 - 0.3 || mz < cell.z0 + 0.3 || mz > cell.z1 - 0.3) continue;
            T.sideN++; const w = cell.water.some((r) => inR(r, wx, wz)), g = cell.water.some((r) => inR(r, dx, dz)); if (!w || g) { T.side++; if (bad.length < 40) bad.push([p.name, cx, cy, 'side', s.face, mx.toFixed(1), mz.toFixed(1), w, g]); } }
        }
      }
      for (let i = 0; i < roads.length; i += 14) {
        if (!(roads[i + 12] >= 0)) continue;
        const rec = { pts: d.coords.subarray(roads[i], roads[i] + roads[i + 1] * 2), di: roads[i + 12], s0: roads[i + 13] };
        for (const q of tw.cut(rec)) { if (!q.ey) continue; T.decks++; seatDeck(q, lat, roads[i + 4] / 2 + roads[i + 5]); const n = q.pts.length >> 1; for (let k = 0; k < n; k++) { if (!(q.ey[k] > -20)) T.deckNan++; }
          for (let k = 0; k + 1 < n; k++) for (const f of [0.25, 0.5, 0.75]) { const x = q.pts[k*2]+(q.pts[k*2+2]-q.pts[k*2])*f, z = q.pts[k*2+1]+(q.pts[k*2+3]-q.pts[k*2+1])*f, y = q.ey[k]+(q.ey[k+1]-q.ey[k])*f; T.underN++; const v = deckAt(q.pts, q.ey, x, z, {}); if (Math.abs(v - y) > 0.01) T.deckOff++; if (!q.over[k]) { const g = lat.heightAt(x, z); if (g > y + 0.05) { T.under++; if (g > y + 0.25 && bad.length < 60) bad.push([p.name, cx, cy, 'deck under ground', x.toFixed(0), z.toFixed(0), (g - y).toFixed(2)]); } } } }
      }
    } catch (e) { T.exc++; bad.push([p.name, cx, cy, e.stack.split('\n').slice(0, 3).join(' | ')]); }
  }
}
console.log(T); console.log('faces', faces, 'FACE', FACE); for (const b of bad.slice(0, 40)) console.log(b.join(' '));
