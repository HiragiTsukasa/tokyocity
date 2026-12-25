// dv.js name:lat:lon,… [--kind rail|motor] [--n 2] [--out dir] [--desktop]: pictures of raised decks from places with a free line of sight: _e = eye level on a street, _u = from above
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, OUT = opt('out', '../shots');
(async () => {
  const H = await G.start({ mobile: !a.includes('--desktop'), dpr: +opt('dpr', 1.5) }); let first = true;
  for (const s of a[0].split(',')) {
    const [n, lat, lon, kind] = s.split(':');
    if (first) { await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 400000); first = false; await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill, #minimap, #stick, [class*=stick], [id*=joy] { display: none !important }' }); }
    else await H.page.evaluate(async (p) => { const g = await window.__gate_geo(), w = g.lonLatToWorld(p[1], p[0]), G = window.__tw, m = w; G.followCam.update = window.__fcu; G.player.teleport(m.x, m.z, 0); }, [+lat, +lon]);
    await H.page.waitForTimeout(2500); await H.settle(240000, 6);
    for (const mode of ['e', 'u']) {
      const r = await H.page.evaluate(async ([lat, lon, kind, mode]) => {
        const G = window.__tw, W = G.world, P = G.plateau, geo = await window.__gate_geo(), c = geo.lonLatToWorld(+lon, +lat);
        if (!window.__fcu) window.__fcu = G.followCam.update.bind(G.followCam);
        const D = []; for (const e of W.cells.values()) for (const d of e.decks) if (!d.ring && (kind === 'motor' ? d.motor : kind === 'path' ? d.path : kind === 'road' ? !d.path && !d.rail && !d.motor : d.rail)) for (let k = 0; k + 3 < d.pts.length; k += 2) { const l = Math.hypot(d.pts[k + 2] - d.pts[k], d.pts[k + 3] - d.pts[k + 1]); for (let q = 0; q < l; q += 12) { const t = q / l, x = d.pts[k] + (d.pts[k + 2] - d.pts[k]) * t, z = d.pts[k + 1] + (d.pts[k + 3] - d.pts[k + 1]) * t; D.push([Math.hypot(x - c.x, z - c.z), x, d.ey[k / 2] + (d.ey[k / 2 + 1] - d.ey[k / 2]) * t, z, (d.pts[k + 2] - d.pts[k]) / l, (d.pts[k + 3] - d.pts[k + 1]) / l]); } }
        D.sort((p, q) => p[0] - q[0]);
        const top = (x, z) => { let h = -99; for (const t of P._shown) { const m = t.hm; if (x < m.x0 || x >= m.x1 || z < m.z0 || z >= m.z1) continue; const v = m.data[Math.floor((z - m.z0) / m.res) * m.nx + Math.floor((x - m.x0) / m.res)] & 32767; if (v) h = Math.max(h, W.terrainY(x, z) + (v - 1) / 10); } return h; };
        const free = (A, B) => { const L = Math.hypot(B[0] - A[0], B[2] - A[2]), N = Math.ceil(L / 1.5); for (let i = 0; i < N - 2; i++) { const t = i / N; if (top(A[0] + (B[0] - A[0]) * t, A[2] + (B[2] - A[2]) * t) > A[1] + (B[1] - A[1]) * t - 0.5) return false; } return true; };
        for (const [, x, y, z, ux, uz] of D.slice(0, 400)) {
          if (mode === 'u') { for (const [al, si, up] of [[30, 14, 12], [-30, 14, 12], [30, -14, 12], [-30, -14, 12], [22, 6, 9], [-22, 6, 9]]) { const A = [x + ux * al + uz * si, y + up, z + uz * al - ux * si]; if (free(A, [x, y + 1, z])) return { A, B: [x, y, z] }; } }
          else for (let q = 0; q < 16; q++) for (const R of [32, 24, 42]) { const an = q * Math.PI / 8, X = x + Math.cos(an) * R, Z = z + Math.sin(an) * R; if (Math.abs(Math.cos(an) * ux + Math.sin(an) * uz) > 0.8 || W.isBlocked(X, Z, 0.4) || (W.isWater && W.isWater(X, Z))) continue; const g = W.terrainY(X, Z), A = [X, g + 1.6, Z]; if (y - g > 3 && W.roofY(X, Z, g + 1) > g + 30 && free(A, [x, y - 1, z])) return { A, B: [x, y - 0.5, z] }; }
        }
        return null;
      }, [lat, lon, kind || 'rail', mode]);
      if (!r) { console.log(n, mode, 'no free view'); continue; }
      await H.page.evaluate((r) => { const G = window.__tw; if (G.player.model) G.player.model.visible = false; G.followCam.update = () => {}; G.camera.position.set(...r.A); G.camera.lookAt(...r.B); G.camera.updateMatrixWorld(); }, r);
      await H.page.waitForTimeout(3500); await H.page.screenshot({ path: `${OUT}/d_${n}_${mode}.png` });
      console.log(n, mode, 'cam', r.A.map((v) => v.toFixed(1)).join(','), 'to', r.B.map((v) => v.toFixed(1)).join(','), 'errors', H.errs().length);
    }
  }
  console.log('done errors', H.errs().length); await H.close(); process.exit(0);
})().catch((e) => { console.log('FAILED', e.stack); process.exit(1); });
