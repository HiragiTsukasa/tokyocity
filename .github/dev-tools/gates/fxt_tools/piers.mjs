// piers.mjs <tag> [name=lat,lon …]: every column of a viaduct in the tiles of the places, against ALL ground ways of the world around it: how far it stands in a
// carriageway or a track, how much of a pavement or path it leaves free, whether it stands in a building, and whether one can walk past it.
import fs from 'fs';
import { rig, tileOf } from './rig.mjs';
const tag = process.argv[2], A = process.argv.slice(3);
const P = { 吾妻橋: [35.70968, 139.79957], 渋谷: [35.6577, 139.7018], 大橋: [35.6515, 139.6878], 新宿南: [35.6868, 139.6905], 赤坂見附: [35.6772, 139.7370], 日本橋: [35.6841, 139.7744], 飯田橋: [35.7025, 139.7440], 六本木: [35.6628, 139.7313], 池袋: [35.7290, 139.7190], 王子: [35.7560, 139.7360], 目黒: [35.6370, 139.7260], 錦糸町: [35.6935, 139.8150], 箱崎: [35.6810, 139.7880], 板橋: [35.7460, 139.7000], 高井戸: [35.6680, 139.6130] };
const L = A.length ? Object.fromEntries(A.map((s) => { const [n, r] = s.split('='); return [n, r.split(',').map(Number)]; })) : P;
const R = await rig(), done = new Set(), all = [];
const inRing = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1]; if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) c = !c; } return c; };
for (const [name, [lat, lon]] of Object.entries(L)) {
  const t = tileOf(lat, lon), key = t.tx + '/' + t.ty; if (done.has(key)) continue; done.add(key);
  const t0 = Date.now(), { W } = await R.build(t.tx, t.ty, { mesh: true }), t1 = Date.now();
  const ways = []; let bays = 0;
  for (const c of W.cells.values()) for (const r of c.roads) { if (r.elev) { bays += r.len / 28; continue; } if (r.tunnel) continue; ways.push({ r, c }); }
  const seen = new Set(), segs = [];
  for (const { r, c } of ways) { const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { const k = r.cls + p[i].toFixed(1) + p[i + 1].toFixed(1) + p[i + 2].toFixed(1) + p[i + 3].toFixed(1); if (seen.has(k)) continue; seen.add(k); const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (l > 0.01) segs.push({ r, x: p[i], z: p[i + 1], ux: (p[i + 2] - p[i]) / l, uz: (p[i + 3] - p[i + 1]) / l, l }); } }
  const n = { name, columns: 0, bays: Math.round(bays), road: 0, rail: 0, pave: 0, none: 0, s05: 0, s09: 0, s15: 0, ok: 0, bld: 0, blocked: 0 };
  for (const c of W.cells.values()) for (const q of c.columns) {
    n.columns++; let road = 0, rail = 0, strip = 99, at = '';
    for (const s of segs) {
      const rx = q.x - s.x, rz = q.z - s.z; if (Math.abs(rx) > 400 || Math.abs(rz) > 400) continue;
      const along = rx * s.ux + rz * s.uz, latr = rx * s.uz - rz * s.ux; if (along < -0.3 || along > s.l + 0.3) continue;
      const ca = Math.abs(q.ux * s.ux + q.uz * s.uz), sa = Math.abs(q.ux * s.uz - q.uz * s.ux), ec = sa * q.a + ca * q.w, r = s.r, half = r.width / 2, al = Math.abs(latr); if (al - ec > half + 12) continue;
      const vehicle = !['path', 'service', 'rail', 'transit'].includes(r.cls);
      if (vehicle) { const h = latr < 0 && r.swSide === 1 ? half - 1 : half, d = al - h - ec; if (d < -0.05 && -d > road) { road = -d; at = r.cls + ' ' + (r.name || ''); }
        const sw = latr < 0 && r.swSide === 1 ? 0 : r.sidewalk || 0; if (sw > 0 && al - ec < half + sw - 0.05 && al + ec > half) { const f = Math.max(al - half - ec, half + sw - al - ec); if (f < strip) { strip = f; at = 'pavement ' + sw.toFixed(1) + ' of ' + r.cls + ' ' + (r.name || ''); } } }
      else if (r.cls === 'rail' || r.cls === 'transit') { const d = al - half - ec; if (d < -0.05 && -d > rail) rail = -d; }
      else if (al - ec < half - 0.05) { const f = Math.max(half - latr - ec, half + latr - ec); if (f < strip) { strip = f; at = r.cls + ' ' + r.width.toFixed(1) + ' ' + (r.name || r.sub || ''); } }
    }
    let bld = false; for (const cc of W.cells.values()) if (q.x > cc.x0 - 60 && q.x < cc.x1 + 60 && q.z > cc.z0 - 60 && q.z < cc.z1 + 60) for (const b of cc.buildings) if (b.minH < 2.4 && inRing(b.ring, q.x, q.z)) bld = true;
    if (road) n.road++; if (rail) n.rail++; if (bld) n.bld++;
    if (strip < 99) { n.pave++; if (strip <= 0.02) n.none++; else if (strip < 0.5) n.s05++; else if (strip < 0.9) n.s09++; else if (strip < 1.5) n.s15++; else n.ok++; }
    all.push({ name, x: +q.x.toFixed(1), z: +q.z.toFixed(1), a: q.a, w: +q.w.toFixed(2), road: +road.toFixed(2), rail: +rail.toFixed(2), strip: strip < 99 ? +strip.toFixed(2) : null, bld, at });
  }
  console.log(JSON.stringify(n), ((t1 - t0) / 1000).toFixed(0) + 's');
}
const sum = {}; for (const q of all) { sum.columns = (sum.columns || 0) + 1; if (q.road) sum.road = (sum.road || 0) + 1; if (q.rail) sum.rail = (sum.rail || 0) + 1; if (q.bld) sum.bld = (sum.bld || 0) + 1; if (q.strip !== null) { const k = q.strip <= 0.02 ? 'none' : q.strip < 0.5 ? 's05' : q.strip < 0.9 ? 's09' : q.strip < 1.5 ? 's15' : 'ok'; sum[k] = (sum[k] || 0) + 1; } }
console.log('SUM', JSON.stringify(sum));
fs.writeFileSync(new URL('../out/piers_' + tag + '.json', import.meta.url), JSON.stringify(all));
process.exit(0);
