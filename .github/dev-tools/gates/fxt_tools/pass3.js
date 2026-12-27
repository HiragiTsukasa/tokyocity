// (copy of the reviewer's pass2.js: own checkout, FAIL when more streets are stalled than before)
// pass2.js <name> <lat> <lon> [q] [--mobile]: (A) the baseline street-passability bot (same rules as gate/tools/t_pass.js) and
// (B) the same streets, plus bridges, walked with the REAL step function of the player (player._hop with the height of the feet),
// both directions, second opinion by a flood fill with the real steps. Pictures of the places where B stalls.
const fs = require('fs'), path = require('path');
const S = '/tmp/claude-0/s/543019230490/scratchpad';
const { start } = require(S + '/gate/tools/g.js');
const a = process.argv.slice(2), name = a[0], lat = a[1], lon = a[2], q = a[3] && !a[3].startsWith('--') ? a[3] : 'mid';
const TAG = process.env.TAG || 'x', BASE = { marunouchi: 0, ginza: 0, nishishinjuku: 0, kabukicho: 0, shibuya: 3, setagaya: 0, hachioji: 0, okutama: 1 };   // stalled streets that were there before
const BOT_A = fs.readFileSync(S + '/gate/tools/t_pass.js', 'utf8').match(/const BOT = (async \(\) => \{[\s\S]*?\n\});\n\(async/)[1]
  // an underpass open to the sky lies on its own floor: this bot walks without a height, on the ground beside it. Bot B walks it with real steps.
  .replace('if (r.tunnel || r.elev', 'if (r.low) { window.__lowWays = (window.__lowWays || 0) + 1; continue; } if (r.tunnel || r.elev');
const BOT_B = async () => {
  const G = window.__tw, w = G.world, P = G.player, geo = await window.__gate.geo();
  const R = 0.35, STEP = 0.2;
  const res = { n: 0, km: 0, bridges: 0, stalled: 0, noway: 0, steps: 0, list: [], stepList: [], cls: {} };
  const y0 = (x, z) => +w.floorY(x, z) || 0;
  // follow the polyline p (flat) with real steps; returns {ok, x, z, y, maxStep}
  // (an underpass: from its own floor, not from the ground beside it)
  const under = (x, z) => { const l = w._decksAt(x, z, undefined, 0).low; return l > -1e6 ? l : +w.terrainY(x, z); };
  const follow = (p, br, low) => {
    const n = p.length >> 1; let x = p[0], z = p[1], y = low ? under(x, z) : br ? y0(x, z) : +w.terrainY(x, z);
    const s0 = w.collide(x, z, R, y); x = s0.x; z = s0.z; y = +w.floorY(x, z, y);
    let mx = 0, at = null;
    for (let i = 1; i < n; i++) {
      const tx = p[i * 2], tz = p[i * 2 + 1]; let stall = 0, best = Math.hypot(tx - x, tz - z), guard = 0;
      while (best > 0.9 && guard++ < 6000) {
        const d = Math.hypot(tx - x, tz - z), qq = P._hop(x, z, (tx - x) / d * STEP, (tz - z) / d * STEP, y);
        if (qq) { const ny = +w.floorY(qq.x, qq.z, y); const dy = Math.abs(ny - y); if (dy > mx) { mx = dy; at = [x, z, y, ny]; } x = qq.x; z = qq.z; y = ny; }
        const nd = Math.hypot(tx - x, tz - z);
        if (nd < best - 0.02) { best = nd; stall = 0; } else if (++stall > 60) return { ok: false, x, z, y, mx, at, i };
      }
    }
    return { ok: true, x, z, y, mx, at };
  };
  // flood fill with the real steps in a corridor of half width Hc around the line
  const through = (p, Hc, br) => {
    const n = p.length >> 1, C = 0.3; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]); z0 = Math.min(z0, p[i * 2 + 1]); z1 = Math.max(z1, p[i * 2 + 1]); }
    x0 -= Hc + 1; z0 -= Hc + 1; x1 += Hc + 1; z1 += Hc + 1;
    const nx = Math.ceil((x1 - x0) / C), nz = Math.ceil((z1 - z0) / C); if (nx * nz > 2e6) return null;
    const near = (x, z) => { let b = 1e9; for (let i = 0; i + 1 < n; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, L = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < b) b = d; } return b; };
    const seen = new Uint8Array(nx * nz), H = new Float32Array(nx * nz), qd = [], sx = p[0], sz = p[1], ex = p[n * 2 - 2], ez = p[n * 2 - 1];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C; if (Math.hypot(x - sx, z - sz) > 1.5) continue; const y = br ? y0(x, z) : +w.terrainY(x, z), c = w.collide(x, z, R, y); if (c.stop || Math.hypot(c.x - x, c.z - z) > 0.05) continue; seen[j * nx + i] = 1; H[j * nx + i] = y; qd.push(i, j); }
    for (let h = 0; h < qd.length; h += 2) {
      const i = qd[h], j = qd[h + 1], x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C, y = H[j * nx + i];
      if (Math.hypot(x - ex, z - ez) <= 1.5) return true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz || seen[jj * nx + ii]) continue;
        const tx = x0 + (ii + 0.5) * C, tz = z0 + (jj + 0.5) * C; if (near(tx, tz) > Hc) continue;
        const qq = P._hop(x, z, tx - x, tz - z, y); if (!qq || Math.hypot(qq.x - tx, qq.z - tz) > 0.12) continue;
        seen[jj * nx + ii] = 1; H[jj * nx + ii] = +w.floorY(tx, tz, y); qd.push(ii, jj);
      }
    }
    return false;
  };
  const why = (x, z, y, tx, tz) => { const l = Math.hypot(tx - x, tz - z) || 1, nx = x + (tx - x) / l * 0.4, nz = z + (tz - z) / l * 0.4; const f = w._fencePush(nx, nz, R, y), kp = w._keep(nx, nz, y); const D = w._decksAt(nx, nz, y, 0); return { bld: w.isBlocked(nx, nz, R, false, y), fence: !!f, keep: kp ? (kp.stop ? 'STOP' : 'push') : 'no', roof: D.roof === Infinity ? null : +(D.roof).toFixed(2), y: +y.toFixed(2), next: +w.floorY(nx, nz, y).toFixed(2), terr: +w.terrainY(nx, nz).toFixed(2), wet: w._wetAt(nx, nz) }; };
  // (every loaded cell counts here, not only those inside the gate radius around the player)
  const ready = (x, z) => { for (let a = -30; a <= 30; a += 30) for (let b = -30; b <= 30; b += 30) if (!w._cellAt(x + a, z + b)) return false; return true; };
  const keepReady = w.isReadyAt; w.isReadyAt = (x, z) => !!w._cellAt(x, z);
  for (const c of w.cells.values()) for (const r of c.roads) {
    if (r.tunnel || r.elev || !['minor', 'tertiary', 'secondary', 'primary', 'trunk'].includes(r.cls)) continue;
    if (r.len < 6) continue;
    const p = Array.from(r.pts), n = p.length >> 1;
    let rd = true; for (let i = 0; i < n && rd; i++) rd = ready(p[i * 2], p[i * 2 + 1]); if (!rd) { res.notReady = (res.notReady || 0) + 1; continue; }
    res.n++; res.km += r.len / 1000; if (r.bridge) res.bridges++;
    res.cls[r.cls] = (res.cls[r.cls] || 0) + 1;
    const back = []; for (let i = n - 1; i >= 0; i--) back.push(p[i * 2], p[i * 2 + 1]);
    const f1 = follow(p, r.bridge, r.low), f2 = follow(back, r.bridge, r.low);
    if (r.low) { res.low = (res.low || 0) + 1; if (!f1.ok || !f2.ok) res.lowStalled = (res.lowStalled || 0) + 1; }
    for (const f of [f1, f2]) if (f.mx > 0.45) { res.steps++; if (res.stepList.length < 40) { const ll = geo.worldToLonLat(f.at[0], f.at[1]); res.stepList.push({ x: +f.at[0].toFixed(1), z: +f.at[1].toFixed(1), y0: +f.at[2].toFixed(2), y1: +f.at[3].toFixed(2), cls: r.cls, name: r.name || '', bridge: !!r.bridge, lat: +ll.lat.toFixed(5), lon: +ll.lon.toFixed(5) }); } }
    if (!f1.ok || !f2.ok) {
      res.stalled++;
      const t3 = through(p, 3, r.bridge), t6 = t3 ? true : through(p, 6, r.bridge), t12 = t6 ? true : through(p, 12, r.bridge);
      if (!t12) res.noway++;
      const f = !f1.ok ? f1 : f2, L = !f1.ok ? p : back, ll = geo.worldToLonLat(f.x, f.z);
      if (res.list.length < 60) res.list.push({ x: +f.x.toFixed(2), z: +f.z.toFixed(2), y: +f.y.toFixed(2), tx: +L[f.i * 2].toFixed(1), tz: +L[f.i * 2 + 1].toFixed(1), lat: +ll.lat.toFixed(6), lon: +ll.lon.toFixed(6), cls: r.cls, name: r.name || '', bridge: !!r.bridge, low: r.low || 0, w: +r.width.toFixed(1), len: Math.round(r.len), both: !f1.ok && !f2.ok, way: t3 ? 'within 3 m' : t6 ? 'within 6 m' : t12 ? 'within 12 m' : 'NO WAY within 12 m', why: why(f.x, f.z, f.y, L[f.i * 2], L[f.i * 2 + 1]) });
    }
  }
  res.km = +res.km.toFixed(2);
  delete w.isReadyAt; if (w.isReadyAt !== keepReady) w.isReadyAt = keepReady;
  return res;
};
(async () => {
  const t0 = Date.now();
  const H = await start({ root: process.env.ROOT || S + '/wt/fix-tracks', mobile: a.includes('--mobile'), viewport: { width: 640, height: 480 }, init: fs.readFileSync(S + '/gate/tools/page_helpers.js', 'utf8') });
  const out = { name, lat, lon, q };
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&lat=${lat}&lon=${lon}&lite=0`);
    out.settled = await H.settle(300000, 8);
    const st = await H.stat();
    out.stat = { cells: st.cells, bld: st.bld, hid: st.hid, place: st.ward + ' ' + st.town, pl: st.pl && { shown: st.pl.shown, failed: st.pl.failed, tris: st.pl.tris } };
    const A = await H.page.evaluate('(' + BOT_A + ')()'); out.A = A;
    const B = await H.page.evaluate(BOT_B); out.B = B;
    console.log(name, 'settled', out.settled, JSON.stringify(out.stat));
    console.log(name, 'A (baseline bot):', A.streets, 'streets', A.km, 'km (underpasses left to B:', (await H.page.evaluate(() => window.__lowWays || 0)) + '), stalled', A.stalled, ', no way within 12 m', A.blocked);
    for (const e of A.list) console.log('   A', JSON.stringify(e));
    console.log(name, 'B (real steps):', B.n, 'streets', B.km, 'km, bridges', B.bridges, ', stalled', B.stalled, '(underpasses', (B.lowStalled || 0), 'of', (B.low || 0) + '), no way', B.noway, ', steps > 0.45 m', B.steps, JSON.stringify(B.cls), 'notReady', B.notReady || 0);
    for (const e of B.list) console.log('   B', JSON.stringify(e));
    for (const e of B.stepList) console.log('   step', JSON.stringify(e));
    let k = 0;
    for (const e of B.list.slice(0, 8)) {
      await H.page.evaluate(([e]) => { const G = window.__tw; G.player.teleport(e.x, e.z, Math.atan2(e.tx - e.x, -(e.tz - e.z)), e.y); G.followCam.pitch = 0.35; G.followCam.dist = 7; G.followCam.snap(); }, [e]);
      await H.page.waitForTimeout(1500);
      await H.shot(S + `/fxt/shots/pass_${name}_${k}_${TAG}.png`); k++;
    }
    out.errors = H.log.errors;
    console.log(name, 'errors', H.log.errors.length, H.log.errors.slice(0, 3).join(' | '), 'took', Math.round((Date.now() - t0) / 1000), 's');
    fs.writeFileSync(S + `/fxt/out/pass_${name}_${TAG}.json`, JSON.stringify(out, null, 1));
  } catch (e) { console.log(name, 'EXC', e.message.slice(0, 400)); }
  // (the underpasses A leaves out count from B: nothing drops out of the test)
  const sum = out.A && out.B ? out.A.stalled + (out.B.lowStalled || 0) : NaN;
  const max = BASE[name] === undefined ? 0 : BASE[name], ok = sum <= max && !(out.errors || []).length;
  console.log(name, ok ? 'PASS' : 'FAIL', 'stalled', sum, 'allowed', max);
  await H.close(); process.exit(ok ? 0 : 1);
})();
