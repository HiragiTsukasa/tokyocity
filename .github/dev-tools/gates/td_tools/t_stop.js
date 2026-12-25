// do cars and trains stop for the player? He is put in the lane ahead of a vehicle; the smallest distance is measured
const { args, boot } = require('./lib.js'); const o = args(process.argv);
(async () => {
  const H = await boot(o.pos[0], o);
  console.log(o.pos[0], await H.page.evaluate(async () => {
    const G = window.__tw, W = G.world, T = G.traffic, up = T.update.bind(T); T.update = () => {}; G.noRender = true; const p = G.player; const out = [];
    p.update = () => {}; const step = (n) => { for (let i = 0; i < n; i++) up(1 / 60); };
    step(600);
    let ran = 0, ok = 0, near = [];
    for (let q = 0; q < 24; q++) {
      const c = T.cars.filter((c) => c.st === 2 && c.v > 3 && Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 200)[q % 7]; if (!c) { step(120); continue; }
      const D = 16 + c.v, x = c.x + c.hx * D, z = c.z + c.hz * D; const on = c.seg.on && c.seg.on[c.i], y = c.seg.ey ? c.y : W.floorY(x, z, c.y + c.pit * D + 0.3);
      const keep = { x: p.pos.x, z: p.pos.z, y: p.groundY }; p.pos.x = x; p.pos.z = z; p.groundY = y;
      let min = 1e9, side = 0, stopped = false;
      for (let i = 0; i < 420; i++) { up(1 / 60); if (c.st !== 2) break; const rx = x - c.x, rz = z - c.z, ah = rx * c.hx + rz * c.hz, la = Math.abs(rx * c.hz - rz * c.hx), gap = la < c.hw + 0.3 ? Math.abs(ah) - c.len / 2 : 99; if (gap < min) { min = gap; side = la; } if (c.v < 0.05) { stopped = true; break; } }
      if (c.st === 2) { ran++; if (min > 0.2) ok++; near.push(+min.toFixed(1) + (stopped ? 's' : '')); }
      p.pos.x = keep.x; p.pos.z = keep.z; p.groundY = keep.y; step(60);
    }
    // the same for a train
    const tr = []; for (let k = 0; k < 40 && tr.length < 4; k++) { if (T.trains.every((t) => !t.on)) T._trainTimer = 0; step(120); const t = T.trains.find((t) => t.on && t.v > 4 && t.hy !== undefined); if (!t) continue;
      const D = 45, x = t.hx + t.hhx * D, z = t.hz + t.hhz * D, keep = { x: p.pos.x, z: p.pos.z, y: p.groundY }; p.pos.x = x; p.pos.z = z; p.groundY = t.hy; const v0 = t.v; let vmin = 99; for (let i = 0; i < 600 && t.on; i++) { up(1 / 60); vmin = Math.min(vmin, t.v); } tr.push(v0.toFixed(1) + '→' + vmin.toFixed(1) + ' head ' + ((x - t.hx) * t.hhx + (z - t.hz) * t.hhz).toFixed(1)); p.pos.x = keep.x; p.pos.z = keep.z; p.groundY = keep.y; step(300); }
    return `cars tested ${ran}, stopped short of the player ${ok}; distance bumper to player (m, s = standing) ${near.join(' ')}; trains (speed → lowest speed, m left) ${tr.join(' | ')}`;
  }), 'errors', H.errs().length);
  await H.close();
})();
