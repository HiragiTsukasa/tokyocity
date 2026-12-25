// where the walking surface says "pavement" (+0.15) but the drawn top of the road layers is not a pavement, and the
// other way round. Works on the baseline too (ROOT=…/base0). usage: node t_kerb.js <place> [--corner]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), place = a[0];
const PAGE = () => {
  const G = window.__tw, w = G.world, cells = [...w.cells.values()].filter((c) => c.meshes && c.meshes.length);
  let seed = 4242; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const index = (cell, name) => {
    const m = cell.meshes.find((x) => x.name === name); if (!m) return null;
    const g = m.geometry, p = g.attributes.position.array, idx = g.index ? g.index.array : null, n = idx ? idx.length : p.length / 3;
    m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements, ox = e[12], oy = e[13], oz = e[14];
    const NB = 24, bx = (cell.x1 - cell.x0) / NB, bz = (cell.z1 - cell.z0) / NB, B = Array.from({ length: NB * NB }, () => []);
    const T = new Float64Array(n * 3);
    for (let k = 0; k < n; k++) { const v = idx ? idx[k] : k; T[k * 3] = p[v * 3] + ox; T[k * 3 + 1] = p[v * 3 + 1] + oy; T[k * 3 + 2] = p[v * 3 + 2] + oz; }
    for (let k = 0; k < n; k += 3) {
      const x0 = Math.min(T[k * 3], T[k * 3 + 3], T[k * 3 + 6]), x1 = Math.max(T[k * 3], T[k * 3 + 3], T[k * 3 + 6]), z0 = Math.min(T[k * 3 + 2], T[k * 3 + 5], T[k * 3 + 8]), z1 = Math.max(T[k * 3 + 2], T[k * 3 + 5], T[k * 3 + 8]);
      const i0 = Math.max(0, Math.floor((x0 - cell.x0) / bx)), i1 = Math.min(NB - 1, Math.floor((x1 - cell.x0) / bx)), j0 = Math.max(0, Math.floor((z0 - cell.z0) / bz)), j1 = Math.min(NB - 1, Math.floor((z1 - cell.z0) / bz));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) B[j * NB + i].push(k);
    }
    return { T, B, NB, bx, bz, cell };
  };
  const top = (ix, x, z) => {
    if (!ix) return -Infinity;
    const i = Math.min(ix.NB - 1, Math.max(0, Math.floor((x - ix.cell.x0) / ix.bx))), j = Math.min(ix.NB - 1, Math.max(0, Math.floor((z - ix.cell.z0) / ix.bz)));
    const L = ix.B[j * ix.NB + i], T = ix.T; let best = -Infinity;
    for (let q = 0; q < L.length; q++) {
      const k = L[q] * 3, ax = T[k], ay = T[k + 1], az = T[k + 2], bx = T[k + 3], by = T[k + 4], bz = T[k + 5], cx = T[k + 6], cy = T[k + 7], cz = T[k + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-7 || l2 < -1e-7 || l3 < -1e-7) continue;
      const y = l1 * ay + l2 * by + l3 * cy; if (y > best) best = y;
    }
    return best;
  };
  const out = { cells: cells.length, pts: 0, walkOnPavement: 0, drawnPavement: 0, both: 0, walkOnly: 0, drawnOnly: 0, walkOnlyDiff: {}, drawnOnlyDiff: {} };
  for (const c of cells) {
    const ix = index(c, 'roads');
    for (let s = 0; s < 1500; s++) {
      const x = c.x0 + (c.x1 - c.x0) * (0.001 + 0.998 * rnd()), z = c.z0 + (c.z1 - c.z0) * (0.001 + 0.998 * rnd());
      const ty = w.terrainY ? w.terrainY(x, z) : 0, k = w.groundY(x, z) - ty, ry = top(ix, x, z) - ty;
      out.pts++;
      const walk = k > 0.1, drawn = ry > 0.14 && ry < 0.2;
      if (walk) out.walkOnPavement++; if (drawn) out.drawnPavement++;
      if (walk && drawn) out.both++;
      else if (walk) { out.walkOnly++; const key = ry === -Infinity ? 'none' : ry.toFixed(2); out.walkOnlyDiff[key] = (out.walkOnlyDiff[key] || 0) + 1; }
      else if (drawn) { out.drawnOnly++; const key = k.toFixed(2); out.drawnOnlyDiff[key] = (out.drawnOnlyDiff[key] || 0) + 1; }
    }
  }
  return out;
};
(async () => {
  let [lat, lon] = P[place];
  const H = await G.start({ mobile: false });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`, 240000);
    await H.settle(240000, 4);
    console.log(place, process.env.ROOT ? 'BASELINE' : 'now', JSON.stringify(await H.page.evaluate(PAGE)), 'errors', H.errs().length);
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
