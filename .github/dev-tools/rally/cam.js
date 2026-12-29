// Does anything stand between the player and the camera? Asked of what is DRAWN (depth of the scene seen from the player's shoulder towards the lens), not of the game's own tests.
//   PERFAB=<dir with checkouts and tools/>/ node cam.js <root> <place,place,…> [--q low|mid] [--spots 8] [--pic dir] [--walk 6]
// Per place: travel there as a player does (station list or a point), then the place of arrival and seeded places within 60 m: 3 pitches x 16 directions, the camera put there at once
// (snap: the first picture); then walks of 8 s by hand clock with the camera turning. Counts: mid = something in the way to the middle of the lens, near = only to a corner of its near plane.
const { open, settle, sleep } = require('../perf/lib.js'), fs = require('fs');
const A = process.argv.slice(2), [root, list] = A, opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const P = { tokyo: ['s:ueno', 's:tokyo'], sakuragaoka: [35.65695, 139.70120], under246: [35.65655, 139.70190], scramble: [35.65950, 139.70055], ebisu: ['s:ebisu'], soshigaya: ['s:soshigaya-okura'], yurakucho: [35.67480, 139.76270], setagaya: [35.64600, 139.65300],
  shibuyadeck: [35.65800, 139.70300], nishishinjuku: [35.69060, 139.69850], akihabara: [35.69840, 139.77310], nihombashi: [35.68400, 139.77440], okutama: ['s:oku-tama'], kanda: ['s:kanda'], ueno: ['s:ueno'], tachikawa: ['s:tachikawa'], asakusabashi: ['s:asakusabashi'], nakameguro: ['s:naka-meguro'], ginza: ['s:ginza'], roppongi: [35.66280, 139.73150], tokyopt: [35.68140, 139.76555] };
