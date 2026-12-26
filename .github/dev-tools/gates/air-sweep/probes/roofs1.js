async (G, w) => { const S = G.structures, P = G.plateau; let n = 0, held = 0; const L = [];
 for (const c of G.world.cells.values()) { const m = (c.meshes || []).find && c.meshes.find((o) => o.isMesh && o.name === 'elevated' && o.userData.roofEnd); if (!m) continue; const R = m.userData.roofs;
  for (let i = 0; i < R.length; i += 6) { if (Math.hypot(R[i] - w.x, R[i + 1] - w.z) > 160) continue; n++; const h = S.modelRoof(R[i], R[i + 1], R[i + 4]); if (h) held++; const f = P.heightAt(R[i], R[i + 1]), b = P.baseAt(R[i], R[i + 1]); L.push([Math.round(R[i]), Math.round(R[i + 1]), +R[i + 4].toFixed(1), h ? 1 : 0, R[i + 5], +(b + f).toFixed(1)]); } }
 let halls = 0; for (const c of G.world.cells.values()) halls += (c.halls || []).length;
 const cuts = []; for (const t of P._shown) if (t.cut) for (const [i, C] of t.cut) if (C.roof && C.roof.posts.length) { const x = C.roof.posts[0] + t.ox, z = C.roof.posts[1] + t.oz; if (Math.hypot(x - w.x, z - w.z) < 120) cuts.push([t.key + '#' + i, C.kind, C.up ? 1 : 0, C.roof.mode, C.roof.posts.length / 2, C.bands ? C.bands.filter((b) => b.hall).length : 0]); }
 return JSON.stringify({ n, held, halls, L: L.slice(0, 14), cuts }); }
