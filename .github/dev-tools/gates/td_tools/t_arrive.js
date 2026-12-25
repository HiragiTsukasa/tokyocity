// Arrival spots: travels to stations / landmarks / map points one after the other and measures the place of arrival.
// node t_arrive.js "s:御茶ノ水,s:市ケ谷,l:todoroki,p:35.65:139.70" [--mobile] [--q mid] [--shots prefix] [--plateau 0|1]
const { args, boot, G: H0 } = require('./lib.js'); const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/';
(async () => {
  const H = await boot('tokyo', o); const files = [];
  const list = o.pos[0].split(',');
  let k = 0;
  for (const t of list) {
    try {
      const r = await H.page.evaluate(async (t) => {
        const G = window.__tw, W = G.world, ui = G.ui, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')); let ok = false, tx = 0, tz = 0, label = t;
        const [kind, a, b] = t.split(':'), t0 = performance.now();
        if (kind === 's') { let s = null; for (const e of G.rail.stations) if (e.name === a && (b === undefined || String(e.id) === b)) { s = e; break; } if (!s) return { label, none: true }; tx = s.x; tz = s.z; ok = await ui.travelToStation(s); }
        else if (kind === 'l') { const l = G.places.landmarkById(a); if (!l) return { label, none: true }; tx = l.x; tz = l.z; label = l.name; ok = await ui.travelToLandmark(l); }
        else { const p = geo.lonLatToWorld(+b, +a); tx = p.x; tz = p.z; ok = await ui.travelToPoint({ x: p.x, z: p.z }); }
        const ms = Math.round(performance.now() - t0), P = G.player, x = P.pos.x, z = P.pos.z, cam = G.camera.position, fc = G.followCam;
        const g = W.terrainY(x, z), D = W._nDecks ? W._decksAt(x, z, undefined, 0) : { top: -Infinity }; const deck = D.top > -Infinity ? +(D.top - g).toFixed(2) : null;
        const L = W._nDecks ? W._decksAt(x, z, g, 0) : { roof: Infinity }; const under = L.roof < Infinity ? +(L.roof - g).toFixed(1) : null;
        let d15 = 0, d3 = 0, up3 = 0; for (let i = 0; i < 16; i++) { const u = Math.sin(i * Math.PI / 8), v = Math.cos(i * Math.PI / 8), y0 = P.groundY; const e = Math.abs(W.floorY(x + u * 1.5, z + v * 1.5, y0) - W.floorY(x, z, y0)), f = W.floorY(x + u * 3, z + v * 3, y0) - W.floorY(x, z, y0); if (e > d15) d15 = e; if (Math.abs(f) > d3) d3 = Math.abs(f); }
        const sh = W._shoreNear ? W._shoreNear(x, z, 12) : null, shore = sh ? +sh.d.toFixed(1) : null;
        // walkable directions: 5 m straight on without being stopped, pushed aside by more than 0.4 m or climbing a wall
        let ways = 0; for (let i = 0; i < 16; i++) { const u = Math.sin(i * Math.PI / 8), v = Math.cos(i * Math.PI / 8); let px = x, pz = z, y = P.terrainY, good = true; for (let s = 0; s < 20 && good; s++) { const nx = px + u * 0.25, nz = pz + v * 0.25, c = W.collide(nx, nz, 0.35, y); if (c.stop || Math.hypot(c.x - nx, c.z - nz) > 0.12) good = false; else { px = c.x; pz = c.z; y = W.floorY(px, pz, y); } } if (good) ways++; }
        const h = P.heading, fx = Math.sin(h), fz = -Math.cos(h); let view = 0; const ey = P.groundY + 1.6; for (let d = 2; d <= 60; d += 1) { const qx = x + fx * d, qz = z + fz * d; if (W.isBlocked(qx, qz, 0.3) || W.floorY(qx, qz, ey) > ey + 0.1 * d) break; view = d; }
        let rail = 99; for (let c = 1; c < 60; c++) if (!ui._offTracks(x, z, c)) { rail = c; break; }
        let car = null; W.cells.forEach((c) => { for (const r of c.roads) { if (r.tunnel || r.elev || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'service') continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez; if (l2 < 1e-6) continue; const q = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), d = Math.hypot(ax + ex * q - x, az + ez * q - z) - r.width / 2; if (d < -0.3 && (!car || d < car[0])) car = [+d.toFixed(1), r.cls, r.name || '-']; } } });
        const lap = Math.hypot(cam.x - x, cam.z - z), wantD = fc._distNow() * Math.cos(fc.pitch);
        return { label, ok, ms, x: +x.toFixed(1), z: +z.toFixed(1), dist: Math.round(Math.hypot(x - tx, z - tz)), foot: +(P.groundY - W.groundY(x, z, P.groundY)).toFixed(3), y: +P.groundY.toFixed(1), kerb: +(P.groundY - P.terrainY).toFixed(2), slope: +(W.surfaceNormal(x, z).slope || 0).toFixed(2), d15: +d15.toFixed(2), d3: +d3.toFixed(2), shore, deck, under, wet: W._wetAt(x, z), blocked: W.isBlocked(x, z, 0.4, true, P.groundY), ways, boom: +(lap / wantD).toFixed(2), lift: +(fc._lift || 0).toFixed(2), view, rail, inLane: car };
      }, t);
      console.log(JSON.stringify(r));
      if (o.opt('shots') && !r.none) { await H.settle(180000, 4); await H.page.evaluate(async () => { const P = window.__tw.props; const t = performance.now(); while ((P.queue.length || P._job) && performance.now() - t < 20000) await new Promise((q) => setTimeout(q, 200)); }); await H.page.waitForTimeout(1500); const f = DIR + `tmp_${o.opt('shots')}_${k}.png`; await H.shot(f); files.push(f); }
      k++;
    } catch (e) { console.log(t, 'FAILED', e.message.slice(0, 300)); }
  }
  if (files.length) { execFileSync('python3', [__dirname + '/sheet.py', DIR + o.opt('shots') + '.jpg', o.opt('cols', '4'), o.opt('tile', '560'), ...files]); for (const f of files) fs.unlinkSync(f); console.log(DIR + o.opt('shots') + '.jpg'); }
  console.log('errors', H.errs().length, H.errs().slice(0, 3).join(' | '));
  await H.close();
})();
