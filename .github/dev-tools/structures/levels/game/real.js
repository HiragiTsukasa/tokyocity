// The real player on the real page (built models, houses, everything) over all stairs, bridges, decks and low ways near the test places,
// both directions, walking and running: node real.js out.jsonl [id,id… | from-to]
const G0 = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const out = process.argv[2], sel = process.argv[3] || '';
let P = JSON.parse(fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/st/st-levels/places.json')); if (!Array.isArray(P)) P = P.places;
const done = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : []);
P = P.filter((p) => !done.has(p.id)); if (/^\d+-\d+$/.test(sel)) { const [a, b] = sel.split('-').map(Number); P = P.slice(a, b); } else if (sel) P = P.filter((p) => sel.split(',').some((s) => p.id.startsWith(s)));
(async () => {
  for (let k = 0; k < P.length; k += 6) {
    const L = P.slice(k, k + 6), H = await G0.start({ mobile: true, dpr: 1 });
    try {
      await H.boot(`autostart=1&nosave=1&q=low&plateau=1&lite=0&lat=${L[0].lat}&lon=${L[0].lon}`, 400000);
      for (const p of L) {
        const r = await H.page.evaluate(async (p) => { const G = window.__tw, geo = window.__geo || (window.__geo = await window.__gate_geo()), c = geo.lonLatToWorld(p.lon, p.lat); G.player.teleport(c.x, c.z, 0); G.followCam.snap(); return c; }, p);
        await H.settle(240000, 4);
        const R = await H.page.evaluate(async ({ c, kind }) => {
          const G = window.__tw, W = G.world, I = G.input, pl = G.player, rad = kind === 'deck' ? 130 : 90; const wait = (ms) => new Promise((q) => setTimeout(q, ms));
          G.paused = false; const S = [];
          for (const cell of W.cells.values()) for (const d of cell.decks) {
            if (d.ring || d.rail || d.motor || d.lid || !d.pts || d.pts.length < 4) continue; const q = d.pts, n = q.length >> 1; let m = 1e9, l = 0;
            for (let i = 0; i < n; i++) { m = Math.min(m, Math.hypot(q[i * 2] - c.x, q[i * 2 + 1] - c.z)); if (i) l += Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1]); }
            if (m > rad || l < 1.2 || (!d.stair && !d.low && !d.path)) continue; if (![0, .25, .5, .75, 1].every((f) => { const i = Math.round(f * (n - 1)); return W.isReadyAt(q[i * 2], q[i * 2 + 1]); })) continue; S.push({ k: d.stair ? (d.under ? 'stair under' : 'stair') : d.low ? 'low way' : 'deck', q: Array.from(q), y: Array.from(d.ey), l, m });
          }
          S.sort((a, b) => a.m - b.m); const T = {}, bad = [], add = (k) => (T[k] = (T[k] || 0) + 1);
          const mv = { x: 0, y: 1 }; let run = false; const proto = Object.getPrototypeOf(I); Object.defineProperty(I, 'move', { configurable: true, get: () => mv }); Object.defineProperty(I, 'run', { configurable: true, get: () => run });
          const up = G.followCam.update; let t0 = performance.now();
          for (const s of S.slice(0, 46)) for (const dir of [0, 1]) for (const r of [false, true]) {
            const n = s.q.length >> 1, at = (i) => (dir ? n - 1 - i : i), X = (i) => s.q[at(i) * 2], Z = (i) => s.q[at(i) * 2 + 1], Y = (i) => s.y[at(i)];
            run = r; pl.teleport(X(0), Z(0), 0, Y(0) + 0.05); const rdy = () => { for (let j = 0; j < n; j++) if (!W.isReadyAt(X(j), Z(j))) return false; return true; }; for (let w = 0; w < 100 && !rdy(); w++) await wait(100); if (!rdy()) { add('not loaded'); continue; } pl.teleport(X(0), Z(0), 0, Y(0) + 0.05); if (Math.abs(pl.terrainY - Y(0)) > 0.9) { add(s.k + ' start taken'); continue; }
            let bm = 0, i = 1, t = 0, jump = 0, back = 0, ly = pl.terrainY, ld = 0, still = 0, path = 0, off = 0; const dt = 1 / 30, mono = Math.sign(Y(n - 1) - Y(0));
            for (let g = 0; g < 9000; g++) {
              while (i < n - 1 && Math.hypot(X(i) - pl.pos.x, Z(i) - pl.pos.z) < 0.7) i++;
              const dx = X(i) - pl.pos.x, dz = Z(i) - pl.pos.z, d = Math.hypot(dx, dz); if (i === n - 1 && d < 0.6) { t = 1; break; }
              G.followCam.yaw = Math.atan2(dx, -dz); const ox = pl.pos.x, oz = pl.pos.z; pl.update(dt);
              const dy = pl.terrainY - ly; if (Math.abs(dy) > jump) jump = Math.abs(dy); if (s.k.startsWith('stair') && mono && dy * mono < -0.02) { back++; if (Math.abs(dy) > bm) bm = Math.abs(dy); } ly = pl.terrainY;
              const f = W.floorY(pl.pos.x, pl.pos.z, pl.terrainY); off = Math.max(off, Math.abs(f - pl.terrainY));
              if (Math.hypot(pl.pos.x - ox, pl.pos.z - oz) < 0.01) { if (++still > 45) break; } else still = 0;
            }
            add(s.k); if (t && Math.abs(pl.terrainY - Y(n - 1)) < 0.6 + 0.6 * Math.min(1.2, Math.abs(Y(n - 1) - Y(n - 2)) / (Math.hypot(X(n - 1) - X(n - 2), Z(n - 1) - Z(n - 2)) || 1))) add(s.k + ' ok'); else if (W._columnPush(pl.pos.x + Math.sin(G.followCam.yaw) * 0.25, pl.pos.z - Math.cos(G.followCam.yaw) * 0.25, 0.4, pl.terrainY, true)) add(s.k + ' at a shaft or column'); else { add(s.k + ' FAIL'); if (bad.length < 40) bad.push([s.k, dir, r ? 'run' : 'walk', pl.pos.x.toFixed(1), pl.pos.z.toFixed(1), 'y', pl.terrainY.toFixed(1), 'end', Y(n - 1).toFixed(1), 'len', s.l.toFixed(0), 'from', X(0).toFixed(1), Z(0).toFixed(1), 'to', X(n - 1).toFixed(1), Z(n - 1).toFixed(1)].join(' ')); }
            if (jump > (r ? 0.45 : 0.3)) { add('jump'); if (bad.length < 40) bad.push('jump ' + jump.toFixed(2) + ' ' + s.k + ' ' + X(0).toFixed(1) + ' ' + Z(0).toFixed(1)); }
            if (back > 2) { add('up and down'); if (bm > 0.12) add('up and down > 12 cm'); } if (off > 0.5) add('feet off');
            if (performance.now() - t0 > 700) { await wait(20); t0 = performance.now(); }
          }
          delete I.move; delete I.run; return { n: S.length, T, bad };
        }, { c: r, kind: p.kind }).catch((e) => ({ err: String(e).slice(0, 300) }));
        fs.appendFileSync(out, JSON.stringify({ id: p.id, name: p.name, errs: H.errs().length, ...R }) + '\n'); console.log(p.id, p.name, R.n, JSON.stringify(R.T || R.err), 'errors', H.errs().length); for (const b of (R.bad || []).slice(0, 6)) console.log('    ', b);
      }
    } catch (e) { console.log('FAILED', e.stack.slice(0, 400)); }
    await H.close();
  }
  process.exit(0);
})();
