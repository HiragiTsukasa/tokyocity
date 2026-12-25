// How steep are the parts of the dams in the cells? node damslope.mjs lat,lon …   (prints the 70 % value of the gradient of every part, and what the game makes of it)
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig(), { K } = R;
const inR = (r, x, z) => { let q = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) q = !q; return q; };
const seen = new Set();
for (const p of process.argv.slice(2)) {
  const { tx, ty } = tileOf(...p.split(',').map(Number)); if (seen.has(tx + '/' + ty)) continue; seen.add(tx + '/' + ty);
  const { W } = await R.build(tx, ty, { cells: () => false }), t = W._tiles.get(tx * R.KEYM + ty);
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const c = W._makeCell(t, tx * K + cx, ty * K + cy);
    for (const lu of c.landuse) { if (lu.kind !== 10) continue; const r = lu.ring, T = W.G.terrain, S = 6, G = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
      for (let z = z0 + 3; z < z1; z += S) for (let x = x0 + 3; x < x1; x += S) { if (!inR(r, x, z)) continue; G.push(Math.hypot(T.heightAt(x + S, z) - T.heightAt(x - S, z), T.heightAt(x, z + S) - T.heightAt(x, z - S)) / 2 / S); }
      G.sort((a, b) => a - b); const q = (f) => G.length ? G[Math.floor(G.length * f)].toFixed(2) : '-', l = R.geo.worldToLonLat((x0 + x1) / 2, (z0 + z1) / 2);
      console.log(`${tx}/${ty} cell ${cx},${cy} dam ${Math.round(x1 - x0)} x ${Math.round(z1 - z0)} m at ${l.lat.toFixed(5)},${l.lon.toFixed(5)} samples ${G.length} gradient 30 % ${q(0.3)} 50 % ${q(0.5)} 70 % ${q(0.7)} 90 % ${q(0.9)} -> ${+q(0.7) > 0.65 ? 'concrete' : 'grown over'}`); }
  }
}
process.exit(0);
