// dbg.mjs lat,lon|x,z [reach]: the ways near a place with the heights kept along them, and how far it is to a tunnel
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), R = +(process.argv[3] || 25), M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z); await M.at(ll.lat, ll.lon, 1); const W = M.W;
let S = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { S = this; return d0.call(this, m); };
const c0 = { ...W._cellCoord(p.x, p.z) }, c = M.cell(c0.gx, c0.gy); W.cells.set(c0.gx * 1048576 + c0.gy, c);
console.log('ground', W.terrainY(p.x, p.z).toFixed(2), 'data', M.t.heightAt(p.x, p.z).toFixed(2), 'n', c.lat.n, 'blocks', c.lat.blocks, 'ways', S.list.length, 'mouths', S.mouths.length);
const L = []; for (const w of S.list) { let b = 1e9, bs = 0; for (let i = 0; i + 1 < w.n; i++) { const ax = w.p[i * 2], az = w.p[i * 2 + 1], ex = w.p[i * 2 + 2] - ax, ez = w.p[i * 2 + 3] - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / l2)), d = Math.hypot(ax + ex * t - p.x, az + ez * t - p.z); if (d < b) { b = d; bs = w.cum[i] + Math.sqrt(l2) * t; } } if (b < R) L.push([b, bs, w]); }
L.sort((a, b) => a[0] - b[0]);
for (const [d, s, w] of L.slice(0, 12)) { const Y = [], F = [], C = []; for (let q = -4; q <= 4; q++) { const u = s + q * 6; if (u < 0 || u > w.len) continue; Y.push(S.level(w, u).toFixed(1)); F.push(w.f[Math.min(w.f.length - 1, Math.round(u / 2))].toFixed(1)); C.push(S._centre(w, u).toFixed(1)); } console.log(d.toFixed(1), w.rd.cls, 'layer', w.rd.layer, 'w', w.rd.width.toFixed(1), 'sw', w.l - w.hw, w.r - w.hw, 'len', w.len.toFixed(0), 'cap', w.cap, 'd0', w.d0.toFixed(0), 'd1', w.d1.toFixed(0), 'level', Y.join(' '), '| f', F.join(' '), '| data', C.join(' ')); }
process.exit(0);
