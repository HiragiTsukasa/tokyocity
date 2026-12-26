// node lmstat.mjs [key…] : the parts of the landmark files: roles, materials, colours, triangles (all files: a census of materials)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const TW = globalThis.TWStruct, disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const P = TW.page({ base: ROOT + 'data/struct/', query: '', marks: 300, fetch: disk }), L = P.landmarks; await L.ready;
const idx = JSON.parse(fs.readFileSync(ROOT + 'data/struct/landmarks/index.json', 'utf8')).items, keys = process.argv.slice(2), N = {};
for (const it of idx) {
  if (keys.length && !keys.some(k => it.key === k || (it.name || '').includes(k))) continue;
  const m = await L.load(it.key); if (!m) { console.log('none', it.key); continue; }
  if (keys.length) console.log(it.key, it.name, 'r', it.r, 'show', it.show, 'h', it.h, 'tri', it.tri);
  for (const p of m.parts) { const k = p.role + ' ' + p.material; N[k] = (N[k] || 0) + p.index.length / 3; if (keys.length) console.log('  ', p.role, p.material, p.color, p.index.length / 3, 'tris'); }
}
if (!keys.length) for (const k of Object.keys(N).sort()) console.log(k, N[k]);
