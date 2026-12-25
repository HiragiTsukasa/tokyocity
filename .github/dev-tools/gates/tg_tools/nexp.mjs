// experiment: lattice level sets / tolerances → histogram of n and base triangles per cell
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const LAT = await import('/home/user/tokyocity/js/lattice.js');
const PLACES = { tokyo: [35.68140, 139.76555], ginza: [35.6717, 139.7650], koto: [35.6727, 139.8170], setagaya: [35.6465, 139.6530], shibuya: [35.6595, 139.7005], ochanomizu: [35.70030, 139.76530], tama: [35.62470, 139.42350], takao: [35.63230, 139.26990], okutama: [35.8093, 139.0967] };
const K = 8, HALF = 3;
const t = await makeTerrain();
const PXC = t.pixelsPerCell(K);
const SETS = {
  D: { L: [2, 4, 8, 16, 32, 64], T: [0.75, 0.75, 0.75, 1.25, 2.0], O: 0.08 },
  F: { L: [2, 4, 8, 16, 32, 64], T: [0.75, 0.75, 0.75, 1.25, 2.0], O: 0.05 },
  G: { L: [2, 4, 8, 16, 32, 64], T: [0.6, 0.6, 0.6, 1.0, 2.0], O: 0.08 },
  H: { L: [2, 4, 8, 16, 32, 64], T: [0.6, 0.6, 0.6, 1.0, 1.5], O: 0.08 },
  I: { L: [4, 8, 16, 32, 64], T: [0.75, 0.75, 1.25, 2.0], O: 0.08 },
};
function choose(win, I0, J0, PX, S) {
  const d = win.data, vd = win.voids, w = win.w, o0 = (J0 - win.j0) * w + (I0 - win.i0);
  let valid = 0;
  for (let j = 0; j < PX; j++) { const o = o0 + j * w; for (let i = 0; i < PX; i++) if (vd[o + i] !== 1) valid++; }
  if (valid < PX * PX * 0.06) return S.L[0];
  const allow = valid * S.O, NODES = new Float32Array(65 * 65);
  for (let lv = 0; lv < S.L.length - 1; lv++) {
    const n = S.L[lv], s = PX / n, N1 = n + 1, tol = S.T[lv];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) NODES[j * N1 + i] = LAT.nodeHeight(win, I0 + i * s, J0 + j * s, Math.min(s, 16));
    let over = 0; const inv = 1 / s;
    for (let qj = 0; qj < n; qj++) for (let qi = 0; qi < n; qi++) {
      const k = qj * N1 + qi, h00 = NODES[k], h10 = NODES[k + 1], h01 = NODES[k + N1], h11 = NODES[k + N1 + 1];
      for (let b = 0; b < s; b++) { const o = o0 + (qj * s + b) * w + qi * s, fv = (b + 0.5) * inv;
        for (let a = 0; a < s; a++) { if (vd[o + a] === 1) continue; const fu = (a + 0.5) * inv;
          const e = (fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01)) - d[o + a];
          if (e > tol || e < -tol) over++; } }
    }
    if (over <= allow) return n;
  }
  return S.L[S.L.length - 1];
}
for (const name of Object.keys(PLACES)) {
  const [lat, lon] = PLACES[name], c = geo.lonLatToWorld(lon, lat);
  const gx0 = Math.floor(geo.lonToTileX(lon) * K) - HALF, gy0 = Math.floor(geo.latToTileY(lat) * K) - HALF, NC = HALF * 2 + 1;
  await load(t, c.x - 1500, c.z - 1500, c.x + 1500, c.z + 1500);
  let line = name.padEnd(11);
  for (const sn of Object.keys(SETS)) {
    const S = SETS[sn], hist = {}; let tris = 0, lines = 0;
    for (let gy = gy0; gy < gy0 + NC; gy++) for (let gx = gx0; gx < gx0 + NC; gx++) {
      const w = t.windowPx(gx * PXC - 20, gy * PXC - 20, PXC + 40, PXC + 40);
      const n = choose(w, gx * PXC, gy * PXC, PXC, S); hist[n] = (hist[n] || 0) + 1; tris += 2 * n * n; lines += n;
    }
    line += ` | ${sn}: ` + S.L.map((n) => (hist[n] || 0)).join('/') + ` tri ${(tris / NC / NC).toFixed(0)} lin ${(lines / NC / NC).toFixed(1)}`;
  }
  console.log(line);
}
