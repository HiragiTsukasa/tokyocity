// Is what the player stands on what is drawn? For points on decks, beside water, beside / on track beds and anywhere on land:
// world.groundY against the height of the first thing drawn below y + 0.9 m (a tiny orthographic view from above, so that
// the openings in the ground count).   usage: node floor.js <name> <place|lat,lon> [--q mid] [--n 300] [--plateau 0] [--list]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ root: opt('root', undefined), viewport: { width: 700, height: 500 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 4); await H.page.waitForTimeout(1200);
    const r = await H.page.evaluate(async ([N, seed]) => {
      const G = window.__tw, W = G.world, THREE = await import('./lib/three.module.min.js?' + (globalThis.VQ || 'v=4')).catch(() => import('three')), R = G.renderer, S = G.scene;
      let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
      const cells = [...W.cells.values()].filter((c) => c.group && c.group.parent && c.group.visible && c.lat);
      const at = (x, z) => cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1);
      const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) c = !c; } return c; };
      const wet = (x, z) => { const c = at(x, z); return !c || c.water.some((w) => inR(w, x, z)); };
      // only the surfaces
      const keep = new Set(['ground', 'roads', 'elevated', 'water']), hidden = [];
      const top = S.children.slice();
      S.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !(keep.has(o.name) && cells.some((c) => c.group === o.parent)) && o.visible) { hidden.push(o); o.visible = false; } });
      const w = 4, rt = new THREE.WebGLRenderTarget(w, w, { depthBuffer: true, depthTexture: new THREE.DepthTexture(w, w, THREE.UnsignedIntType) }), out = new THREE.WebGLRenderTarget(w, w), buf = new Uint8Array(w * w * 4);
      const NEAR = 0.02, FAR = 6, cam = new THREE.OrthographicCamera(-0.02, 0.02, 0.02, -0.02, NEAR, FAR);
      const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.depthTexture } }, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ float d = texture2D(t, u).x; vec3 e = fract(vec3(1., 255., 65025.) * d); e -= e.yzz * vec3(1./255., 1./255., 0.); gl_FragColor = vec4(d >= 1. ? vec3(1.) : e, 1.); }', depthTest: false, depthWrite: false })));
      const drawn = (x, z, y) => {
        cam.position.set(x, y, z); cam.up.set(0, 0, -1); cam.lookAt(x, y - 1, z); cam.updateMatrixWorld(true);
        R.setRenderTarget(rt); R.clear(); R.render(S, cam); R.setRenderTarget(out); R.render(qs, qc); R.readRenderTargetPixels(out, 0, 0, w, w, buf); R.setRenderTarget(null);
        const k = (1 * w + 1) * 4, d = buf[k] / 255 + buf[k + 1] / 65025 + buf[k + 2] / 16581375;
        return d > 0.9999 ? NaN : y - NEAR - d * (FAR - NEAR);
      };
      const res = {}, put = (kind, x, z, y) => {
        const g = W.groundY(x, z, y), d = drawn(x, z, g + 0.9), q = res[kind] || (res[kind] = { n: 0, miss: 0, d: [], bad: [] });
        q.n++;
        if (!(d === d)) { q.miss++; if (q.bad.length < 40) q.bad.push([+x.toFixed(1), +z.toFixed(1), +g.toFixed(2), null]); return; }
        q.d.push(d - g); if (Math.abs(d - g) > 0.12 && q.bad.length < 40) q.bad.push([+x.toFixed(1), +z.toFixed(1), +g.toFixed(2), +(d - g).toFixed(2)]);
      };
      const near = 230, px = G.player.pos.x, pz = G.player.pos.z, ok = (x, z) => Math.hypot(x - px, z - pz) < near && at(x, z);
      // on decks
      const D = []; for (const c of cells) for (const d of c.decks) if (!d.rail && !d.ring && d.rd) for (let i = 0; i + 3 < d.pts.length; i += 2) { const l = Math.hypot(d.pts[i + 2] - d.pts[i], d.pts[i + 3] - d.pts[i + 1]); if (l > 0.05) D.push([d, i, l]); }
      for (let k = 0, t = 0; k < N && t < N * 12 && D.length; t++) {
        const [d, i, l] = D[Math.floor(rnd() * D.length)], u = rnd(), v = -d.r + 0.25 + rnd() * Math.max(0, d.l + d.r - 0.5), ex = (d.pts[i + 2] - d.pts[i]) / l, ez = (d.pts[i + 3] - d.pts[i + 1]) / l;
        const x = d.pts[i] + ex * l * u + ez * v, z = d.pts[i + 1] + ez * l * u - ex * v, y = d.ey[i / 2] + (d.ey[i / 2 + 1] - d.ey[i / 2]) * u;
        if (!ok(x, z)) continue; k++; put('deck', x, z, y + 0.1);
      }
      // land beside the water
      const E = []; for (const c of cells) for (const S of c.shores) if (S.face >= 0 && S.face !== 6) for (let i = 0; i + 1 < S.n; i++) { const l = Math.hypot(S.p[i * 2 + 2] - S.p[i * 2], S.p[i * 2 + 3] - S.p[i * 2 + 1]); if (l > 0.2) E.push([S, i, l]); }
      for (let k = 0, t = 0; k < N && t < N * 12 && E.length; t++) {
        const [S, i, l] = E[Math.floor(rnd() * E.length)], u = rnd(), v = 0.6 + rnd() * 4.4, ex = (S.p[i * 2 + 2] - S.p[i * 2]) / l, ez = (S.p[i * 2 + 3] - S.p[i * 2 + 1]) / l, x = S.p[i * 2] + ex * l * u + ez * v, z = S.p[i * 2 + 1] + ez * l * u - ex * v;
        if (!ok(x, z) || wet(x, z)) continue; k++; put('bank', x, z);
      }
      // beside tracks
      const T = []; for (const c of cells) for (const L of c.tracks || []) if (L.pts) for (let i = 0; i + 3 < L.pts.length; i += 2) { const l = Math.hypot(L.pts[i + 2] - L.pts[i], L.pts[i + 3] - L.pts[i + 1]); if (l > 0.2) T.push([L.pts, i, l]); }
      for (let k = 0, t = 0; k < N && t < N * 12 && T.length; t++) {
        const [p, i, l] = T[Math.floor(rnd() * T.length)], u = rnd(), v = (rnd() - 0.5) * 24, ex = (p[i + 2] - p[i]) / l, ez = (p[i + 3] - p[i + 1]) / l, x = p[i] + ex * l * u + ez * v, z = p[i + 1] + ez * l * u - ex * v;
        if (!ok(x, z) || wet(x, z)) continue; k++; put('track', x, z);
      }
      for (let k = 0, t = 0; k < N && t < N * 12; t++) { const x = px + (rnd() - 0.5) * 2 * near, z = pz + (rnd() - 0.5) * 2 * near; if (!ok(x, z) || wet(x, z)) continue; k++; put('land', x, z); }
      for (const o of hidden) o.visible = true;
      for (const k in res) { const q = res[k]; q.d.sort((a, b) => a - b); const f = (p) => +(q.d[Math.min(q.d.length - 1, Math.floor(p * q.d.length))] || 0).toFixed(3); q.p = [f(0), f(0.01), f(0.05), f(0.5), f(0.95), f(0.99), f(1)]; q.out = q.d.filter((v) => Math.abs(v) > 0.12).length; delete q.d; }
      return res;
    }, [+opt('n', 300), +opt('seed', 7)]);
    for (const k in r) { console.log(name, k, 'points', r[k].n, 'nothing drawn', r[k].miss, 'off by > 0.12 m', r[k].out, 'drawn − floor min/1/5/50/95/99/max', r[k].p.join(' ')); if (flag('list')) for (const b of r[k].bad) console.log('   ', JSON.stringify(b)); }
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 3).join(' | '));
  } catch (e) { console.log(name, 'FAILED', e.stack || e); code = 1; }
  await H.close(); process.exit(code);
})();
