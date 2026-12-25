// Pictures of traffic where it is hard: cars on the steepest pieces and on bridges, walkers on stairs / slopes / bridges, trains on bridges and gradients.
// node traffpics.js <place> <outname> [--q high] [--want car:slope,car:deck,ped:slope,ped:deck,train:deck,train:slope,train:end] [--cols 3]
const { args, boot } = require('./lib.js'); const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/';
(async () => {
  const H = await boot(o.pos[0], o); const files = [];
  try {
    await H.page.evaluate(async () => { const P = window.__tw.props; while (P.queue.length || P._job) await new Promise((r) => setTimeout(r, 200)); });
    const want = o.opt('want', 'car:slope,car:deck,ped:slope,ped:deck,train:deck,train:slope').split(',');
    for (let i = 0; i < want.length; i++) {
      const info = await H.page.evaluate(([w, no]) => {
        const G = window.__tw, W = G.world, T = G.traffic, [kind, how] = w.split(':'); if (!T.__up) { T.__up = T.update.bind(T); T.update = () => {}; }
        if (G.player.model) G.player.model.visible = false; G.followCam.update = () => {};
        const px = G.player.pos.x, pz = G.player.pos.z; let best = null, bv = -1;
        const seen = window.__seen || (window.__seen = []);
        const far = (x, z) => !seen.some((s) => Math.hypot(s[0] - x, s[1] - z) < 25);
        for (let f = 0; f < 5400; f++) {
          if (kind === 'train' && T.trains.every((t) => !t.on) && T._trainTimer > 0.1) T._trainTimer = 0;
          T.__up(1 / 30); let v = -1, at = null;
          if (kind === 'car') for (const c of T.cars) { if (c.st !== 2 || Math.hypot(c.x - px, c.z - pz) > 200 || !far(c.x, c.z)) continue; const d = c.seg.on && c.seg.on[c.i], s = how === 'deck' ? (d ? 1 + Math.abs(c.pit) : -1) : how === 'roll' ? Math.abs(c.rol) : d || c.seg.ey ? -1 : Math.abs(c.pit); if (s > v) { v = s; at = [c.x, c.y, c.z, c.hx, c.hz, c.pit, (c.seg.road.name || c.seg.cls), c.rol]; } }
          else if (kind === 'ped') for (const p of T.peds) { if (p.st !== 2 || p.idle > 0 || Math.hypot(p.x - px, p.z - pz) > 130 || !far(p.x, p.z)) continue; const sg = p.seg, d = sg.on && sg.on[p.i]; let g = 0; if (p.i < sg.n - 1) { const a = T._sample(sg, p.i, sg.cum[p.i]), y0 = W.floorY(p.x - sg.dx[p.i] * 1.5, p.z - sg.dz[p.i] * 1.5, p.fy + 0.6), y1 = W.floorY(p.x + sg.dx[p.i] * 1.5, p.z + sg.dz[p.i] * 1.5, p.fy + 0.6); g = Math.abs(y1 - y0) / 3; } const s = how === 'deck' ? (d ? 1 + g : -1) : d ? -1 : g; if (s > v) { v = s; at = [p.x, p.gy, p.z, p.hx, p.hz, g, sg.cls + '/' + sg.sub + ' ' + (sg.road.name || ''), 0]; } }
          else for (const t of T.trains) if (t.on) { for (let k = 0; k < t.ncars; k++) { const m = t.T - (k + 0.5) * t.clen; if (m < 0) break; T._onRails(t, m); const j = T._sj, sg = t.cSeg[j], x = T._sx, y = T._sy, z = T._sz; if (Math.hypot(x - px, z - pz) > (how === 'end' ? 480 : 220) || !far(x, z)) continue; const q = T._onRails(t, m), d = sg.on && sg.on[q]; T._onRails(t, m + 7); const y1 = T._sy, x1 = T._sx, z1 = T._sz; T._onRails(t, m - 7); const g = (y1 - T._sy) / 14, hx = (x1 - T._sx) / 14, hz = (z1 - T._sz) / 14; const s = how === 'deck' ? (d && k < 2 ? 1 + Math.abs(g) : -1) : how === 'end' ? (m < 8 && m > 2 && W.cellAt(x - hx * 20, z - hz * 20) ? 1 : t.ended && t.E - m < 8 && t.E > m && W.cellAt(x + hx * 20, z + hz * 20) ? 1 : -1) : k < 2 ? Math.abs(g) : -1; if (s > v) { v = s; at = [x, y, z, hx, hz, g, sg.sub + ' ' + (sg.road.name || ''), 0]; } } }
          if (v > bv + 0.004) { bv = v; best = { v, at, f }; }
          // the rest of the time: as soon as something as good as the best so far (90 %) comes by, take it
          if (best && f > 1500 && v > 0 && v >= bv * (0.95 - (f - 1500) / 5400)) { best = { v, at, f, live: true }; break; }
        }
        if (!best || !best.at || !best.live) return null;
        const [x, y, z, hx, hz, g, nm, rol] = best.at; seen.push([x, z]);
        // a free place for the camera, looking across the way
        const R = kind === 'car' ? 8 : kind === 'ped' ? 5 : how === 'end' ? 26 : 20, U = kind === 'car' ? 1.7 : kind === 'ped' ? 1.4 : 3.2; let cam = null, cs = -1e9;
        for (let a = 0; a < 24; a++) { const an = a / 24 * Math.PI * 2, cx = x + Math.sin(an) * R, cz = z + Math.cos(an) * R; const cy = Math.max(W.floorY(cx, cz, y + 0.5) + U, y + U * 0.6); let free = 0; for (let k = 1; k <= 10; k++) { const t = k / 11, qx = x + (cx - x) * t, qz = z + (cz - z) * t, qy = y + 0.8 + (cy - y - 0.8) * t; if (!W.isBlocked(qx, qz, 0.4, false, qy - 0.8) && W.floorY(qx, qz, qy) < qy - 0.25) free++; }
          const side = Math.abs(Math.sin(an) * hz - Math.cos(an) * hx) / (Math.hypot(hx, hz) || 1); const s = free * 3 + side * 6 - Math.abs(cy - y - U); if (s > cs) { cs = s; cam = [cx, cy, cz]; } }
        const C = G.camera; C.position.set(...cam); C.up.set(0, 1, 0); C.lookAt(x, y + (kind === 'train' ? 1.2 : 0.7), z);
        return { w, v: +best.v.toFixed(3), of: +bv.toFixed(3), at: [x, y, z].map((q) => +q.toFixed(1)), grade: +(100 * g).toFixed(1), roll: +(rol * 57.3).toFixed(1), nm, cam: cam.map((q) => +q.toFixed(1)) };
      }, [want[i], i]);
      if (!info) { console.log(o.pos[0], want[i], 'nothing found'); continue; }
      await H.page.waitForTimeout(700);
      const f = DIR + `tmp_${o.pos[1]}_${i}.png`; await H.shot(f); files.push(f); console.log(o.pos[0], JSON.stringify(info));
    }
    if (files.length) execFileSync('python3', [__dirname + '/sheet.py', DIR + o.pos[1] + '.jpg', o.opt('cols', '3'), '760', ...files]);
    for (const f of files) fs.unlinkSync(f);
    console.log(DIR + o.pos[1] + '.jpg', 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.stack); }
  await H.close();
})();
