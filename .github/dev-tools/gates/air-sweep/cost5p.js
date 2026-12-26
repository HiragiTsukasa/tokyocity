async (G, w) => { const W = G.world, P = G.plateau, T = window.__T, o = {}; let m = 0, tr = 0, cm = 0, ct = 0; const n = (g) => Math.min(g.index ? g.index.count : g.attributes.position.count, g.drawRange.count === Infinity ? 1e9 : g.drawRange.count) / 3;
 for (const t of P._shown) { for (const q of t.meshes) { m++; tr += n(q.geometry); } if (t.liner) { m++; tr += n(t.liner.geometry); } }
 for (const c of W.cells.values()) { const g = c.group || c.root || c.obj; if (g && g.traverse) g.traverse((q) => { if (q.isMesh && q.visible) { cm++; ct += n(q.geometry) * (q.isInstancedMesh ? q.count : 1); } }); }
 for (const k in T) o[k] = [T[k][0], +T[k][1].toFixed(0), +T[k][2].toFixed(1)];
 return JSON.stringify({ meshes: m, tris: Math.round(tr), cellMeshes: cm, cellTris: Math.round(ct), T: o }); }