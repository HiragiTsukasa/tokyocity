// roam.js <name> <place|lat,lon> [--plateau 1] [--mobile] [--walks 300] [--seed 1] : the real Player.update() with the keys held down
//  1. walks from ways near water / railways, most of them straight at the edge: does he get into the water, fall or climb?
//  2. along every way with a bridge or near water or a railway: does he come through, at the height of the bridge?
//  3. the camera at the end of the walks: above the ground / the water, sight line free of the ground?
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: flag('mobile'), viewport: { width: 420, height: 300 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 6); await H.page.waitForTimeout(800);
    const r = await H.page.evaluate(([WALKS, seed]) => {
      const G = window.__tw, W = G.world, p = G.player, cam = G.followCam, keep = { x: p.pos.x, z: p.pos.z, input: G.input, yaw: cam.yaw };
      let s = seed * 7919; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
      const cells = [...W.cells.values()].filter((c) => c.group && c.group.parent && c.lat);
      const near = (c, x, z) => { let b = 1e9, q = null; for (const S of c.shores || []) if (S.face >= 0) for (let i = 0; i < S.n; i++) { const d = Math.hypot(S.p[i * 2] - x, S.p[i * 2 + 1] - z); if (d < b) { b = d; q = [S.p[i * 2], S.p[i * 2 + 1], 'water']; } }
        for (const L of c.tracks || []) if (L.pts) for (let i = 0; i < L.pts.length; i += 2) { const d = Math.hypot(L.pts[i] - x, L.pts[i + 1] - z); if (d < b) { b = d; q = [L.pts[i], L.pts[i + 1], 'rail']; } } return q && b < 90 ? q : null; };
      const inp = { enabled: true, move: { x: 0, y: 1 }, run: true, look: { x: 0, y: 0 }, consumeLook: () => ({ x: 0, y: 0, dx: 0, dy: 0 }), consumeZoom: () => 0 };
      G.input = inp;
      const out = { walks: 0, steps: 0, wet: 0, fell: 0, climbed: 0, nan: 0, trapped: 0, toWater: 0, toRail: 0, atEdge: 0, list: [], ways: 0, km: 0, bridges: 0, stalled: 0, off: 0, wayList: [], cams: 0, camLow: 0, camHid: 0, camList: [] };
      const step = (dt) => { const y0 = p.terrainY, x0 = p.pos.x, z0 = p.pos.z; p.update(dt); out.steps++; const y = p.terrainY, note = (k) => { out[k]++; if (out.list.length < 40) out.list.push([k, +x0.toFixed(1), +z0.toFixed(1), +y0.toFixed(2), +p.pos.x.toFixed(1), +p.pos.z.toFixed(1), +y.toFixed(2)]); };
        if (!(y === y) || !(p.pos.x === p.pos.x)) { note('nan'); return false; } if (W.isWater(p.pos.x, p.pos.z)) { note('wet'); return false; } if (y - y0 > 0.66) note('climbed'); if (y0 - y > 0.72) note('fell'); return true; };
      const ways = []; for (const c of cells) for (const rd of c.roads) if (!rd.tunnel && !rd.elev && rd.cls !== 'motorway' && rd.cls !== 'rail' && rd.cls !== 'transit' && rd.sub !== 'platform' && rd.pts.length > 3) ways.push([c, rd]);
      const px = keep.x, pz = keep.z, rdy = (x, z) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every((o) => W.isReadyAt(x + o[0], z + o[1])), inside = (x, z) => Math.hypot(x - px, z - pz) < 260 && rdy(x, z);
      for (let k = 0, t = 0; k < WALKS && t < WALKS * 20; t++) {
        const [c, rd] = ways[Math.floor(rnd() * ways.length)], n = rd.pts.length >> 1, i = Math.floor(rnd() * n), x = rd.pts[i * 2], z = rd.pts[i * 2 + 1];
        if (!inside(x, z) || W.isBlocked(x, z, 0.4, true)) continue;
        const q = near(c, x, z); if (!q && rnd() < 0.8) continue;
        k++; out.walks++;
        p.teleport(x, z, 0);
        let yaw = q ? Math.atan2(q[0] - x, -(q[1] - z)) + (rnd() - 0.5) * 0.8 : rnd() * 6.283;
        if (q) out[q[2] === 'rail' ? 'toRail' : 'toWater']++;
        let still = 0;
        for (let j = 0; j < 260; j++) { cam.yaw = yaw; if (!step(0.05)) break; if (p.speed < 0.15) { if (++still === 8) { yaw += (rnd() < 0.5 ? 1 : -1) * (0.7 + rnd()); still = 0; out.atEdge++; } } else still = 0; if (j % 40 === 39) yaw += (rnd() - 0.5) * 0.9; }
        const ex = p.pos.x, ez = p.pos.z; let far = 0;
        for (let d = 0; d < 8 && far < 1; d++) { p.teleport(ex, ez, 0); for (let j = 0; j < 14; j++) { cam.yaw = d * Math.PI / 4; p.update(0.05); } far = Math.max(far, Math.hypot(p.pos.x - ex, p.pos.z - ez)); }
        if (far < 0.6 && rdy(ex, ez)) { out.trapped++; if (out.list.length < 40) { p.teleport(ex, ez, 0); const w = []; for (let d = 0; d < 8; d++) { const nx = ex + Math.sin(d * Math.PI / 4) * 0.2, nz = ez - Math.cos(d * Math.PI / 4) * 0.2, q = W.collide(nx, nz, p.radius, p.terrainY); w.push(W.isReadyAt(nx, nz) ? (q.stop ? 'STOP' : Math.hypot(q.x - nx, q.z - nz).toFixed(2)) + '/' + W.terrainY(nx, nz).toFixed(2) + '/' + W.floorY(nx, nz, p.terrainY).toFixed(2) : 'notready'); } out.list.push(['trapped', +ex.toFixed(1), +ez.toFixed(1), +p.terrainY.toFixed(2), 'ready', W.isReadyAt(ex, ez), 'wet', W._wetAt(ex, ez), 'start', +x.toFixed(1), +z.toFixed(1), w.join(' ')]); } }
        if (k % 4 === 0) { // the camera here, looking around
          p.teleport(ex, ez, 0);
          for (let d = 0; d < 6; d++) for (const pt of [0.12, 0.5]) { cam.yaw = d * Math.PI / 3; if (cam.pitch !== undefined) cam.pitch = pt; if (cam.snap) cam.snap(); for (let j = 0; j < 6; j++) cam.update(0.1);
            const q = G.camera.position; out.cams++;
            let g = W.terrainY(q.x, q.z); const cc = W._cellAt(q.x, q.z); if (cc) { const b = W._bedOf ? W._bedOf(cc, q.x, q.z) : NaN; if (b === b) g = b; }
            if (W.isWater(q.x, q.z)) g = -1e9;
            if (q.y < g + 0.05) { out.camLow++; if (out.camList.length < 12) out.camList.push(['low', +q.x.toFixed(1), +q.y.toFixed(2), +q.z.toFixed(1), +g.toFixed(2), 'from', +ex.toFixed(1), +ez.toFixed(1)]); }
          }
        }
      }
      // along the ways
      for (const [c, rd] of ways) {
        const pt = rd.pts, n = pt.length >> 1, parts = rd.parts || [rd], br = parts.some((q) => q.ey);
        let below = false; if (!br) { for (let i = 0; i + 1 < n && !below; i++) { const l = Math.hypot(pt[i * 2 + 2] - pt[i * 2], pt[i * 2 + 3] - pt[i * 2 + 1]), m = Math.max(1, Math.ceil(l / 2)); for (let k = 0; k <= m && !below; k++) { const x = pt[i * 2] + (pt[i * 2 + 2] - pt[i * 2]) * k / m, z = pt[i * 2 + 1] + (pt[i * 2 + 3] - pt[i * 2 + 1]) * k / m; if (W._decksAt(x, z, W.terrainY(x, z), 0).roof < Infinity) below = true; } } }
        if (!br && !below && !(rnd() < 0.25)) continue;
        if (![0, n - 1].every((i) => inside(pt[i * 2], pt[i * 2 + 1])) || rd.len < 5) continue;
        out.ways++; out.km += rd.len / 1000; if (br) out.bridges++; if (below) out.below = (out.below || 0) + 1;
        p.teleport(pt[0], pt[1], 0);
        let ok = true, low = 0;
        for (let i = 1; i < n && ok; i++) {
          const tx = pt[i * 2], tz = pt[i * 2 + 1]; let best = Math.hypot(tx - p.pos.x, tz - p.pos.z), stall = 0;
          for (let g = 0; best > 0.9 && g < 6000; g++) { cam.yaw = Math.atan2(tx - p.pos.x, -(tz - p.pos.z)); if (!step(0.05)) { ok = false; break; } const d = Math.hypot(tx - p.pos.x, tz - p.pos.z); if (d < best - 0.02) { best = d; stall = 0; } else if (++stall > 80) { ok = false; break; } }
        }
        if (!ok) { out.stalled++;
          let why = ''; { const x = p.pos.x, z = p.pos.z, y = p.terrainY; let k = 1, tx = pt[2], tz = pt[3], bd = 1e9; for (let i = 0; i + 1 < n; i++) { const ax = pt[i * 2], az = pt[i * 2 + 1], ex = pt[i * 2 + 2] - ax, ez = pt[i * 2 + 3] - az, L = ex * ex + ez * ez || 1; let t = ((x - ax) * ex + (z - az) * ez) / L; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(ax + ex * t - x, az + ez * t - z); if (d < bd) { bd = d; tx = pt[i * 2 + 2]; tz = pt[i * 2 + 3]; } }
            const l = Math.hypot(tx - x, tz - z) || 1, nx = x + (tx - x) / l * 0.4, nz = z + (tz - z) / l * 0.4; const f = W._fencePush(nx, nz, p.radius, y), kp = W._keep(nx, nz, y); why = 'bld ' + W.isBlocked(nx, nz, p.radius) + ' fence ' + !!f + ' keep ' + (kp ? (kp.stop ? 'STOP' : 'push') : 'no') + ' y ' + y.toFixed(2) + '->' + W.floorY(nx, nz, y).toFixed(2) + ' terr ' + W.terrainY(nx, nz).toFixed(2); }
          if (out.wayList.length < 30) out.wayList.push(['why', why, 'to', +pt[n * 2 - 2].toFixed(1), +pt[n * 2 - 1].toFixed(1)]); if (out.wayList.length < 30) out.wayList.push([br ? 'BRIDGE' : below ? 'BELOW' : 'way', rd.cls, rd.sub || '', rd.name || '', +p.pos.x.toFixed(1), +p.pos.z.toFixed(1), +p.terrainY.toFixed(2), 'wet', W.isWater(p.pos.x, p.pos.z), 'len', Math.round(rd.len)]); }
        if (br) { for (const q of parts) if (q.ey && !q.skip) { const m = (q.ey.length >> 1), x = q.pts[m * 2], z = q.pts[m * 2 + 1], y = W.floorY(x, z, q.ey[m] + 0.2); if (Math.abs(y - q.ey[m]) > 0.15) { out.off++; if (out.wayList.length < 30) out.wayList.push(['height', +x.toFixed(1), +z.toFixed(1), +y.toFixed(2), +q.ey[m].toFixed(2)]); } } }
      }
      G.input = keep.input; p.teleport(keep.x, keep.z, 0); out.km = +out.km.toFixed(2);
      return out;
    }, [+opt('walks', 300), +opt('seed', 1)]);
    const { list, wayList, camList, ...n } = r;
    console.log(name, JSON.stringify(n)); for (const l of list) console.log('   ', JSON.stringify(l)); for (const l of wayList) console.log('   ', JSON.stringify(l)); for (const l of camList) console.log('   cam', JSON.stringify(l));
    console.log(name, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '));
  } catch (e) { console.log(name, 'EXC', String(e && e.message || e).slice(0, 400)); code = 1; }
  await H.close(); process.exit(code);
})();
