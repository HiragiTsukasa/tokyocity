// Page side of the gate tools: a picture of the game as it is at this moment, but with everything out of it that differs from run to run (cars, people, trains, the player;
// clouds, ripples and signal lamps at a fixed time), and a list of what stands there.   ctx.addInitScript(require('./still.js'))
//   __still.shot(render?) → data URL (draws once by itself: the frame of the game is not disturbed);  __still.inv() → models, cells, houses hidden, near parts, props
module.exports = () => {
  const S = window.__still = { M: null, on: 0 };
  const load = () => { if (S.asked || !document.querySelector('script[src*="main.js"], link[href*="?v="]')) return; S.asked = 1; const v = (document.documentElement.innerHTML.match(/[?]v=(\d+)/) || [0, '8'])[1]; import(new URL('./js/meshers.js?v=' + v, location.href).href).then((m) => { S.M = m; }); import(new URL('./js/geo.js?v=' + v, location.href).href).then((m) => { S.geo = m; }); };
  document.addEventListener('DOMContentLoaded', () => setTimeout(load, 0));
  S.shot = (render, cam) => {
    const G = window.__tw, R = G.renderer, T = G.traffic || {}, was = [], hide = (m) => { if (m && m.visible) { was.push(m); m.visible = false; } };
    for (const m of [T.pedBox, T.pedHead, T.trainMesh, T.cabMesh, T.beamMesh, T.wayMesh, ...(T.carMeshes || []), T.group, G.player.object3D]) hide(m);
    const sky = G.sky && G.sky._uniforms.uTime, t0 = sky && sky.value, lamp = G.props && G.props.mats && G.props.mats.lamp && G.props.mats.lamp.uniforms.uTime, l0 = lamp && lamp.value, no = window.__noDraw, keep = {};
    const U = G.skyline && G.skyline.U; if (S.settled && U) { for (const k of ['uGround', 'uCity']) if (U[k]) keep[k] = U[k].value; const y = G.world.terrainY(G.player.pos.x, G.player.pos.z); if (U.uGround) U.uGround.value = y; if (U.uCity) U.uCity.value = G.skyline._want; }
    if (sky) sky.value = 100; if (lamp) lamp.value = 10; if (S.M) S.M.updateMaterials(50); window.__noDraw = false; let u = '';
    try { (render || R.render).call(R, G.scene, cam || G.camera); u = R.domElement.toDataURL('image/png'); } finally { window.__noDraw = no; for (const m of was) m.visible = true; if (sky) sky.value = t0; if (lamp) lamp.value = l0; for (const k in keep) U[k].value = keep[k]; }
    return u;
  };
  S.inv = () => {
    const G = window.__tw, P = G.plateau, W = G.world, p = G.focus || G.player.pos, D = (r) => Math.round(Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1))), o = { m: {}, c: {} };
    if (P) for (const t of P.tiles.values()) if (t.state === 3) o.m[t.key] = [D(t.leaf), t.textured ? 1 : 0, P._wallDirty.has(t) ? 1 : 0, t.cut ? t.cut.size : 0];
    for (const c of W.cells.values()) { let hid = 0, near = 0, tri = 0; for (const b of c.buildings) if (b.hidden) hid++; const nm = {};
      for (const m of c.meshes || []) { const u = m.userData, all = m.geometry.index ? m.geometry.index.count : 0; nm[m.name] = (nm[m.name] || 0) + all / 3; if (u.near) { const r = m.geometry.drawRange; if (m.visible) near += Math.max(0, Math.min(all, r.start + r.count) - u.near); for (const q of u.pieces || []) if (q.visible && q.geometry.drawRange.start >= u.near) near += q.geometry.drawRange.count; } }
      o.c[c.key] = [D(c), hid, c.meshes ? 1 : 0, near / 3, JSON.stringify(nm)]; }
    { let n = 0, d = 9999; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const r = Math.hypot(i, j) * 30; if (r > 360) continue; const c = W._cellAt(p.x + i * 30, p.z + j * 30); if (!c || !c.meshes) { n++; if (r < d) d = r; } } o.none = [n, n ? Math.round(d) : null]; }      // (places within 360 m without ground, and the nearest)
    o.pos = [+G.player.pos.x.toFixed(3), +G.player.pos.z.toFixed(3), +G.player.groundY.toFixed(3), +G.player.heading.toFixed(4)]; o.cam = [G.camera.position.x, G.camera.position.y, G.camera.position.z, G.followCam.yaw].map((v) => +v.toFixed(3)); o.q = G.config.quality; o.fog = G.scene.fog.far;
    return o;
  };
};
