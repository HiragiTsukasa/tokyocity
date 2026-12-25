// the wall triangles that hang over a street: which building, how it was opened (t.cv), and which of its corners were lifted
module.exports = async (H, page, u, args) => {
  for (const s of args.filter((v) => /^-?[\d.]+,-?[\d.]+/.test(v))) {
    const [x, z] = s.split(',').map(Number);
    const r = await page.evaluate(([x, z]) => {
      const G = window.__tw, W = G.world, pl = G.plateau, y0 = W.terrainY(x, z), out = [];
      for (const t of pl._shown) { const h = t.hm; if (x < h.x0 - 5 || x > h.x1 + 5 || z < h.z0 - 5 || z > h.z1 + 5) continue;
        for (let k = 0; k < t.meshes.length; k++) { const m = t.meshes[k], g = m.geometry, P = g.attributes.position.array, idx = g.index ? g.index.array : null, bid = t.bids[k]; if (!bid) continue; m.updateMatrixWorld(); const e = m.matrixWorld.elements, n = (idx ? idx.length : P.length / 3) / 3;
          for (let f = 0; f < n; f++) { const v = [0, 1, 2].map((q) => { const i = idx ? idx[f * 3 + q] : f * 3 + q; return [P[i * 3] + e[12], P[i * 3 + 1] + e[13], P[i * 3 + 2] + e[14], i]; });
            const X0 = Math.min(v[0][0], v[1][0], v[2][0]) - 0.4, X1 = Math.max(v[0][0], v[1][0], v[2][0]) + 0.4, Z0 = Math.min(v[0][2], v[1][2], v[2][2]) - 0.4, Z1 = Math.max(v[0][2], v[1][2], v[2][2]) + 0.4; if (x < X0 || x > X1 || z < Z0 || z > Z1) continue;
            const lo = Math.min(v[0][1], v[1][1], v[2][1]); if (lo > y0 + 2.5) continue; const i = bid[v[0][3]];
            // distance of the point to the triangle's plane
            const a = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], b = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]], N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], L = Math.hypot(...N) || 1, d = Math.abs((x - v[0][0]) * N[0] + (y0 + 1.2 - v[0][1]) * N[1] + (z - v[0][2]) * N[2]) / L; if (d > 0.8 || Math.abs(N[1] / L) > 0.6) continue;
            out.push({ bld: i, cv: t.cv ? t.cv[i] : null, baseY: t.y0 ? +t.y0[i].toFixed(2) : null, corners: v.map((q) => ({ at: [+q[0].toFixed(1), +q[2].toFixed(1)], aboveStreet: +(q[1] - y0).toFixed(2), openCell: pl.openAt(q[0], q[2]), near: pl.openNear(q[0], q[2]) })) }); } } }
      return { street: +y0.toFixed(2), open: pl.openAt(x, z), n: out.length, tris: out.slice(0, 4) };
    }, [x, z]);
    console.log(s, JSON.stringify(r));
  }
};
