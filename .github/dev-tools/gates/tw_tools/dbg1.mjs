import { make, WT } from './hy.mjs';
import { surface } from './surf.mjs';
const [name, X, Z] = [process.argv[2], +process.argv[3], +process.argv[4]], K = 8, p = WT.list.find((q) => q.name === name);
const { t, H, at } = await make(), tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
const cx = d.xb.findIndex((v, i) => X >= v && X < d.xb[i + 1]), cy = d.zb.findIndex((v, i) => Z >= v && Z < d.zb[i + 1]);
const { lat } = surface(H, t, tile.tx * K + cx, tile.ty * K + cy);
const ch = tw.channels(d.xb[cx], d.zb[cy], d.xb[cx + 1], d.zb[cy + 1]);
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
console.log('raw / cooked / drawn (w = in a channel), 2 m grid, x across, z down');
for (let z = Z - 14; z <= Z + 14; z += 2) { let s = z.toFixed(0).padStart(6) + ' '; for (let x = X - 14; x <= X + 14; x += 2) { const r = t.heightAt(x, z), g = H.groundAt(x, z), l = lat.heightAt(x, z); s += (ch.some((c) => inR(c.ring, x, z)) ? 'w' : ' ') + r.toFixed(1) + '/' + g.toFixed(1) + '/' + l.toFixed(1) + ' '; } console.log(s); }
for (const c of ch) { const S = c.sides[0]; for (let k = 0; k < c.n; k++) if (Math.hypot(S.p[k*2] - X, S.p[k*2+1] - Z) < 40) console.log('line', c.b, k, 'left', S.p[k*2].toFixed(1), S.p[k*2+1].toFixed(1), 'T', S.T[k].toFixed(2), 'D', S.D[k].toFixed(2), 'W', S.W[k].toFixed(2), 'wall', S.wall[k], '| right', c.sides[1].p[(c.n-1-k)*2].toFixed(1), c.sides[1].p[(c.n-1-k)*2+1].toFixed(1), 'T', c.sides[1].T[c.n-1-k].toFixed(2), 'D', c.sides[1].D[c.n-1-k].toFixed(2), 'wall', c.sides[1].wall[c.n-1-k]); }
