// node t_lmbox.mjs <key> <lat> <lon> [<lat> <lon> …] : the pier boxes of a landmark (as js/structures.js finds them) near places, and the cell borders there
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const geo = await import(ROOT + 'js/geo.js?v=7');
const SH = globalThis.TWShapes, TW = globalThis.TWStruct;
const [key, ...ll] = process.argv.slice(2);
const it = await SH.decodeLandmark(new Uint8Array(fs.readFileSync(ROOT + 'data/struct/landmarks/' + key + '.bin')));
const out = [];
for (const p of it.parts) {
  if (p.role !== 'pier') continue;
  const V = p.position, I = p.index, n = V.length / 3, par = new Int32Array(n), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let k = 0; k < n; k++) par[k] = k;
  const seen = new Map();
  for (let k = 0; k < n; k++) { const kk = Math.round(V[k * 3] * 20) + '_' + Math.round(V[k * 3 + 1] * 20) + '_' + Math.round(V[k * 3 + 2] * 20), o = seen.get(kk); if (o === undefined) seen.set(kk, k); else par[find(k)] = find(o); }
  for (let k = 0; k + 2 < I.length; k += 3) { const a = find(I[k]), b = find(I[k + 1]), c = find(I[k + 2]); par[b] = a; par[find(c)] = a; }
  const B = new Map();
  for (let k = 0; k < n; k++) { const r = find(k); let b = B.get(r); if (!b) B.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); const x = V[k * 3], y = V[k * 3 + 1], z = V[k * 3 + 2]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
  for (const b of B.values()) if (b[3] - b[0] > 0.3 && b[5] - b[2] > 0.3 && b[4] - b[1] > 1.2 && b[3] - b[0] < 40 && b[5] - b[2] < 40) out.push({ x: it.x + (b[0] + b[3]) / 2, z: it.z + (b[2] + b[5]) / 2, a: (b[3] - b[0]) / 2, w: (b[5] - b[2]) / 2, y1: b[4], y0: b[1] });
}
console.log(key, 'boxes', out.length);
for (let i = 0; i + 1 < ll.length; i += 2) {
  const w = geo.lonLatToWorld(+ll[i + 1], +ll[i]), t = TW.tileAt(w.x, w.z), cx = (t[0] * 8) % 1, cz = (t[1] * 8) % 1;
  console.log('place', ll[i], ll[i + 1], 'world', w.x.toFixed(1), w.z.toFixed(1), 'in cell at', (cx * 248).toFixed(1), (cz * 248).toFixed(1), 'm of ~248');
  for (const b of out) { const d = Math.hypot(b.x - w.x, b.z - w.z); if (d < 25) { const tb = TW.tileAt(b.x, b.z); console.log('   box', b.x.toFixed(1), b.z.toFixed(1), 'half', b.a.toFixed(2), b.w.toFixed(2), 'y', b.y0.toFixed(1), b.y1.toFixed(1), 'dist', d.toFixed(1), 'cell frac', (((tb[0] * 8) % 1) * 248).toFixed(1), (((tb[1] * 8) % 1) * 248).toFixed(1)); } }
}
