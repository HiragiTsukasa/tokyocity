// pits in streets on the ground where an underpass or a tunnel crosses below them. TWROOT=<checkout> node dips.mjs [names…] ; default: all 110 tiles.  env PART=i/n
import { makeWorld, WT, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const args = process.argv.slice(2), [pi, pn] = (process.env.PART || '0/1').split('/').map(Number), K = 8, KEYM = 1048576;
const use = args.length ? args : WT.list.map((p) => p.name).filter((_, i) => i % pn === pi);
const MAIN = { trunk: 1, primary: 1, secondary: 1, tertiary: 1, minor: 2 }; let total = 0, crossings = 0;
const isec = (a, b, c, d) => { const rx = b[0] - a[0], rz = b[1] - a[1], ex = d[0] - c[0], ez = d[1] - c[1], det = rx * ez - rz * ex; if (Math.abs(det) < 1e-6) return null; const t = ((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / det, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / det; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + rz * t] : null; };
for (const nm of use) {
  const lp = WT.list.find((q) => q.name === nm), p = lp ? [lp.lat, lp.lon] : nm.split(',').map(Number);
  let M, tl; try { M = await makeWorld(); tl = await M.at(p[0], p[1], 1); } catch (e) { console.log(nm, 'ERR', e.message.slice(0, 80)); continue; }
  const W = M.W, cells = new Map(), get = (gx, gy) => { const k = gx * KEYM + gy; let c = cells.get(k); if (c === undefined) { try { c = M.cell(gx, gy); W.cells.set(k, c); } catch (e) { c = null; } cells.set(k, c); } return c; };
  const up = [], low = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { const R = W._records(tl, tl.tx * K + cx, tl.ty * K + cy); for (const r of R.roads) { const q = r.pts; if (r.cls === 'rail' || r.cls === 'transit' || r.cls === 'path') continue; const lowr = r.tunnel || r.layer < 0; if (!lowr && (!MAIN[r.cls] || r.bridge || r.elev)) continue; for (let i = 0; i + 3 < q.length; i += 2) (lowr ? low : up).push([r, [q[i], q[i + 1]], [q[i + 2], q[i + 3]]]); } }
  const seen = [], rows = [];
  for (const [r, a, b] of up) for (const [l, c, d] of low) {
    if (Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.min(c[0], d[0]) > Math.max(a[0], b[0]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) || Math.min(c[1], d[1]) > Math.max(a[1], b[1])) continue;
    const x = isec(a, b, c, d); if (!x) continue; if (seen.some((s) => Math.hypot(s[0] - x[0], s[1] - x[1]) < 25 && s[2] === (r.name || r.cls))) continue; seen.push([x[0], x[1], r.name || r.cls]); crossings++;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, Y = [];
    for (let s = -40; s <= 40; s += 2) { const px = x[0] + ux * s, pz = x[1] + uz * s, cc = W._cellCoord(px, pz); get(cc.gx, cc.gy); let y; try { y = W.terrainY(px, pz); } catch (e) { y = NaN; } Y.push(y); }
    let dip = 0, at = 0; for (let i = 6; i <= 34; i++) { let A = -1e9, B = -1e9; for (let k = 0; k < i; k++) A = Math.max(A, Y[k]); for (let k = i + 1; k < Y.length; k++) B = Math.max(B, Y[k]); const e = Math.min(A, B) - Y[i]; if (e > dip) { dip = e; at = i * 2 - 40; } }
    if (dip > 1) { total++; const ll = geo.worldToLonLat(x[0], x[1]); rows.push([dip.toFixed(1) + ' m', r.cls, r.name || '', 'over', l.cls, l.name || '', l.tunnel ? 'tunnel' : 'layer ' + l.layer, x[0].toFixed(0) + ',' + x[1].toFixed(0), ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), 'y ' + Y[0].toFixed(1) + '/' + Y[20].toFixed(1) + '/' + Y[40].toFixed(1)].join(' | ')); }
  }
  for (const r of rows) console.log(nm, '|', r);
}
console.log('crossings', crossings, 'with a pit deeper than 1 m', total); process.exit(0);
