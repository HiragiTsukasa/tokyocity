// t_walk3.js touch|keys : walks along a sloping street (道玄坂, 宮益坂), over kerbs, against a revetment and against an expressway pier, with real input.
// Every simulation slice of the player is recorded: feet against the floor of the world, largest step, water, pier.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const mode = process.argv[2] || 'touch', touch = mode === 'touch', OUT = '/tmp/claude-0/s/543019230490/scratchpad/tv/out/';
const C = G.checker('walk-' + mode), only = process.argv[3] || '';
(async () => {
  const H = await G.start({ mobile: touch }), pg = H.page;
  const vp = pg.viewportSize(), sx = 100, sy = vp.height - 130;
  const hook = () => pg.evaluate(() => { const P = window.__tw.player, W = window.__tw.world; if (window.__hk) return; window.__hk = 1; const U = P.update.bind(P); P.update = (...a) => { const r = U(...a); const L = window.__rec; if (L) { L.push([P.pos.x, P.pos.z, P.groundY, +W.floorY(P.pos.x, P.pos.z, P.groundY), P._kerb || 0, W.isWater(P.pos.x, P.pos.z) && W.floorY(P.pos.x, P.pos.z, P.groundY) - W.terrainY(P.pos.x, P.pos.z) < 0.2 ? 1 : 0, performance.now()]); } return r; }; });
  const rec = (on) => pg.evaluate((on) => { const r = window.__rec; window.__rec = on ? [] : null; return r; }, on);
  const place = (x, z, h, pitch = 0.2) => pg.evaluate(([x, z, h, pitch]) => { const G = window.__tw, W = G.world; G.player.teleport(x, z, h, W.floorY(x, z) + 0.05); G.followCam.yaw = h; G.followCam.pitch = pitch; G.followCam.snap(); return +G.player.groundY.toFixed(2); }, [x, z, h, pitch]);
  // hold "forward" for ms (run = stick at the rim / Shift)
  const forward = async (ms, run, until) => {
    if (touch) { await H.touch('touchStart', [[sx, sy, 1]]); const d = run ? 76 : 40; for (let i = 1; i <= 8; i++) { await H.touch('touchMove', [[sx, sy - d * i / 8, 1]]); await pg.waitForTimeout(16); } }
    else { if (run) await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW'); }
    const t0 = Date.now(); while (Date.now() - t0 < ms) { await pg.waitForTimeout(250); if (until && await pg.evaluate(until)) break; }
    if (touch) await H.touch('touchEnd', []); else { await pg.keyboard.up('KeyW'); if (run) await pg.keyboard.up('ShiftLeft'); }
    await pg.waitForTimeout(400);
  };
  const street = (name, lat, lon, tolat, tolon, off) => pg.evaluate(async ([name, lat, lon, tolat, tolon, off]) => {
    const geo = await window.__gate_geo(), W = window.__tw.world, c = geo.lonLatToWorld(lon, lat), t = geo.lonLatToWorld(tolon, tolat); let b = 1e9, best = null;
    for (const cell of W.cells.values()) for (const r of cell.roads) { if (r.tunnel || !(r.name || '').includes(name)) continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez; if (l2 < 1) continue; let u = ((c.x - ax) * ex + (c.z - az) * ez) / l2; u = Math.max(0, Math.min(1, u)); const d = Math.hypot(ax + ex * u - c.x, az + ez * u - c.z); if (d < b) { b = d; const l = Math.sqrt(l2); best = { x: ax + ex * u, z: az + ez * u, dx: ex / l, dz: ez / l, w: r.width }; } } }
    if (!best) return null; if ((t.x - best.x) * best.dx + (t.z - best.z) * best.dz < 0) { best.dx *= -1; best.dz *= -1; }
    const o = off === null ? 0 : best.w / 2 + off; return { x: best.x - best.dz * o, z: best.z + best.dx * o, h: Math.atan2(best.dx, -best.dz), w: best.w, cx: best.x, cz: best.z };
  }, [name, lat, lon, tolat, tolon, off]);
  const sum = (r) => { let L = 0, step = 0, off = 0, wet = 0, sl = 0; for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); L += d; const dy = Math.abs(r[i][2] - r[i - 1][2]); step = Math.max(step, dy); off = Math.max(off, Math.abs(r[i][2] - r[i][3])); wet += r[i][5]; if (d > 0.01) sl = Math.max(sl, dy / d); } return { m: +L.toFixed(1), y0: +r[0][2].toFixed(2), y1: +r[r.length - 1][2].toFixed(2), maxStep: +step.toFixed(3), feetOffFloor: +off.toFixed(3), wet, slices: r.length }; };
  if (only === 'shore') await H.boot('autostart=1&nosave=1&q=mid&lite=0', 240000).then(hook); else try {
    // 1. down 道玄坂 on the carriageway, running
    await H.boot('autostart=1&nosave=1&q=mid&lite=0&lat=35.6581&lon=139.6977', 240000); await H.settle(200000, 4); await hook();
    let s = await street('道玄坂', 35.6581, 139.6977, 35.65905, 139.70060, null); await place(s.x, s.z, s.h); await rec(true); await forward(touch ? 26000 : 22000, true); let r = await rec(false), a = sum(r);
    C.ok(a.m > 25 && a.y0 - a.y1 > 0.8 && a.feetOffFloor < 0.25 && a.maxStep < 0.3, '道玄坂 downhill, feet follow the slope', a); await H.shot(OUT + `walk_${mode}_dogenzaka.png`);
    // 2. back up
    await pg.evaluate(() => { const G = window.__tw; G.followCam.yaw += Math.PI; }); await pg.waitForTimeout(300); await rec(true); await forward(12000, true); r = await rec(false); a = sum(r);
    C.ok(a.m > 10 && a.y1 - a.y0 > 0.3 && a.feetOffFloor < 0.25, 'and uphill again', a);
    // 3. across the kerbs: from one pavement straight over the street to the other one
    s = await street('道玄坂', 35.6585, 139.6987, 35.65905, 139.70060, 1.2); const hx = s.h - Math.PI / 2; await place(s.x, s.z, hx); await rec(true); await forward(16000, false); r = await rec(false); a = sum(r);
    const k = r.map((v) => +v[4].toFixed(3)), up = Math.max(...k), dn = Math.min(...k), first = k[0]; let ks = 0; for (let i = 1; i < k.length; i++) ks = Math.max(ks, Math.abs(k[i] - k[i - 1]));
    C.ok(first > 0.05 && dn < 0.02 && a.m > s.w * 0.8, 'crosses the street: pavement, down the kerb, carriageway' + (k[k.length - 1] > 0.05 ? ', up the kerb' : ''), { ...a, kerbStart: first, kerbMin: dn, kerbEnd: k[k.length - 1], largestKerbStepPerSlice: +ks.toFixed(3), streetWidth: +s.w.toFixed(1) });
  } catch (e) { C.ok(false, 'slope part', e.message.slice(0, 300)); }
  try {
    // 4. piers of the expressway: 玉川通り, then 吾妻橋
    const piers = async (lat, lon, x, z, name) => {
      await pg.evaluate(async ([lat, lon]) => { const g = await window.__gate_geo(), p = g.lonLatToWorld(lon, lat); await window.__tw.ui.travelToPoint({ x: p.x, z: p.z }); }, [lat, lon]); await H.settle(200000, 4);
      const col = await pg.evaluate(([x, z]) => { const W = window.__tw.world, L = []; for (const c of W.cells.values()) for (const q of c.columns || []) L.push({ x: q.x, z: q.z, a: q.a, w: q.w, keys: Object.keys(q).join(), d: Math.hypot(q.x - x, q.z - z), q: JSON.parse(JSON.stringify(q)) }); L.sort((m, n) => m.d - n.d); return L.slice(0, 6); }, [x, z]);
      let n = 0, bad = 0, out = [];
      for (const c of col.slice(0, 3)) for (const ang of [0.3, 2.2, 4.1]) {
        const px = c.x + Math.cos(ang) * 6, pz = c.z + Math.sin(ang) * 6; const free = await pg.evaluate(([x, z]) => { const W = window.__tw.world; return !W.isBlocked(x, z, 0.5, true, W.floorY(x, z)) && !W.isWater(x, z); }, [px, pz]); if (!free) continue;
        await place(px, pz, Math.atan2(c.x - px, -(c.z - pz))); await rec(true); await forward(5000, true); const r = await rec(false); let min = 9; for (const v of r) min = Math.min(min, Math.hypot(v[0] - c.x, v[1] - c.z)); n++;
        const inside = r.some((v) => { const q = c.q, dx = v[0] - q.x, dz = v[1] - q.z, ux = q.ux !== undefined ? q.ux : q.dx !== undefined ? q.dx : 1, uz = q.uz !== undefined ? q.uz : q.dz !== undefined ? q.dz : 0; return Math.abs(dx * ux + dz * uz) < q.a - 0.05 && Math.abs(-dx * uz + dz * ux) < q.w - 0.05; }); if (inside) bad++;
        out.push(+min.toFixed(2)); if (n === 1) await H.shot(OUT + `walk_${mode}_pier_${name}.png`);
      }
      C.ok(n >= 2 && !bad, `${name}: ${n} runs against ${Math.min(3, col.length)} piers, nobody gets inside`, { closestToCentre: out, pier: col[0] && col[0].q });
    };
    if (only !== 'shore') { await piers(35.6577, 139.7022, -5899.1, 2614.1, '玉川通り'); await piers(35.70990, 139.79910, 2942.8, -3158.1, '吾妻橋'); }
    // 5. revetments: 隅田川 from the terrace, 神田川 from the street, 目黒川
    const shore = async (lat, lon, name) => {
      await pg.evaluate(async ([lat, lon]) => { const g = await window.__gate_geo(), p = g.lonLatToWorld(lon, lat); await window.__tw.ui.travelToPoint({ x: p.x, z: p.z }); }, [lat, lon]); await H.settle(200000, 3);
      const L = await pg.evaluate(() => { const G = window.__tw, W = G.world, o = [], p = G.player.pos; for (let a = 0; a < 32; a++) { const dx = Math.cos(a * Math.PI / 16), dz = Math.sin(a * Math.PI / 16); for (let d = 2; d < 160; d += 1) { const x = p.x + dx * d, z = p.z + dz * d; if (!W.isReadyAt(x, z)) break; if (W.isWater(x, z) && W.floorY(x, z) - W.terrainY(x, z) < 0.2) { const bx = p.x + dx * (d - 7), bz = p.z + dz * (d - 7); if (!W.isWater(bx, bz) && !W.isBlocked(bx, bz, 0.5, true, W.floorY(bx, bz))) o.push([bx, bz, Math.atan2(dx, -dz), d]); break; } } } o.sort((m, n) => m[3] - n[3]); return o.filter((v, i) => i % 3 === 0).slice(0, 4); });
      let wet = 0, n = 0, drop = 0; for (const [x, z, h] of L) { await place(x, z, h); await rec(true); await forward(5000, true); const r = await rec(false), a = sum(r); n++; wet += a.wet; drop = Math.max(drop, a.y0 - Math.min(...r.map((v) => v[2]))); if (n === 1) await H.shot(OUT + `walk_${mode}_shore_${name}.png`); }
      C.ok(n >= 2 && !wet, `${name}: ${n} runs against the bank, never in the water`, { slicesInWater: wet, largestDrop: +drop.toFixed(2) });
    };
    await shore(35.70560, 139.79330, '隅田川'); await shore(35.69985, 139.76560, '神田川 御茶ノ水'); await shore(35.64430, 139.69870, '目黒川');
  } catch (e) { C.ok(false, 'pier / bank part', e.message.slice(0, 300)); }
  C.ok(H.errs().length === 0, 'no console or page errors', H.errs().slice(0, 3)); C.done(); await H.close(); process.exit(0);
})();
