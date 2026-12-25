// V1: world.terrainY / groundY against the drawn meshes; border vertices; V2: render from below (cracks).
// usage: node t_ground.js <place|lat,lon> [--corner] [--mobile] [--q mid] [--pts 500]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
const PAGE = async (NPTS) => {
  const G = window.__tw, w = G.world, cells = [...w.cells.values()].filter((c) => c.meshes && c.meshes.length);
  const out = { cells: cells.length, tiles: new Set(cells.map((c) => (c.gx >> 3) + '/' + (c.gy >> 3))).size, pts: 0, groundMax: 0, groundOver1cm: 0, noHit: 0, layers: {}, layerOdd: 0, borderPts: 0, borderMax: 0, borderMeshMax: 0, borderVerts: 0, borderUnmatched: 0, kerbPts: 0, kerbMax: 0 };
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  // triangles of a mesh in world coordinates, bucketed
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
  // highest hit of a vertical ray (returns -Infinity if none); only faces that are not vertical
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
  const picked = cells.slice(0, 24), IX = new Map();
  for (const c of picked) IX.set(c, { g: index(c, 'ground'), r: index(c, 'roads') });
  for (const c of picked) {
    const ix = IX.get(c);
    for (let s = 0; s < NPTS; s++) {
      const x = c.x0 + (c.x1 - c.x0) * (0.0005 + 0.999 * rnd()), z = c.z0 + (c.z1 - c.z0) * (0.0005 + 0.999 * rnd());
      const ty = w.terrainY(x, z), gy = top(ix.g, x, z);
      out.pts++;
      if (gy === -Infinity) { out.noHit++; const k = w._wetAt(x, z) ? 'water' : ty !== c.lat.heightAt(x, z) ? 'track bed' : (w._decksAt(x, z, undefined, 0.5).top > -Infinity ? 'under a deck' : 'other'); (out.miss || (out.miss = {}))[k] = (out.miss[k] || 0) + 1; if (k === 'other') (out.missAt || (out.missAt = [])).push([+x.toFixed(1), +z.toFixed(1), +ty.toFixed(2), +(((w._shoreNear(x, z, 3) || {}).d) || -1).toFixed(2)]); continue; }
      const e = Math.min(Math.abs(gy - ty), Math.abs(gy - ty - 0.004), Math.abs(gy - ty - 0.008), Math.abs(gy - ty - 0.012)); if (e > out.groundMax) out.groundMax = e; if (e > 0.01) { out.groundOver1cm++;
        const lat = c.lat.heightAt(x, z), wet = w._wetAt(x, z), e2 = Math.min(...[0, 0.004, 0.008, 0.012].map((q) => Math.abs(gy - lat - q)));
        const kind = wet ? 'water opening' : ty !== lat ? 'track bed' : 'other'; (out.why || (out.why = {}))[kind] = (out.why[kind] || 0) + 1;
        (out.latMax || (out.latMax = {}))[kind] = Math.max(out.latMax[kind] || 0, e2);
        if (kind === 'other') (out.others || (out.others = [])).push([+x.toFixed(1), +z.toFixed(1), +gy.toFixed(3), +ty.toFixed(3)]);
      }
      const ry = top(ix.r, x, z);
      if (ry > -Infinity) { const d = ry - ty, key = (Math.round(d * 500) / 500).toFixed(3); out.layers[key] = (out.layers[key] || 0) + 1; if (d < 0.003 || d > 1.5) out.layerOdd++; }
      // the walking surface on a pavement: the top of the drawn pavement
      const k = w.kerbAt(x, z);
      if (k > 0 && ry > -Infinity) { out.kerbPts++; const e2 = Math.abs(ry - (ty + k)); if (e2 > out.kerbMax) out.kerbMax = e2; if (e2 > 0.01) { out.kerbOver1cm = (out.kerbOver1cm || 0) + 1; const kk = (ry - ty - k).toFixed(3); (out.kerbDiff || (out.kerbDiff = {}))[kk] = ((out.kerbDiff || {})[kk] || 0) + 1; } }
      // groundY itself: terrain + kerb, nothing else
      { const gyy = w.groundY(x, z); const e4 = Math.abs(gyy - (ty + k)); if (e4 > (out.groundYvsParts || 0)) out.groundYvsParts = e4; }
    }
  }
  // points on shared borders: both cells' ground meshes and terrainY
  const key = (gx, gy) => gx * 65536 + gy, byKey = new Map(picked.map((c) => [key(c.gx, c.gy), c]));
  for (const c of picked) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const o = byKey.get(key(c.gx + dx, c.gy + dy)); if (!o) continue;
    for (let s = 0; s < 60; s++) {
      const f = rnd(), x = dx ? c.x1 : c.x0 + (c.x1 - c.x0) * f, z = dy ? c.z1 : c.z0 + (c.z1 - c.z0) * f;
      const E = 2e-4, y1 = top(IX.get(c).g, x - (dx ? E : 0), z - (dy ? E : 0)), y2 = top(IX.get(o).g, x + (dx ? E : 0), z + (dy ? E : 0));
      if (y1 === -Infinity || y2 === -Infinity) { out.noHit++; continue; }
      // the two cells' own surfaces at the border point (their lattices), and the drawn meshes just inside either cell
      const s1 = c.lat.heightAt(x, z), s2 = o.lat.heightAt(x, z), e = Math.abs(s1 - s2); out.borderPts++; if (e > out.borderMax) out.borderMax = e;
      const e3 = Math.min(Math.abs(y1 - s1), Math.abs(y1 - s1 - 0.004), Math.abs(y1 - s1 - 0.008), Math.abs(y1 - s1 - 0.012)); if (e3 > out.borderMeshMax) out.borderMeshMax = e3;
    }
    // vertices of the two ground meshes on the common border must be the same set (same height bits)
    const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
    const on = (cc, far) => { const m = cc.meshes.find((x) => x.name === 'ground'), p = m.geometry.attributes.position.array, e = m.matrixWorld.elements, S = new Set();
      const lim = dx ? (far ? cc.x1 : cc.x0) : (far ? cc.z1 : cc.z0);
      for (let k = 0; k < p.length; k += 3) { const X = p[k] + e[12], Z = p[k + 2] + e[14]; if (Math.abs((dx ? X : Z) - lim) < 2e-3 && Math.abs(p[k + 1] + e[13] - cc.lat.heightAt(X, Z)) < 1e-3) { f32[0] = p[k + 1] + e[13]; S.add((dx ? Z : X).toFixed(2) + ':' + u32[0]); } } return S; };
    const A = on(c, true), B = on(o, false);
    out.borderVerts += A.size; for (const v of A) if (!B.has(v)) out.borderUnmatched++; for (const v of B) if (!A.has(v)) out.borderUnmatched++;
  }
  return out;
};
const BELOW = async () => {
  const G = window.__tw, w = G.world, r = G.renderer, gl = r.getContext(), cam = G.camera;
  const saveBg = G.scene.background, fog = G.scene.fog; G.scene.fog = null;
  if (G.scene.background && G.scene.background.set) G.scene.background = G.scene.background.clone().set(0xff00ff);
  if (G.sky && G.sky.dome) G.sky.dome.visible = false;
  const touched = [];
  G.scene.traverse((o) => { if (o.isMesh && o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m.side !== 2) { touched.push([m, m.side]); m.side = 2; m.needsUpdate = true; } });
  const fc = G.followCam.update; G.followCam.update = () => {};
  const res = []; let skipped = 0;
  const cells = [...w.cells.values()].filter((c) => c.meshes && c.meshes.length), has = new Set(cells.map((c) => c.gx + ',' + c.gy));
  // corners where four built cells meet: look straight up from below, the view stays inside those four cells
  const W = r.domElement.width, H = r.domElement.height, buf = new Uint8Array(W * H * 4);
  for (const c of cells) {
    if (!(has.has((c.gx + 1) + ',' + c.gy) && has.has(c.gx + ',' + (c.gy + 1)) && has.has((c.gx + 1) + ',' + (c.gy + 1)))) continue;
    // how far the view reaches sideways at the highest ground around: it must stay inside built cells
    let ring2 = true, hi = -Infinity;
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) { if (!has.has((c.gx + a) + ',' + (c.gy + b))) ring2 = false; }
    for (const cc of cells) if (Math.abs(cc.gx - c.gx - 0.5) < 2 && Math.abs(cc.gy - c.gy - 0.5) < 2) hi = Math.max(hi, cc.lat.ymax);
    for (const dist of [60, 120, 200]) {
      const reach = Math.tan(cam.fov * Math.PI / 360) * cam.aspect * (hi - w.terrainY(c.x1, c.z1) + dist), size = c.x1 - c.x0;
      if (reach > (ring2 ? 2 : 1) * size - 2) { skipped++; continue; }
      const y = w.terrainY(c.x1, c.z1);
      cam.position.set(c.x1, y - dist, c.z1); cam.up.set(0, 0, -1); cam.lookAt(c.x1, y, c.z1); cam.near = 0.5; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      r.render(G.scene, cam);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      let n = 0; for (let k = 0; k < buf.length; k += 4) if (buf[k] > 235 && buf[k + 1] < 30 && buf[k + 2] > 235) n++;
      res.push({ at: c.gx + ',' + c.gy, tileCorner: ((c.gx + 1) % 8 === 0) || ((c.gy + 1) % 8 === 0), dist, clearPixels: n });
    }
  }
  for (const [m, s] of touched) { m.side = s; m.needsUpdate = true; }
  G.scene.background = saveBg; G.scene.fog = fog; if (G.sky && G.sky.dome) G.sky.dome.visible = true; G.followCam.update = fc; cam.up.set(0, 1, 0);
  return { views: res.length, skippedBecauseViewLeavesBuiltCells: skipped, withClear: res.filter((x) => x.clearPixels > 0), tileBorderViews: res.filter((x) => x.tileCorner).length, W, H };
};
(async () => {
  let [lat, lon] = P[place] || place.split(',').map(Number);
  if (flag('corner')) {       // move to the nearest z14 tile corner so the cells around span four map tiles
    const n = 16384, x = Math.round((lon + 180) / 360 * n), s = Math.asinh(Math.tan(lat * Math.PI / 180)), y = Math.round((1 - s / Math.PI) / 2 * n);
    lon = x / n * 360 - 180; lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  }
  const H = await G.start({ mobile: flag('mobile') });
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=0&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`, 240000);
    await H.settle(240000, 4);
    const r = await H.page.evaluate(PAGE, +opt('pts', 500));
    console.log(place, flag('corner') ? '(tile corner ' + lat.toFixed(5) + ',' + lon.toFixed(5) + ')' : '', JSON.stringify(r));
    const b = await H.page.evaluate(BELOW);
    console.log(place, 'from below:', JSON.stringify(b));
    await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tg/out/below_' + place + '.png');
    console.log(place, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '));
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
