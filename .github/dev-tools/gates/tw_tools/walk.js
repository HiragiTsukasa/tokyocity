// pictures from where somebody can stand: on the nearest bridge (looking up and down the river over the railing) and on the bank.
// usage: node walk.js <name> <place|lat,lon> [--q mid] [--mobile] [--plateau 0] [--bank n] [--bridge n] [--hi]  (--hi: also an oblique view of the same spot)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
const OUT = '/tmp/claude-0/s/543019230490/scratchpad/tw/shots/';
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ root: opt('root', undefined), mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 1100, height: 700 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}`, 300000);
    const s = await H.settle(300000, 4);
    await H.page.waitForTimeout(800);
    const spots = await H.page.evaluate(async ([lat, lon, nBank, nBridge]) => {
      const G = window.__tw, W = G.world, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), o = geo.lonLatToWorld(lon, lat), out = [];
      const br = [], bk = [];
      for (const c of W.cells.values()) {
        for (const d of c.decks) {
          if (d.rail || d.ring || !d.rd) continue;
          const p = d.pts; let L = 0; for (let i = 0; i + 1 < d.rd.over.length; i++) if (d.rd.over[i]) L += Math.hypot(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]);
          if (L < 5) continue;
          let r = 0; for (let i = 0; i + 1 < d.rd.over.length; i++) if (d.rd.over[i]) { const l = Math.hypot(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]); if (r + l >= L / 2) { const t = (L / 2 - r) / l, x = p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, z = p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t; br.push({ x, z, dx: (p[i * 2 + 2] - p[i * 2]) / l, dz: (p[i * 2 + 3] - p[i * 2 + 1]) / l, l: d.l, r: d.r, D: Math.hypot(x - o.x, z - o.z), y: d.ey[i], cls: d.rd.cls, L }); break; } r += l; }
        }
        for (const S of c.shores) {
          if (S.face < 0 || S.face >= 5) continue;
          for (let i = 0; i + 1 < S.n; i++) {
            const ax = S.p[i * 2], az = S.p[i * 2 + 1], ex = S.p[i * 2 + 2] - ax, ez = S.p[i * 2 + 3] - az, l = Math.hypot(ex, ez); if (l < 0.5) continue;
            for (let q = 1.5; q < l; q += 6) { const x = ax + ex * q / l + ez / l * 1.3, z = az + ez * q / l - ex / l * 1.3; bk.push({ x, z, dx: ex / l, dz: ez / l, nx: -ez / l, nz: ex / l, D: Math.hypot(x - o.x, z - o.z), lv: S.lv[i], face: S.face }); }
          }
        }
      }
      br.sort((p, q) => p.D - q.D); bk.sort((p, q) => p.D - q.D);
      const used = [];
      for (const b of br) { if (out.length >= nBridge) break; if (used.some((u) => Math.hypot(u.x - b.x, u.z - b.z) < 25)) continue; used.push(b); out.push({ kind: 'bridge', ...b }); }
      let n = 0;
      for (const b of bk) { if (n >= nBank) break; if (W.isBlocked(b.x, b.z, 0.4, true)) continue; const c = W.collide(b.x, b.z, 0.35); if (Math.hypot(c.x - b.x, c.z - b.z) > 0.05) continue; if (used.some((u) => Math.hypot(u.x - b.x, u.z - b.z) < 40)) continue; used.push(b); n++; out.push({ kind: 'bank', ...b }); }
      return out;
    }, [lat, lon, +opt('bank', 1), +opt('bridge', 1)]);
    console.log(name, 'settle', s, JSON.stringify(spots.map((s) => [s.kind, +s.x.toFixed(1), +s.z.toFixed(1), s.y && +s.y.toFixed(2), s.lv !== undefined && +s.lv.toFixed(2), +s.D.toFixed(0), s.cls || s.face])));
    let k = 0;
    for (const s of spots) {
      const views = s.kind === 'bridge' ? [1, -1] : [1];
      for (const v of views) {
        const info = await H.page.evaluate(async ([s, v]) => {
          const G = window.__tw, W = G.world;
          let x = s.x, z = s.z, dx, dz;
          if (s.kind === 'bridge') { const nx = s.dz * v, nz = -s.dx * v, off = (v > 0 ? s.l : s.r) - 0.45; x += nx * off; z += nz * off; dx = nx; dz = nz; }
          else { dx = s.dx * 0.75 + s.nx * 0.65; dz = s.dz * 0.75 + s.nz * 0.65; }
          const yaw = Math.atan2(dx, -dz);
          G.player.teleport(x, z, yaw); G.followCam.yaw = yaw; if (G.followCam.pitch !== undefined) G.followCam.pitch = s.kind === 'bridge' ? 0.3 : 0.32; if (G.followCam.snap) G.followCam.snap();
          return { want: [+x.toFixed(1), +z.toFixed(1)], at: [+G.player.pos.x.toFixed(1), +G.player.pos.z.toFixed(1)], y: +G.player.groundY.toFixed(2), terr: +W.terrainY(G.player.pos.x, G.player.pos.z).toFixed(2), floor: +W.floorY(G.player.pos.x, G.player.pos.z).toFixed(2) };
        }, [s, v]);
        await H.page.waitForTimeout(1500);
        const f = `${OUT}${name}_${s.kind}${k}.png`; await H.shot(f); const st = await H.stat();
        console.log('  ', s.kind, JSON.stringify(info), 'calls', st.calls, 'tris', st.tris, f); k++;
      }
      if (flag('hi')) {
        await H.page.evaluate(([s]) => {
          const G = window.__tw; G._cu = G._cu || G.followCam.update; G.followCam.update = () => {};
          const nx = s.kind === 'bridge' ? s.dz : s.dx, nz = s.kind === 'bridge' ? -s.dx : s.dz, y = G.world.floorY(s.x, s.z);
          G.camera.position.set(s.x - nx * 45 + nz * 25, y + 32, s.z - nz * 45 - nx * 25); G.camera.up.set(0, 1, 0); G.camera.lookAt(s.x + nx * 25, y - 4, s.z + nz * 25);
        }, [s]);
        await H.page.waitForTimeout(1200);
        const f = `${OUT}${name}_${s.kind}${k}_hi.png`; await H.shot(f); const st = await H.stat(); console.log('   oblique calls', st.calls, 'tris', st.tris, f); k++;
        await H.page.evaluate(() => { const G = window.__tw; G.followCam.update = G._cu; G._cu = null; });
      }
    }
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   ')); if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
