// what is drawn at a pixel of the last camera: ARG { px:[[x,y],..], w, h }
const G = window.__tw, W = G.world, THREE = (G.THREE || (await import(ARG.three || './lib/three.module.min.js'))); const cam = G.camera; cam.updateMatrixWorld(); const out = [];
const rc = new THREE.Raycaster(); rc.far = 3000;
const roots = []; G.scene.traverse((o) => { if (o.isMesh && o.visible) { let p = o, v = true; while (p) { if (!p.visible) v = false; p = p.parent; } if (v) roots.push(o); } });
for (const [x, y] of ARG.px) { rc.setFromCamera(new THREE.Vector2(x / ARG.w * 2 - 1, 1 - y / ARG.h * 2), cam); const L = []; for (const m of roots) { try { const h = []; m.raycast(rc, h); for (const q of h) L.push([q.distance, m, q]); } catch (e) {} } L.sort((a, b) => a[0] - b[0]); const f = L[0]; if (!f) { out.push('sky'); continue; }
  const m = f[1], q = f[2]; let nm = m.name || ''; let p = m.parent; while (p && !nm) { nm = p.name; p = p.parent; } let extra = '';
  for (const t of G.plateau._shown) { if (t.meshes && t.meshes.includes(m)) { const k = t.meshes.indexOf(m), b = t.bids && t.bids[k] ? t.bids[k][q.face.a] : -1, o = b * 12; extra = `plateau tile ${t.key || t.id || t.uri || ''} bld ${b} top ${t.bld[o + 4].toFixed(1)} area ${t.bld[o + 7].toFixed(0)} bbox ${[0, 1, 2, 3].map((i) => t.bld[o + i].toFixed(0))} seat ${t.seat[b].toFixed(2)} how ${t.how[b]} lod ${t.lod} tex ${!!t.tex}`; } }
  out.push({ d: +f[0].toFixed(1), at: [q.point.x, q.point.y, q.point.z].map((v) => +v.toFixed(2)), nm, mat: m.material && (m.material.name || m.material.type), ro: m.renderOrder, extra, ud: Object.keys(m.userData || {}).join(',') }); }
return out;
