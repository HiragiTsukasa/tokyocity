// profile along, and sections across, the track nearest to a point: node section.mjs <lat,lon of the tile> <x> <z> [half length]
import { makeWorld, K } from './wn.mjs';
const [ll, X, Z, HL] = process.argv.slice(2), { W, t, at, cell } = await makeWorld(), tile = await at(+ll.split(',')[0], +ll.split(',')[1], 1);
const x0 = +X, z0 = +Z, hl = +(HL || 40), cells = new Map();
const cellAt = (x, z) => { for (let gy = tile.ty * K - 2; gy < tile.ty * K + K + 2; gy++) for (let gx = tile.tx * K - 2; gx < tile.tx * K + K + 2; gx++) { const r = W._cellRect(gx, gy); if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) { const k = gx + ',' + gy; if (!cells.has(k)) cells.set(k, cell(gx, gy)); return cells.get(k); } } return null; };
const c = cellAt(x0, z0); let best = null;
for (const rd of c.roads) { if (rd.cls !== 'rail' && rd.cls !== 'transit') continue; const p = rd.pts; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue; const f = Math.max(0, Math.min(1, ((x0 - p[i]) * dx + (z0 - p[i + 1]) * dz) / L2)), x = p[i] + dx * f, z = p[i + 1] + dz * f, d = Math.hypot(x - x0, z - z0); if (!best || d < best.d) best = { d, x, z, tx: dx / Math.sqrt(L2), tz: dz / Math.sqrt(L2), rd }; } }
console.log('cell', c.cx, c.cy, 'track at', best.x.toFixed(1), best.z.toFixed(1), 'dir', best.tx.toFixed(2), best.tz.toFixed(2), 'width', best.rd.width, 'di', best.rd.di, 'elev', !!best.rd.elev, 'cap', best.rd.cap);
const raw = (x, z) => t.heightAt(x, z), H = (x, z) => { const q = cellAt(x, z); return q ? q.lat.heightAt(x, z) : NaN; };
const row = (n, f) => console.log(n.padEnd(9), f.map((v) => (v === v ? v.toFixed(1) : '-').padStart(6)).join(''));
for (const off of [-8, 0, 8]) { const bx = best.x + best.tx * off, bz = best.z + best.tz * off, nx = -best.tz, nz = best.tx, o = []; for (let u = -28; u <= 28; u += 4) o.push(u); console.log('section', off); row(' across', o); row(' raw', o.map((u) => raw(bx + nx * u, bz + nz * u))); row(' drawn', o.map((u) => H(bx + nx * u, bz + nz * u))); }
const s = []; for (let u = -hl; u <= hl; u += hl / 10) s.push(u); console.log('along'); row(' s', s); row(' raw', s.map((u) => raw(best.x + best.tx * u, best.z + best.tz * u))); row(' drawn', s.map((u) => H(best.x + best.tx * u, best.z + best.tz * u)));
// the ways around
const near = []; for (const rd of c.roads) { const p = rd.pts; let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L2 = dx * dx + dz * dz || 1; const f = Math.max(0, Math.min(1, ((best.x - p[i]) * dx + (best.z - p[i + 1]) * dz) / L2)); d = Math.min(d, Math.hypot(p[i] + dx * f - best.x, p[i + 1] + dz * f - best.z)); } if (d < 25) near.push([d.toFixed(1), rd.cls, rd.sub, 'w' + rd.width.toFixed(1), rd.bridge ? 'bridge' : '', rd.tunnel ? 'tunnel' : '', rd.elev ? 'elev' : '', 'di' + rd.di].join(' ')); }
near.sort((a, b) => parseFloat(a) - parseFloat(b)); console.log(near.join(' | '));
process.exit(0);
