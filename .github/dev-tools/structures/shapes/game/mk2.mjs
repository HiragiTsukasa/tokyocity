// node mk2.mjs out.json tag name:lat:lon[:cls[:nameRegexp[:kind]]] ...  -> a job for eye.js: the nearest support of that class (and kind) as the target
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const geo = await import(ROOT + 'js/geo.js'), S = globalThis.TWStruct, SH = globalThis.TWShapes;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null), store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [out, tag, ...specs] = process.argv.slice(2), places = [];
for (const sp of specs) {
  const [name, lat, lon, cls, re, kind] = sp.split(':'), w = geo.lonLatToWorld(+lon, +lat), R = 160, a = S.tileAt(w.x - R, w.z - R), b = S.tileAt(w.x + R, w.z + R); let best = null, bd = 1e9;
  for (let ty = Math.floor(a[1]); ty <= Math.floor(b[1]); ty++) for (let tx = Math.floor(a[0]); tx <= Math.floor(b[0]); tx++) { const t = await store.load(tx, ty); if (!t || !t.shapes) continue; const T = t.shapes;
    for (let d = 0; d < T.count.decks; d++) { const D = T.deck(d); if (cls && D.cls !== cls || !cls && D.cls === 'foot') continue; if (re && !new RegExp(re).test(D.name || '')) continue; for (let i = D.first; i < D.first + D.count; i++) { const q = T.bent(i), e = Math.hypot(q.x - w.x, q.z - w.z); if (kind && q.kind !== kind) continue; if (e < bd && q.cols.length && !(q.flags & SH.FLAG.end)) { bd = e; best = { q, D }; } } } }
  if (!best) { console.log('nothing near', name); continue; }
  const { q, D } = best, g = Math.min(...q.cols.map(c => c.foot));
  console.log(name, D.cls, D.name, q.kind, q.material, q.src, 'at', q.x.toFixed(0), q.z.toFixed(0), 'y', q.y.toFixed(1), 'ground', g.toFixed(1), 'w', q.width.toFixed(1), 'dist', bd.toFixed(0));
  places.push({ name, lat: +lat, lon: +lon, t: { x: q.x, z: q.z, y: q.y, dx: q.dx, dz: q.dz, hw: q.width / 2, g } });
}
fs.writeFileSync(out, JSON.stringify({ tag, q: 'mid', places }, null, 1));
