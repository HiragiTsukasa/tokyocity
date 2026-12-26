// node mk.mjs out.json tag name:lat:lon[:cls[:nameRegexp]] ...  -> a job for look.js with four views of the nearest structure of that class: eye level 35 m beside, from below, 60 m beside, from above
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const geo = await import(ROOT + 'js/geo.js'), S = globalThis.TWStruct, SH = globalThis.TWShapes;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null), store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [out, tag, ...specs] = process.argv.slice(2), places = [];
const LM = JSON.parse(fs.readFileSync(ROOT + 'data/struct/landmarks/index.json', 'utf8')).items;
for (const sp of specs) {
  if (sp.split(':')[3] === 'lm') {            // a landmark bridge: from where the walker stands, from 25 m above that place, from above the bridge
    const [name, lat, lon, , key] = sp.split(':'), it = LM.find(i => i.key === key), w = geo.lonLatToWorld(+lon, +lat);
    if (!it) { console.log('no landmark', key); continue; }
    const d = Math.hypot(it.x - w.x, it.z - w.z), ux = (it.x - w.x) / d, uz = (it.z - w.z) / d, top = it.h, mid = [it.x, it.y + (top - it.y) * 0.35, it.z];
    console.log(name, it.name, 'dist', d.toFixed(0), 'r', it.r, 'top', top, 'tri', it.tri);
    places.push({ name, lat: +lat, lon: +lon, views: [{ to: mid }, { to: mid, off: [0, 25, 0] }, [it.x - ux * (it.r + 40) - uz * 30, top + 30, it.z - uz * (it.r + 40) + ux * 30, it.x, it.y + 5, it.z], [it.x - uz * Math.min(it.r, 60), it.y + 2.5, it.z + ux * Math.min(it.r, 60), it.x + ux * 20, it.y + 8, it.z + uz * 20]] });
    continue;
  }
  if (sp.split(':')[3] === 'plat') {          // a platform: along it from one end at the height of the eyes, from above its end, across from beside the track
    const [name, lat, lon] = sp.split(':'), w = geo.lonLatToWorld(+lon, +lat), a = S.tileAt(w.x, w.z), t = await store.load(Math.floor(a[0]), Math.floor(a[1])); let best = null, bd = 1e9;
    if (t && t.stations) for (const p of t.stations.platforms) { const d = Math.hypot(p.x - w.x, p.z - w.z); if (d < bd) { bd = d; best = p; } }
    if (!best) { console.log('no platform near', name); continue; }
    const p = best, L = p.length, A = p.at(6), B = p.at(Math.min(L, 60)), M = p.at(L / 2), mid = (q, u, y) => [q.x + q.nx * u, q.y + y, q.z + q.nz * u], wA = (A.a + A.b) / 2;
    console.log(name, p.name, p.ref, 'len', L, 'y', M.y.toFixed(1), 'width', (M.b - M.a).toFixed(1), 'roofs', p.roofs.length, 'dist', bd.toFixed(0));
    places.push({ name, lat: +lat, lon: +lon, views: [[...mid(A, wA, 1.6), ...mid(B, (B.a + B.b) / 2, 1.2)], [...mid(A, wA - 14, 9), ...mid(B, (B.a + B.b) / 2, 0)], [...mid(M, M.a - 16, 2.4), ...mid(M, (M.a + M.b) / 2, 1.5)], [...mid(M, (M.a + M.b) / 2, 30), ...mid(p.at(L / 2 + 25), (M.a + M.b) / 2, 0)]] });
    continue;
  }
  const [name, lat, lon, cls, re] = sp.split(':'), w = geo.lonLatToWorld(+lon, +lat), R = 160, a = S.tileAt(w.x - R, w.z - R), b = S.tileAt(w.x + R, w.z + R); let best = null, bd = 1e9;
  for (let ty = Math.floor(a[1]); ty <= Math.floor(b[1]); ty++) for (let tx = Math.floor(a[0]); tx <= Math.floor(b[0]); tx++) { const t = await store.load(tx, ty); if (!t || !t.shapes) continue; const T = t.shapes;
    for (let d = 0; d < T.count.decks; d++) { const D = T.deck(d); if (cls && D.cls !== cls || !cls && D.cls === 'foot') continue; if (re && !new RegExp(re).test(D.name || '')) continue; for (let i = D.first; i < D.first + D.count; i++) { const q = T.bent(i), e = Math.hypot(q.x - w.x, q.z - w.z); if (e < bd && q.cols.length && !(q.flags & SH.FLAG.end)) { bd = e; best = { q, D }; } } } }
  if (!best) { console.log('nothing near', name); places.push({ name, lat: +lat, lon: +lon, views: [{ rel: [20, 3, 20, 0, 1.5, 0] }, { rel: [-30, 40, 30, 0, 0, 0] }] }); continue; }
  const { q, D } = best, g = Math.min(...q.cols.map(c => c.foot)), rx = -q.dz, rz = q.dx, P = (s, o, y) => [+(q.x + q.dx * s + rx * o).toFixed(1), +y.toFixed(1), +(q.z + q.dz * s + rz * o).toFixed(1)], hw = q.width / 2;
  console.log(name, D.cls, D.name, q.kind, q.material, 'at', q.x.toFixed(0), q.z.toFixed(0), 'y', q.y.toFixed(1), 'ground', g.toFixed(1), 'dist', bd.toFixed(0));
  places.push({ name, lat: +lat, lon: +lon, at: [q.x, q.z], views: [{ to: P(0, 0, (g + q.y) / 2 + 1) }, [...P(-12, hw + 32, g + 1.6), ...P(6, 0, (g + q.y) / 2)], [...P(-9, hw * 0.3, g + 1.6), ...P(14, -hw * 0.2, q.y - 1)], [...P(-25, -hw - 60, q.y + 7), ...P(5, 0, q.y - 2)], [...P(-45, hw + 40, q.y + 55), ...P(0, 0, q.y)]] });
}
fs.writeFileSync(out, JSON.stringify({ tag, q: 'mid', places }, null, 1));
