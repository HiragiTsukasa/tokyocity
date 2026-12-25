// Close-up screenshots of how real buildings stand on the ground: the tallest foundation walls, the deepest sunk
// street fronts, the ways cut through buildings / roofs opened below.
// usage: node closeup.js <name> <place|lat,lon> [--q high] [--kind skirt|sunk|open|float] [--n 4] [--r 250] [--dist 14] [--mobile] [--extra query]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 1100, height: 700 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=1&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 300000);
    const s = await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const list = await H.page.evaluate(async ([kind, N, R, DIST]) => {
      const G = window.__tw, pl = G.plateau, w = G.world, p = G.player.pos, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), out = [];
      for (const t of pl._shown) {
        const B = t.bld, sg = t.segs, sb = t.segb, nb = B.length / 12;
        for (let i = 0; i < nb; i++) {
          const o = i * 12, cnt = B[o + 9];
          if (B[o + 4] < 2.2) continue;
          if (Math.hypot(B[o + 5] - p.x, B[o + 6] - p.z) > R) continue;
          const cv = t.cv ? t.cv[i] : 0;
          if (kind === 'open') {
            if (cv < 2 || !t.y0) continue;
            // look along the longest street through / under it: from outside the box towards its middle
            out.push({ score: (t.y0[i] - t.yg[i]), cv, x: (B[o] + B[o + 2]) / 2, z: (B[o + 1] + B[o + 3]) / 2, w: B[o + 2] - B[o], d: B[o + 3] - B[o + 1], top: B[o + 4], seat: t.seat[i], y0: t.y0[i], yg: t.yg[i], box: true });
            continue;
          }
          if (cv === 2) continue;
          for (let k = B[o + 8]; k < B[o + 8] + cnt; k++) {
            const ax = sg[k * 4] + t.ox, az = sg[k * 4 + 1] + t.oz, bx = sg[k * 4 + 2] + t.ox, bz = sg[k * 4 + 3] + t.oz, l = Math.hypot(bx - ax, bz - az);
            if (l < 3) continue;
            const nx = (bz - az) / l, nz = (ax - bx) / l, mx = (ax + bx) / 2, mz = (az + bz) / 2;
            // free view from DIST out?
            const ex = mx + nx * DIST, ez = mz + nz * DIST;
            if (pl.footAt(ex, ez) || pl.footAt(mx + nx * DIST * 0.5, mz + nz * DIST * 0.5) || pl.footAt(mx + nx * 2, mz + nz * 2) || !w.cellAt(ex, ez)) continue;
            const foot = t.seat[i] + sb[k], lo = t.runLo[k], hi = t.runHi[k];
            if (!(lo < Infinity)) continue;
            const gOut = w.terrainY(mx + nx * 0.6, mz + nz * 0.6) + w.kerbAt(mx + nx * 0.6, mz + nz * 0.6);
            let score = kind === 'skirt' ? (foot - lo) * Math.min(1, l / 6) : kind === 'float' ? (foot - gOut) : (gOut - foot) * Math.min(1, l / 6);
            let line = NaN, dem = NaN;
            if (kind === 'sunkfront' || kind === 'floatfront') {
              // a street front: a street or footway within 3 m of its edge; the real ground line of the wall as seated
              const ways = t._cw || (t._cw = pl._ways(t, 30)); let front = false;
              for (let q = 0; q < ways.length && !front; q += 7) { if (ways[q + 5] === 1) continue; const wx = ways[q], wz = ways[q + 1], ex2 = ways[q + 2] - wx, ez2 = ways[q + 3] - wz, l2 = ex2 * ex2 + ez2 * ez2; let u = l2 > 0 ? ((mx - wx) * ex2 + (mz - wz) * ez2) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; if (Math.hypot(mx - wx - ex2 * u, mz - wz - ez2 * u) <= ways[q + 4] + 3) front = true; }
              if (!front || G.terrain.qualityAt(mx, mz) !== 3) continue;
              const tb = pl._trueY(t, i); dem = G.terrain.heightAt(mx, mz); line = Math.max(dem, tb + sb[k]) + (t.seat[i] - tb);
              score = (kind === 'sunkfront' ? gOut - line : line - gOut) * Math.min(1, l / 5);
            }
            out.push({ score, cv, x: mx, z: mz, nx, nz, l, foot, lo, hi, gOut, line, dem, top: B[o + 4], seat: t.seat[i], move: t.seat[i] - pl._trueY(t, i), how: t.how[i], i, key: t.key });
          }
        }
      }
      out.sort((a, b) => b.score - a.score);
      // one wall per building, spread out
      const pick = [];
      for (const e of out) { if (pick.length >= N) break; if (pick.some((q) => Math.hypot(q.x - e.x, q.z - e.z) < 18)) continue; const ll = geo.worldToLonLat(e.x, e.z); e.lat = +ll.lat.toFixed(6); e.lon = +ll.lon.toFixed(6); pick.push(e); }
      return pick;
    }, [opt('kind', 'skirt'), +opt('n', 4), +opt('r', 250), +opt('dist', 14)]);
    const st = await H.stat();
    console.log(name, 'settle', s, 'calls', st.calls, 'tris', st.tris, JSON.stringify(await H.page.evaluate(() => { const p = window.__tw.plateau, S = p.stats; return { seating: p.seating(), skirts: S.skirts, skirtCut: S.skirtCut, writes: S.skirtWrites, reseats: S.reseats, reopened: S.reopened, msSeat: Math.round(S.msSeat), msSeatMax: +S.msSeatMax.toFixed(1), canopies: S.canopies }; })));
    let k = 0;
    for (const e of list) {
      const info = await H.page.evaluate(([e, DIST]) => {
        const G = window.__tw, w = G.world;
        G.followCam.update = () => {};
        let ex, ez, ty;
        if (e.box) { const along = e.w >= e.d; ex = e.x + (along ? 0 : e.w / 2 + DIST); ez = e.z + (along ? e.d / 2 + DIST : 0); ty = e.yg + 2; }
        else { ex = e.x + e.nx * DIST + e.nz * DIST * 0.35; ez = e.z + e.nz * DIST - e.nx * DIST * 0.35; ty = (e.line === e.line ? Math.min(e.line, e.gOut) : Math.min(e.foot, e.gOut)) + 1.2; }
        const ey = w.terrainY(ex, ez) + 1.7;
        G.camera.position.set(ex, ey, ez); G.camera.up.set(0, 1, 0); G.camera.lookAt(e.x, ty, e.z);
        return { eye: [+ex.toFixed(1), +ey.toFixed(2), +ez.toFixed(1)] };
      }, [e, +opt('dist', 14)]);
      await H.page.waitForTimeout(900);
      const f = '/tmp/claude-0/s/543019230490/scratchpad/tb/shots/' + name + '_' + k + '.png';
      await H.shot(f);
      const r = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);
      console.log(' ', k, e.lat + ',' + e.lon, JSON.stringify(Object.fromEntries(Object.entries(e).filter(([q]) => !['x', 'z', 'nx', 'nz', 'lat', 'lon', 'key', 'i', 'box'].includes(q)).map(([q, v]) => [q, r(v)]))), f);
      k++;
    }
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   ')); if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
