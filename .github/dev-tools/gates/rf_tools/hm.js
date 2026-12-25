// heights of the drawn ground, the data, and kinds on a grid: ARG { c:[lat,lon]|[x,z], r, st }
const G = window.__tw, W = G.world, R = window.__R, c = R.P(ARG.c), r = ARG.r || 20, st = ARG.st || 4, T = G.terrain, out = [];
for (let z = c.z - r; z <= c.z + r; z += st) { const row = []; for (let x = c.x - r; x <= c.x + r; x += st) { const y = W.terrainY(x, z), d = T.heightAt(x, z); row.push([+y.toFixed(1), +d.toFixed(1)]); } out.push(row); }
return { x0: c.x - r, z0: c.z - r, st, game: out.map((q) => q.map((v) => String(v[0]).padStart(6)).join('')).join('\n'), data: out.map((q) => q.map((v) => String(v[1]).padStart(6)).join('')).join('\n') };
