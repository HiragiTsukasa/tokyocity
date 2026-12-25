// Paved areas laid over open water (area with .over: js/world.js, drawn at the height of the ground beside it): where do they sag below the bank / the water?
// usage: node hammock.mjs tx/ty ...
import { rig } from './nodeworld.mjs';
const R = await rig(), inRing = (r, x, z) => { let q = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) q = !q; return q; };
const L = []; let tiles = 0;
for (const a of process.argv.slice(2)) {
  const [tx, ty] = a.split('/').map(Number); let W; try { ({ W } = await R.build(tx, ty)); } catch (e) { console.log(a, 'EXC', e.message.slice(0, 80)); continue; } tiles++;
  for (const c of W.cells.values()) for (const ar of c.areas) { if (!ar.over || ar.skip || ar.y === ar.y) continue; const r = ar.ring; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    let n = 0, wet = 0, bare = 0, lo = Infinity, hi = -Infinity, under = 0, at = null, lat = ar.lat || c.lat; for (let z = z0 + 0.15; z < z1; z += 0.5) for (let x = x0 + 0.15; x < x1; x += 0.5) { if (!inRing(r, x, z) || W._cellAt(x, z) !== c) continue; n++; const y = lat.heightAt(x, z); if (y > hi) hi = y; if (!c.water.some((w) => inRing(w, x, z))) continue; wet++; if (W._decksAt(x, z, undefined, 0).top > -Infinity) continue; bare++; if (y < lo) { lo = y; at = [x, z]; } let w = NaN; for (let i = 0; i < c.water.length; i++) if (inRing(c.water[i], x, z)) { w = c.tw.level(c.waterBody[i], x, z); break; } if (y < w) under++; }
    if (!bare) continue; const ll = R.geo.worldToLonLat(at[0], at[1]); L.push({ tile: a, kind: ar.kind, at: ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), x: +at[0].toFixed(1), z: +at[1].toFixed(1), m2: +(n / 4).toFixed(0), overWater: +(wet / 4).toFixed(0), noDeck: +(bare / 4).toFixed(0), underWaterLevel: +(under / 4).toFixed(1), sag: +(hi - lo).toFixed(2), lo: +lo.toFixed(2), hi: +hi.toFixed(2) }); }
}
L.sort((a, b) => b.underWaterLevel - a.underWaterLevel || b.sag * b.noDeck - a.sag * a.noDeck); console.log('tiles', tiles, 'paved areas over water without a deck', L.length); for (const l of L.slice(0, 40)) console.log('  ', JSON.stringify(l));
