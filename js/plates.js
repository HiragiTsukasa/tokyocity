// Names on structures: the plate on the girder of a footbridge over a street, the sign over the stairs of a station. Runs in the cell worker
// after the stairs (js/cellbuilder.js) and only says what stands where; the letters are set and painted with all other signs (js/props.js).
//   cell.plates [{ text, x, y, z (its middle), nx, nz (it looks that way), w (at most), h, kind: 'bridge' | 'exit' }]
import { deckAt } from './levels.js?v=12';
import { inside } from './waysteps.js?v=12';
import { footDeck } from './footways.js?v=12';

const O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
const clean = (s) => s.replace(/（.*?）|\(.*?\)/g, '').trim();

export function plates(cell) {
  const T = cell.shapes, out = cell.plates = [];
  if (T) for (const i of T.inBox(cell.x0 - 90, cell.z0 - 90, cell.x1 + 90, cell.z1 + 90).names) {
    const q = T.name(i);
    if (q.kind !== 'footbridge' || !q.text) continue;
    if (q.src === 'model' && /管理通路|番線|第\d+号/.test(q.text)) continue;               // (a number in the books of the ward, nobody wrote it on the bridge)
    // over the widest street that it crosses, else at its middle
    let best = null;
    for (const d of cell.decks) {
      if (d.ring || d.stair || !d.path || d.low || !d.rd || q.x < d.x0 - q.len || q.x > d.x1 + q.len || q.z < d.z0 - q.len || q.z > d.z1 + q.len) continue;
      const p = d.pts;
      for (let k = 0; k + 1 < d.ey.length; k++) {
        const ex = p[k * 2 + 2] - p[k * 2], ez = p[k * 2 + 3] - p[k * 2 + 1], l = Math.hypot(ex, ez), n = Math.max(1, Math.round(l / 2));
        if (l < 0.5) continue;
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n, x = p[k * 2] + ex * t, z = p[k * 2 + 1] + ez * t, y = d.ey[k] + (d.ey[k + 1] - d.ey[k]) * t, far = Math.hypot(x - q.x, z - q.z);
          if (far > Math.max(15, q.len / 2 + 6) || Math.abs(y - q.y) > 2) continue;
          let s = -far * 0.2;
          for (const r of cell.roads) if (!r.tunnel && r.width > 5 && r.cls !== 'path' && r.cls !== 'rail' && r.cls !== 'transit') {
            for (let v = 0; v + 3 < r.pts.length; v += 2) { const ax = r.pts[v], az = r.pts[v + 1], bx = r.pts[v + 2] - ax, bz = r.pts[v + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(ax + bx * u - x, az + bz * u - z) < r.width / 2) { s += r.width; break; } }
          }
          if (!best || s > best.s) best = { s, x, z, y, nx: ez / l, nz: -ex / l, l: d.l, r: d.r, d };
        }
      }
    }
    if (!best || !inside(cell, best.x, best.z)) continue;
    if (out.some((o) => o.text === clean(q.text) && Math.hypot(o.x - best.x, o.z - best.z) < 120)) continue;      // (the data has the parts of a bridge one by one)
    const f = footDeck(cell, best.d.rd) || { slab: 0.25, depth: 0.45 }, h = Math.min(0.5, Math.max(0.32, f.depth));
    for (const s of [1, -1]) { const o = (s > 0 ? best.l : best.r) + 0.12; out.push({ text: clean(q.text), x: best.x + best.nx * o * s, y: best.y - f.slab - h / 2 + 0.1, z: best.z + best.nz * o * s, nx: best.nx * s, nz: best.nz * s, w: 7, h, kind: 'bridge' }); }
  }
  for (const st of cell.stairs || []) if (st.roof && st.name) {
    const L = st.L, R = st.roof, i = R.e ? L.n - 1 : 0, ux = -L.mz[i] * (R.e ? 1 : -1), uz = L.mx[i] * (R.e ? 1 : -1), l = Math.hypot(ux, uz) || 1;
    if (!inside(cell, L.x[i], L.z[i])) continue;
    const t = /駅|出|口|通路|[A-Z0-9０-９]$/.test(st.name) ? st.name : st.name + '駅';
    out.push({ text: t, x: L.x[i] + ux / l * 0.74, y: R.y + 2.45, z: L.z[i] + uz / l * 0.74, nx: ux / l, nz: uz / l, w: st.half * 2 + 0.4, h: 0.42, kind: 'exit' });
  }
}
