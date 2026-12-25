// looks for holes: renders the built world with a magenta clear colour and no sky, from random viewpoints beside the water and from
// straight above, and lists the places where a pixel that must show ground, water or a bank shows nothing.
// usage: node holes.js <name> <place|lat,lon> [--q mid] [--mobile] [--plateau 0] [--n views] [--seed s]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js'), fs = require('fs');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ root: opt('root', undefined), mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 900, height: 600 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 4); await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(async ([nv, seed, keep]) => {
      const BD = await import('./js/beds.js?' + (globalThis.VQ || 'v=4')), G = window.__tw, W = G.world, THREE = await import('./lib/three.module.min.js?' + (globalThis.VQ || 'v=4')).catch(() => import('three')), R = G.renderer, S = G.scene;
      let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
      const dome = S.getObjectByName('sky-dome'), bg = S.background, fog = S.fog; dome.visible = false; S.background = null; if (fog) { G._f = [fog.near, fog.far]; fog.near = 1e6; fog.far = 2e6; }
      const w = 360, h = 240, rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true }), buf = new Uint8Array(w * h * 4), cam = new THREE.PerspectiveCamera(60, w / h, 0.3, 2000), v = new THREE.Vector3(), old = R.getClearColor(new THREE.Color()), oa = R.getClearAlpha();
      const cells = [...W.cells.values()].filter((c) => c.group && c.group.parent && c.group.visible && c.lat), at = (x, z) => cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1);
      const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) c = !c; } return c; };
      const surf = (c, x, z) => { for (let i = 0; i < c.water.length; i++) if (inR(c.water[i], x, z)) return (c.tw || W.hydro.at(c.tx, c.ty)).level(c.waterBody[i], x, z); if (c.beds && c.beds.cut) { const b = BD.bedAt(c.beds, x, z); if (b === b) return b; } return c.lat.heightAt(x, z); };
      const shot = () => { R.setRenderTarget(rt); R.setClearColor(0xff00ff, 1); R.clear(); R.render(S, cam); R.readRenderTargetPixels(rt, 0, 0, w, h, buf); R.setRenderTarget(null); };
      const found = new Map(), worst = []; let views = 0, px = 0, holes = 0;
      const png = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h); for (let j = 0; j < h; j++) im.data.set(buf.subarray(j * w * 4, j * w * 4 + w * 4), (h - 1 - j) * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); return cv.toDataURL('image/png'); };
      const scan = (tag) => {
        shot(); views++;
        const o = cam.position, h0 = holes;
        for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
          const k = (j * w + i) * 4;
          if (!(buf[k] > 250 && buf[k + 1] < 5 && buf[k + 2] > 250)) continue;
          v.set((i + 0.5) / w * 2 - 1, (j + 0.5) / h * 2 - 1, 0.5).unproject(cam).sub(o).normalize();
          if (v.y > -0.01) continue;
          let fx = 0, fz = 0, fs = false;
          for (let t = 0.5; t < 260; t += 0.5) {
            const x = o.x + v.x * t, y = o.y + v.y * t, z = o.z + v.z * t, c = at(x, z);
            if (!c) break;
            const sy = surf(c, x, z);
            if (!fs && y < sy) { fs = true; let lo = t - 0.5, hi = t; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, mx = o.x + v.x * m, mz = o.z + v.z * m, mc = at(mx, mz); if (mc && o.y + v.y * m < surf(mc, mx, mz)) hi = m; else lo = m; } fx = o.x + v.x * hi; fz = o.z + v.z * hi; }
            if (y < sy - 0.9) { holes++; const q = Math.round(fx / 4) + ':' + Math.round(fz / 4); let f = found.get(q); if (!f) found.set(q, f = { n: 0, x: fx, y, z: fz, cell: c.gx + ',' + c.gy, tag, eye: [o.x, o.y, o.z].map((e) => +e.toFixed(1)) }); f.n++; break; }
          }
        }
        px += w * h;
        const nh = holes - h0;
        if (nh > 30) { worst.push({ nh, tag, eye: [o.x, o.y, o.z].map((e) => +e.toFixed(1)), png: png() }); worst.sort((a, b) => b.nh - a.nh); if (worst.length > keep) worst.length = keep; }
      };
      // from straight above, cell by cell
      const wet = cells.filter((c) => c.opening), p0 = G.player.pos;
      wet.sort((a, b) => Math.hypot(a.ox - p0.x, a.oz - p0.z) - Math.hypot(b.ox - p0.x, b.oz - p0.z));
      for (const c of wet.slice(0, 14)) { cam.position.set((c.x0 + c.x1) / 2 + 3, c.lat.heightAt((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) + 230, (c.z0 + c.z1) / 2 + 3); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld(); scan('top'); }
      cam.up.set(0, 1, 0);
      const spots = [];
      for (const c of wet) for (const q of c.shores) for (let i = 0; i + 1 < q.n; i++) { const L = Math.hypot(q.p[i * 2 + 2] - q.p[i * 2], q.p[i * 2 + 3] - q.p[i * 2 + 1]); for (let t = L * rnd(); t < L; t += 12) spots.push([q.p[i * 2] + (q.p[i * 2 + 2] - q.p[i * 2]) * t / L, q.p[i * 2 + 1] + (q.p[i * 2 + 3] - q.p[i * 2 + 1]) * t / L, q.lv[i], c]); }
      for (let k = 0; k < nv && spots.length; k++) {
        const q = spots[Math.floor(rnd() * spots.length)], az = rnd() * 6.283, el = [0.06, 0.15, 0.35, 0.6, 0.9][k % 5], d = 8 + rnd() * 50, x = q[0] + Math.cos(az) * d, z = q[1] + Math.sin(az) * d, c = at(x, z);
        if (!c || W._shoreNear(x, z, 1.2)) continue;
        const y0 = surf(c, x, z) + 1.6, ty = (q[2] + q[3].lat.heightAt(q[0], q[1])) / 2;
        cam.position.set(x, Math.max(y0, ty + d * Math.tan(el)), z); cam.lookAt(q[0], ty, q[1]); cam.updateMatrixWorld(); scan('eye');
      }
      rt.dispose(); R.setClearColor(old, oa); dome.visible = true; S.background = bg; if (fog) { fog.near = G._f[0]; fog.far = G._f[1]; }
      return { worst, cells: cells.length, wet: wet.length, spots: spots.length, views, px, holes, list: [...found.values()].sort((a, b) => b.n - a.n).slice(0, 14).map((f) => ({ ...f, x: +f.x.toFixed(2), y: +f.y.toFixed(1), z: +f.z.toFixed(2) })) };
    }, [+opt('n', 120), +opt('seed', 7), +opt('keep', 4)]);
    console.log(name, `cells ${r.cells} wet ${r.wet} views ${r.views} hole pixels ${r.holes} of ${r.px}`);
    for (const f of r.list) console.log('   ', f.n, 'at', f.x, f.y, f.z, 'cell', f.cell, f.tag, 'eye', f.eye.join(' '));
    r.worst.forEach((q, i) => { const f = `/tmp/claude-0/s/543019230490/scratchpad/tw/shots/${name}_h${i}.png`; fs.writeFileSync(f, Buffer.from(q.png.split(',')[1], 'base64')); console.log('   picture', f, q.nh, q.tag, q.eye.join(' ')); });
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 3).join('\n   '));
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
