// page helpers: window.__eye (GPU depth probes with the game's own shaders), window.__rw
window.__rwInit = async () => {
  const THREE = await import('./lib/three.module.min.js'), G = window.__tw, W = G.world, pl = G.player;
  const mk = (w, h) => { const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); return rt; };
  const D = mk(3, 3), C = mk(48, 80), OD = new THREE.WebGLRenderTarget(3, 3, { type: THREE.FloatType }), OC = new THREE.WebGLRenderTarget(48, 80, { type: THREE.FloatType });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor=vec4(texture2D(t,v).r,0.,0.,1.); }', depthTest: false }));
  const qs = new THREE.Scene(); qs.add(q); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bD = new Float32Array(36), bC = new Float32Array(48 * 80 * 4), oc = new THREE.OrthographicCamera(-0.1, 0.1, 0.1, -0.1, 0, 12);
  const depth = (rt, out, cam, w, h, buf) => { const r = G.renderer, v = pl.object3D.visible, t = G.traffic.group.visible, au = r.shadowMap.autoUpdate; pl.object3D.visible = false; G.traffic.group.visible = false; r.shadowMap.autoUpdate = false;
    G.scene.updateMatrixWorld(); cam.updateMatrixWorld(); r.setRenderTarget(rt); r.clear(); r.render(G.scene, cam); q.material.uniforms.t.value = rt.depthTexture; r.setRenderTarget(out); r.render(qs, qc); r.readRenderTargetPixels(out, 0, 0, w, h, buf); r.setRenderTarget(null); pl.object3D.visible = v; G.traffic.group.visible = t; r.shadowMap.autoUpdate = au; };
  window.__eye = {
    // drawn height under (x, z) seen from `up` over y; null: nothing within 12 m
    down(x, z, y, up = 1.3) { oc.position.set(x, y + up, z); oc.rotation.set(-Math.PI / 2, 0, 0); depth(D, OD, oc, 3, 3, bD); const L = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => bD[i * 4]).sort((a, b) => a - b), d = L[4]; return d >= 1 ? null : y + up - d * 12; },
    // what is it that is drawn there: 'prop' | 'model' | 'game' (hides one after the other)
    who(x, z, y, up = 1.3) { const h0 = this.down(x, z, y, up), P = G.plateau && G.plateau.group, hide = [], diff = (h) => h === null ? h0 !== null : h0 === null || Math.abs(h - h0) > 0.05; const cellOf = (o) => /^cell /.test(o.name); const A = G.scene.children.filter((o) => o !== P && o !== G.traffic.group && !cellOf(o) && !o.isLight && !o.isCamera && o.visible);
      const kill = (L) => { for (const o of L) o.visible = false; const h = this.down(x, z, y, up); for (const o of L) o.visible = true; return h; }; const a = kill(A); if (diff(a)) return ['prop', h0, a]; if (P) { const b = kill([P]); if (diff(b)) return ['model', h0, b]; }
      const pr = []; for (const c of G.scene.children) if (cellOf(c)) for (const m of c.children) if (!/^(ground|flat|cut|elevated|building|water)$/.test(m.name) && m.visible) pr.push(m); const d = kill(pr); if (diff(d)) return ['prop', h0, d]; const el = []; for (const c of G.scene.children) if (cellOf(c)) for (const m of c.children) if (m.name === 'elevated') el.push(m); const e = kill(el); if (diff(e)) return ['elevated', h0, e]; return ['ground', h0, null]; },
    // from the camera: share of near pixels (< 0.7 m), share of pixels below the horizon that see no surface, is the head hidden
    cam() { const c = G.camera; depth(C, OC, c, 48, 80, bC); const n = c.near, f = c.far, lin = (d) => n * f / (f - d * (f - n)); let near = 0, voi = 0, dn = 0; const tv = Math.tan(c.fov * Math.PI / 360), pit = c.rotation.x;
      for (let j = 0; j < 80; j++) for (let i = 0; i < 48; i++) { const d = bC[(j * 48 + i) * 4], a = Math.atan(((j + 0.5) / 40 - 1) * tv) + pit; if (d < 1 && lin(d) < 0.7) near++; if (a < -0.12) { dn++; if (d >= 0.99999) voi++; } }
      const h = new THREE.Vector3(pl.pos.x, pl.groundY + 1.2, pl.pos.z), dist = h.distanceTo(c.position); h.project(c); const i = Math.floor((h.x + 1) * 24), j = Math.floor((h.y + 1) * 40); let hid = 0; if (i >= 0 && j >= 0 && i < 48 && j < 80) hid = lin(bC[(j * 48 + i) * 4]) < dist * 0.93 - 0.3 ? 1 : 0;
      return { near: near / 3840, voi: dn ? voi / dn : 0, hid, d: G.followCam._cur }; },
  };
  const I = G.input, mv = { x: 0, y: 0 }, st = { run: false };
  const R = window.__rw = { mv, st,
    grab() { Object.defineProperty(I, 'move', { configurable: true, get: () => mv }); Object.defineProperty(I, 'run', { configurable: true, get: () => st.run }); G.__raf = G.paused; },
    drop() { delete I.move; delete I.run; },
    // region reachable with real steps from here, until it is `far` away; returns {free, area, list}
    flood(x, z, y, far) { const C = 0.25, seen = new Map(), Q = [[0, 0, x, z, y]]; seen.set('0,0', 1); for (let h = 0; h < Q.length && h < 30000; h++) { const [i, j, px, pz, py] = Q[h]; if (Math.hypot(px - x, pz - z) > far) return { free: true, n: h };
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + ',' + (j + b); if (seen.has(k)) continue; const tx = x + (i + a) * C, tz = z + (j + b) * C, r = pl._hop(px, pz, tx - px, tz - pz, py); if (!r || Math.hypot(r.x - tx, r.z - tz) > 0.14) continue; seen.set(k, 1); Q.push([i + a, j + b, r.x, r.z, +W.floorY(r.x, r.z, py)]); } }
      return { free: false, area: +(Q.length * C * C).toFixed(1) }; },
    // is he on a railway or an expressway?
    on(x, z, y) { const c = W.cellAt(x, z); if (!c) return ''; for (const rd of c.roads) { const rail = rd.cls === 'rail' || rd.cls === 'transit'; if (!rail && rd.cls !== 'motorway') continue; if (rd.tunnel) continue; const p = rd.pts, w = rail ? 0.9 : rd.width / 2 - 0.5; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)); if (Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) > w) continue; const ry = rd.ey && rd.on && rd.on[i >> 1] ? rd.ey[i >> 1] + (rd.ey[(i >> 1) + 1] - rd.ey[i >> 1]) * t : W.terrainY(x, z); if (Math.abs(ry - y) < 1.2) return rd.cls; } } return ''; },
  };
};
