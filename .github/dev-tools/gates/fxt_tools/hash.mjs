// hash.mjs <lat,lon | name> …: a checksum of everything the build phases before the meshes make (surfaces, levels, decks, beds): the same before and after a change of speed
import { makeWorld, WT } from './wn.mjs';
import { createHash } from 'crypto'; import { writeFileSync } from 'fs';
const PL = { tokyo: [35.6812, 139.7671], shinagawa: [35.6285, 139.7387], ueno: [35.7138, 139.7773] }, K = 8;
for (const nm of process.argv.slice(2)) {
  const lp = WT.list.find((q) => q.name === nm), p = PL[nm] || (lp ? [lp.lat, lp.lon] : nm.split(',').map(Number)), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), h = createHash('md5'), ALL = [];
  const put = (a, tag = '') => { if (a && a.length !== undefined) ALL.push([tag, ...Array.from(a, (v) => Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : -999)]); if (a && a.length !== undefined) h.update(Buffer.from(Float64Array.from(a, (v) => Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : -999).buffer)); };
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); for (const _ of M.W._tracks(c, tl));
    for (let j = 0; j <= 24; j++) { const v = []; for (let i = 0; i <= 24; i++) v.push(c.lat.heightAt(c.x0 + (c.x1 - c.x0) * i / 24, c.z0 + (c.z1 - c.z0) * j / 24)); put(v, 'lat ' + cx + ',' + cy); }
    for (const s of c.shores) { put(s.p, 'shp ' + cx + ',' + cy + ' b' + s.b); put(s.lv, 'shl ' + cx + ',' + cy + ' b' + s.b); } for (const d of c.decks) { put(d.pts || d.ring, 'dkp ' + cx + ',' + cy); put(d.ey || [d.y], 'dky ' + cx + ',' + cy); } if (c.beds) for (const q of c.beds.quads) put(q.p, 'bed ' + cx + ',' + cy); for (const r of c.roads) if (r.track) put(r.track.y, 'trk ' + cx + ',' + cy);
  }
  console.log(nm, h.digest('hex')); if (process.env.DUMP) writeFileSync(process.env.DUMP + '_' + nm + '.json', JSON.stringify(ALL));
}
process.exit(0);
