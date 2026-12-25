// In-page helpers for the gate tests (installed with addInitScript; nothing here touches the game until called).
window.__gate = {
  async geo() { return this._geo || (this._geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'))); },
  G() { return window.__tw; },
  /** strictly inside the footprint of a generated building that is on screen and solid (not replaced by a real model, not a walk-under part) */
  inGen(x, z) {
    const w = window.__tw.world;
    for (const c of w.cells.values()) {
      if (x < c.x0 - 60 || x > c.x1 + 60 || z < c.z0 - 60 || z > c.z1 + 60) continue;
      for (const b of c.buildings) {
        if (b.pass || b.minH >= 2.4) continue;
        if (x < b._x0 || x > b._x1 || z < b._z0 || z > b._z1) continue;
        let inside = false;
        const rings = [b.ring, ...b.holes];
        for (const r of rings) { const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1]; if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inside = !inside; } }
        if (inside) {
          // distance to the nearest real wall (edges made by tile clipping are not walls)
          let best = Infinity; const tb = c.tileRect;
          for (const r of rings) { const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1];
            if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) continue;
            const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez; let t = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(ax + ex * t - x, az + ez * t - z); if (d < best) best = d; } }
          return best === Infinity ? 99 : best;
        }
      }
    }
    return 0;
  },
  /** how deep (m) the point lies inside the ground footprint of a real model on screen (0 = outside or under an opened roof) */
  depthReal(x, z) {
    const p = window.__tw.plateau;
    if (!p || !p._shown || !p._shown.length) return 0;
    const f = (a, b) => p.footAt(a, b) && !p.openAt(a, b);
    if (!f(x, z)) return 0;
    let d = 0.01;
    for (const s of [0.25, 0.5, 0.75, 1.1, 1.5, 2, 3]) { if (f(x + s, z) && f(x - s, z) && f(x, z + s) && f(x, z - s)) d = s; else break; }
    return d;
  },
  /** distance (m) to the nearest surface railway track, Infinity when none is near */
  railDist(x, z) {
    let best = Infinity;
    for (const c of window.__tw.world.cells.values()) {
      if (x < c.x0 - 80 || x > c.x1 + 80 || z < c.z0 - 80 || z > c.z1 + 80) continue;
      for (const r of c.roads) {
        if (r.tunnel || (r.cls !== 'rail' && r.cls !== 'transit')) continue;
        const p = r.pts;
        for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez; let t = l2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(ax + ex * t - x, az + ez * t - z); if (d < best) best = d; }
      }
    }
    return best;
  },
  /** the carriageway of a main road / motorway the point stands on, or null */
  onMainLane(x, z) {
    const MAIN = { motorway: 1, trunk: 1, primary: 1, secondary: 1, tertiary: 1 };
    for (const c of window.__tw.world.cells.values()) {
      if (x < c.x0 - 40 || x > c.x1 + 40 || z < c.z0 - 40 || z > c.z1 + 40) continue;
      for (const r of c.roads) {
        if (r.tunnel || r.elev || !MAIN[r.cls]) continue;
        const p = r.pts, hw = r.width / 2;
        for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez; let t = l2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.hypot(ax + ex * t - x, az + ez * t - z) < hw - 0.05) return r.cls + (r.name ? ' ' + r.name : '') + ' w=' + r.width.toFixed(1); }
      }
    }
    return null;
  },
  /** how many of 16 directions allow walking `dist` metres from (x,z) (collision only) and the farthest reach */
  freeDirs(x, z, dist = 12) {
    const w = window.__tw.world; let n = 0, best = 0;
    for (let a = 0; a < 16; a++) { let px = x, pz = z; const dx = Math.cos(a * Math.PI / 8), dz = Math.sin(a * Math.PI / 8); for (let i = 0; i < dist / 0.3; i++) { const q = w.collide(px + dx * 0.3, pz + dz * 0.3, 0.35); px = q.x; pz = q.z; } const d = Math.hypot(px - x, pz - z); if (d > dist * 0.6) n++; if (d > best) best = d; }
    return { n, best: +best.toFixed(1) };
  },
  /** full description of where the player stands */
  async where() {
    const G = window.__tw, p = G.player.pos, w = G.world, geo = await this.geo(), ll = geo.worldToLonLat(p.x, p.z);
    const ward = G.places.wardAt(ll.lon, ll.lat);
    const c0 = w.collide(p.x, p.z, 0.35);
    return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), lon: +ll.lon.toFixed(6), lat: +ll.lat.toFixed(6), ward: ward ? ward.name : null, hudWard: document.getElementById('place-ward').textContent, hudTown: document.getElementById('place-town').textContent,
      blocked: w.isBlocked(p.x, p.z, 0.3), pushed: +Math.hypot(c0.x - p.x, c0.z - p.z).toFixed(3), water: !!w.isWater(p.x, p.z), inGen: +this.inGen(p.x, p.z).toFixed(2), depthReal: this.depthReal(p.x, p.z), rail: +Math.min(999, this.railDist(p.x, p.z)).toFixed(1), lane: this.onMainLane(p.x, p.z), free: this.freeDirs(p.x, p.z),
      ready: w.isReadyAt(p.x, p.z), cam: +G.followCam._cur.toFixed(2), camWant: +G.followCam._distNow().toFixed(2), busy: !!G.ui.busy, paused: !!G.paused, noRender: !!G.noRender, open: G.ui._open, gl: window.__glLive(), fade: document.getElementById('fade').classList.contains('on') };
  },
  toasts() { return [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent); },
};