const lib = async () => {
  const T = await import(new URL('lib/three.module.min.js', document.baseURI).href), G = window.__tw, R = G.renderer, N = 8;
  const rt = new T.WebGLRenderTarget(N, N, { depthTexture: new T.DepthTexture(N, N), minFilter: T.NearestFilter, magFilter: T.NearestFilter }), out = new T.WebGLRenderTarget(N, N, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const qm = new T.ShaderMaterial({ uniforms: { d: { value: rt.depthTexture } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D d; varying vec2 u; void main(){ float z = min(texture2D(d, u).r, 0.99999); gl_FragColor = vec4(fract(z), fract(z * 255.), fract(z * 65025.), 1.); }', depthTest: false, depthWrite: false, toneMapped: false });
  const qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); { const m = new T.Mesh(new T.PlaneGeometry(2, 2), qm); m.frustumCulled = false; qs.add(m); }
  const oc = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10), buf = new Uint8Array(N * N * 4), a = new T.Vector3();
  const C = window.__cam = { say: [] };
  // depths (m from the shoulder) of the first thing drawn on the way to the lens: [middle, nearest of the corners of the near plane], Infinity = free
  const look = (skip) => {
    const c = G.camera, p = G.followCam; a.set(p._px, p._py, p._pz); const d = a.distanceTo(c.position);
    if (d < 0.05) return [Infinity, Infinity, d];
    const hh = Math.max(0.03, c.near * Math.tan(c.fov * Math.PI / 360)), hw = hh * c.aspect;
    oc.left = -hw; oc.right = hw; oc.top = hh; oc.bottom = -hh; oc.near = 0.02; oc.far = d; oc.updateProjectionMatrix(); oc.position.copy(a); oc.up.set(0, 1, 0); if (Math.abs(c.position.y - a.y) > 0.99 * d) oc.up.set(1, 0, 0); oc.lookAt(c.position); oc.updateMatrixWorld();
    const hid = []; for (const o of G.scene.children) if (o.visible && (['player', 'traffic', 'props', 'skyline', 'sky-dome'].includes(o.name) || (skip && skip(o)))) { o.visible = false; hid.push(o); }
    for (const o of G.scene.children) if (o.visible && o.name.startsWith('cell')) for (const q of o.children) if (q.visible && q.name === 'props') { q.visible = false; hid.push(q); }
    const sh = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); R.clear(); R.render(G.scene, oc); R.setRenderTarget(out); R.render(qs, qc); R.readRenderTargetPixels(out, 0, 0, N, N, buf); R.setRenderTarget(null); R.shadowMap.autoUpdate = sh; for (const o of hid) o.visible = true;
    let m = Infinity, e = Infinity; for (let i = 0; i < N * N; i++) { const z = buf[i * 4] / 255 + buf[i * 4 + 1] / 65025; if (z > 0.998) continue; const v = z * (oc.far - 0.02) + 0.02, x = i % N, y = i / N | 0; if (x > 2 && x < 5 && y > 2 && y < 5) m = Math.min(m, v); e = Math.min(e, v); }
    return [m, e, d];
  };
  C.look = look;
  C.who = () => { const w = []; for (const o of G.scene.children) { if (!o.visible || !o.isObject3D || !(o.children.length || o.isMesh)) continue; if (['player', 'traffic', 'props', 'skyline', 'sky-dome'].includes(o.name)) continue; const r = look((q) => q !== o); if (r[1] < Infinity) { let s = o.name.split(' ')[0]; if (s === 'cell') { const nm = []; for (const m of o.children) { if (m.name === 'props' || (!m.visible && !m.children.length)) continue; const v = o.children.map((q) => q.visible); o.children.forEach((q) => { if (q !== m) q.visible = false; }); if (look((q) => q !== o)[1] < Infinity) nm.push(m.name || m.type); o.children.forEach((q, i) => { q.visible = v[i]; }); } s += ':' + nm.join('+'); } w.push(s); } } return w.join(','); };
  C.spots = (n, m) => { const W = G.world, p = G.player.pos, x0 = m ? m[0] : p.x, z0 = m ? m[1] : p.z, L = [[p.x, p.z]];      // (m: the middle, the same in every checkout wherever he has arrived)
    let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 12000 && L.length <= n; i++) { const an = rnd() * 6.2832, r = 6 + rnd() * 54, x = x0 + Math.sin(an) * r, z = z0 + Math.cos(an) * r, y = W.terrainY(x, z); if ((L.length & 1) && !W.isBlocked(x, z, 1.6, false, y) && !W.wallAt(x, z, 1.6, y + 1.5)) continue; if (W.cellAt(x, z) && !W.isBlocked(x, z, 0.4, true, y) && !W.barred(x, z, 0.4, y, true) && W.roofY(x, z, y) - y > 2.1 && !W.isAstray(x, z, y) && !(G.plateau && G.plateau.heightAt(x, z) >= 0 && G.plateau.footAt(x, z))) L.push([x, z]); } return L; };
  const jpg = () => { R.render(G.scene, G.camera); return R.domElement.toDataURL('image/jpeg', 0.7); };
  // at the thing hit: its height above his feet, that of the lens, of the roof over him there, of the floor there, how near a wall, a pier, a house is
  const about = (t) => { const F = G.followCam, c = G.camera.position, W = G.world, f = F._py - 1.5, x = F._px + (c.x - F._px) * t, z = F._pz + (c.z - F._pz) * t, y = F._py + (c.y - F._py) * t, r = (q) => { for (const e of [0.05, 0.32, 0.6, 1.2]) if (q(e)) return e; return '-'; }; return `| hit ${(y - f).toFixed(2)} lens ${(c.y - f).toFixed(2)} roof ${(W.roofY(x, z, f) - f).toFixed(2)} floor ${(W.floorY(x, z, f) - f).toFixed(2)} ground ${(W.terrainY(x, z) - f).toFixed(2)} wall ${r((e) => W.wallAt(x, z, e, y))} pier ${r((e) => W._columnPush(x, z, e, f, true))} house ${r((e) => W.isBlocked(x, z, e, false, f))} fence ${r((e) => W._fencePush(x, z, e, f))} aloft ${W._aloft(F._px, F._pz, f) ? 1 : 0} ${bar(x, z, f)}`; };
  const bar = (x, z, f) => { let b = 1.3, o = ''; for (const c of G.world.cells.values()) for (const B of c.barriers) { const p = B.pts; for (let k = 0; k + 3 < p.length; k += 2) { const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - p[k]) * ex + (z - p[k + 1]) * ez) / l)), d = Math.hypot(p[k] + ex * t - x, p[k + 1] + ez * t - z); if (d < b) { b = d; o = `bar ${d.toFixed(2)} ${Object.keys(B).filter((q) => q !== 'pts' && B[q] !== undefined && B[q] !== null && B[q] !== false).map((q) => q + '=' + (B[q].length ? (B[q][k >> 1] - f).toFixed(2) : B[q])).join(' ')}`; } } } return o; };
  const note = (S, r, tag, pic) => { S.n++; const k = r[0] < Infinity ? 'mid' : r[1] < Infinity ? 'near' : null; if (r[2] < 0.75) S.fp++; if (!k) return; S[k]++; const w = C.who(), F = G.followCam; S.by[k + ' ' + w] = (S.by[k + ' ' + w] || 0) + 1; if (C.say.length < 60) C.say.push([k, tag, F._px.toFixed(1), F._pz.toFixed(1), F.yaw.toFixed(2), F.pitch.toFixed(2), 'boom', r[2].toFixed(2), 'at', Math.min(r[0], r[1]).toFixed(2), w, about(Math.min(r[0], r[1]) / r[2])].join(' ')); if (pic && k === 'mid' && C.pics.length < 3) C.pics.push(jpg()); };
  C.pics = [];
  C.arrive = (x, z, S, pic) => { const y = x === G.player.pos.x && z === G.player.pos.z ? undefined : G.world.terrainY(x, z); if (y !== undefined) G.player.teleport(x, z, 0, y); const F = G.followCam; for (const p of [-0.35, 0.2, 0.85]) for (let k = 0; k < 16; k++) { F.yaw = k * Math.PI / 8 - Math.PI; F.pitch = p; F.snap(); G.scene.updateMatrixWorld(); note(S, look(), 'still', pic); } };
  C.walk = (x, z, pitch, h, S) => { const I = G.input, F = G.followCam; G.player.teleport(x, z, h, G.world.terrainY(x, z)); F.pitch = pitch; F.yaw = h; F.snap(); const was = [G.paused, I.enabled, I._stickX, I._stickY]; G.paused = false; I.enabled = true; let last = F._cur, dir = 0, t0 = 0;
    for (let i = 0; i < 240; i++) { I._stickX = Math.sin(i * 0.02 + h) * 0.5; I._stickY = 0.8; F.yaw += 0.02 * Math.sin(i * 0.013); if (i % 80 > 40) F.yaw += 0.03; const q = performance.now(); G.player.update(1 / 30); const q1 = performance.now(); F.update(1 / 30); t0 += performance.now() - q1; const d = G.camera.position.distanceTo(a.set(F._px, F._py, F._pz)), e = d - last; if (Math.abs(e) > 0.8) S.jump++; if (Math.abs(e) > 0.05 && dir * e < 0) S.turn++; if (Math.abs(e) > 0.05) dir = e; last = d; if (i % 4 === 0) { note(S, look(), 'walk', false); } }
    S.ms += t0; S.fr += 240; G.paused = was[0]; I.enabled = was[1]; I._stickX = was[2]; I._stickY = was[3]; S.way = (S.way || 0) + Math.round(Math.hypot(G.player.pos.x - x, G.player.pos.z - z)); };
  // every picture from the first one after an arrival on, for a while, the camera left alone or turned slowly round
  C.follow = async (ms) => { const S = { n: 0, mid: 0, near: 0, fp: 0, by: {} }; let t0 = performance.now(), hid = document.getElementById('fade'); while (performance.now() - t0 < ms) { await new Promise((g) => requestAnimationFrame(() => setTimeout(g))); if (G.noRender || G.still) { t0 = performance.now(); if (C.stop) break; continue; } note(S, look(), 'first ' + Math.round(performance.now() - t0) + ' ms', true); G.followCam.yaw += 0.05; } return S; };
  C.jpg = jpg; return 1;
};
(async () => {
  const names = list.split(','), f = P[names[0]], bootAt = typeof f[0] === 'number' ? f : [35.70, 139.77], { pg, errs, end, N } = await open(root, names[0] === 'tokyo' ? [35.6815, 139.7655] : bootAt, opt('q', 'low'), { most: 60000, quiet: 3000 });
  await pg.evaluate(lib); if (A.includes('--blind')) await pg.evaluate(() => { const F = window.__tw.followCam; F._limit = (w) => w; });      // (the tool against itself: a camera that avoids no walls)
  const pic = opt('pic', ''), tot = {}; if (pic) fs.mkdirSync(pic, { recursive: true });
  for (const nm of names) {
    try {
      for (const t of typeof P[nm][0] === 'number' ? [P[nm]] : P[nm]) {
        if (opt('rate')) N.rate(+opt('rate'));
        const lastT = t === P[nm][P[nm].length - 1] || typeof t !== 'string', fol = opt('follow') && lastT ? (await pg.evaluate(() => { window.__tw.noRender = true; window.__cam.pics = []; window.__cam.say = []; }), pg.evaluate((ms) => window.__cam.follow(ms), +opt('follow'))) : null;
        const r = await pg.evaluate(async (t) => { const G = window.__tw; if (typeof t === 'string') { const ok = await G.ui.travelToStation(G.rail.byId(t.slice(2))); return ok; } const g = await import(new URL('js/geo.js?v=10', document.baseURI).href), w = g.lonLatToWorld(t[1], t[0]); return G.ui.travelToPoint({ x: w.x, z: w.z }); }, t);
        if (fol) { console.log(nm, 'FOLLOW', JSON.stringify(await fol)); const q = await pg.evaluate(() => ({ p: window.__cam.pics, s: window.__cam.say })); console.log(q.s.slice(0, 8).map((s) => '   ' + s).join('\n')); if (pic) q.p.forEach((p, i) => fs.writeFileSync(`${pic}/${root}_${nm}_follow${i}.jpg`, Buffer.from(p.split(',')[1], 'base64'))); }
        if (!r) console.log(nm, 'travel failed', t);
        if (pic && t === P[nm][P[nm].length - 1] || typeof t !== 'string') { await sleep(300); if (pic) fs.writeFileSync(`${pic}/${root}_${nm}_first.jpg`, Buffer.from((await pg.evaluate(() => window.__cam.jpg())).split(',')[1], 'base64')); }
      }
      await sleep(3000);
      const L = await pg.evaluate(async ([n, t]) => { window.__cam.pics = []; window.__cam.say = []; const G = window.__tw; let m; if (typeof t === 'string') { const s = G.rail.byId(t.slice(2)); m = [s.x, s.z]; } else { const g = await import(new URL('js/geo.js?v=10', document.baseURI).href), w = g.lonLatToWorld(t[1], t[0]); m = [w.x, w.z]; } return window.__cam.spots(n, m); }, [+opt('spots', 8), typeof P[nm][0] === 'number' ? P[nm] : P[nm][P[nm].length - 1]]), at = opt('at'), S = { n: 0, mid: 0, near: 0, fp: 0, by: {} }, W = { n: 0, mid: 0, near: 0, fp: 0, jump: 0, turn: 0, ms: 0, fr: 0, by: {} };
      if (at) L.splice(0, L.length, ...at.split(';').map((q) => q.split(',').map(Number)));
      if (opt('still', '1') !== '0') for (const [x, z] of L) Object.assign(S, await pg.evaluate(([x, z, S]) => { window.__cam.arrive(x, z, S, true); return S; }, [x, z, S]));
      for (let i = 0; i < +opt('walk', 6) && i < L.length; i++) Object.assign(W, await pg.evaluate(([x, z, p, h, S]) => { window.__cam.walk(x, z, p, h, S); return S; }, [...L[i], [-0.35, 0.2, 0.85][i % 3], i * 1.7, W]));
      const { pics, say } = await pg.evaluate(() => ({ pics: window.__cam.pics, say: window.__cam.say }));
      if (pic) pics.forEach((p, i) => fs.writeFileSync(`${pic}/${root}_${nm}_bad${i}.jpg`, Buffer.from(p.split(',')[1], 'base64')));
      W.ms = +(W.ms / Math.max(1, W.fr)).toFixed(3); console.log(nm, 'player', L[0].map((v) => v.toFixed(1)).join(), 'STILL', JSON.stringify(S), 'WALK', JSON.stringify(W)); if (opt('say', '')) console.log(say.slice(0, +opt('say')).map((s) => '   ' + s).join('\n'));
    } catch (e) { console.log(nm, 'ERROR', String(e.message).slice(0, 300)); }
  }
  console.log('errors', errs.length, errs.slice(0, 3).join(' | ').slice(0, 300)); await end();
})();
