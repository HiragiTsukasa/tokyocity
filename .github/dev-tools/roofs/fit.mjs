// Do trains and walkers still fit?  ROOT=<checkout> node fit.mjs <places.json> <first> <count> <out.ndjson>
// Per place (260 m around it), with the game's own world and models, no browser:
//  ride   a train is driven along every open track of the map: its section (2.9 m wide, from 0.4 m to 4.0 m over the rail, the
//         height of the cars the game draws) is tested every metre against all triangles of the real models and of what the
//         game has built under them. touches = places where something is in it (by what it belongs to: cv of the model, L = liner).
//  posts  every post and column: its distance to the nearest track centre (must be ≥ half track width + 0.8) and to the nearest
//         carriageway centre (must be ≥ max(1.2, half width − 0.3)); whether a walker (radius 0.3 m, the game's isBlocked) is
//         stopped at it; whether he can stand 1.2 m beside it.
//  walk   the ground under every roof on posts on a 1.5 m grid, off the tracks: the share where a walker can stand.
import fs from 'fs';
import { bench, triIndex } from './rig.mjs';
const seg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0; return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
// the rails on a bridge or viaduct (as js/plateau.js railDeck)
const railDeck = (w, x, z) => { for (let n = 0, y; n < 4; n++) { const D = w._decksAt(x, z, y, 0, true); if (!D.deck) break; if (D.deck.rail) return D.top; y = D.top - 1; } return NaN; };
/** The checks at one place: B = what bench() gave, ix = triIndex over it. */
export function fitPlace(P, B, ix) {
  const { pl, W, X, Z } = B;
  const rails = [], roads = [], seen = new Set();
  for (const c of W.cells.values()) for (const rd of c.roads) {
    if (rd.tunnel || seen.has(rd.pts)) continue; seen.add(rd.pts);
    if (rd.cls === 'rail' || rd.cls === 'transit') { if (rd.sub !== 'subway' && rd.sub !== 'platform' && rd.sub !== 'funicular') rails.push(rd); }
    else if (rd.cls !== 'path' && rd.cls !== 'motorway' && !rd.elev) roads.push(rd);
  }
  // the ride
  let samples = 0, touches = 0; const by = {}, where = [];
  for (const rd of rails) { if (rd.elev) continue; const p = rd.pts, up = rd.di >= 0 || rd.bridge;
    for (let j = 0; j + 3 < p.length; j += 2) { const ax = p[j], az = p[j + 1], bx = p[j + 2], bz = p[j + 3], l = Math.hypot(bx - ax, bz - az); if (l < 0.01) continue; const ux = (bx - ax) / l, uz = (bz - az) / l;
      for (let s = 0.5; s < l; s += 1) { const x = ax + ux * s, z = az + uz * s; if (Math.hypot(x - X, z - Z) > 255) continue;
        let g = up ? railDeck(W, x, z) : NaN; if (!(g === g)) g = W.terrainY(x, z); if (!(g === g)) continue; samples++;   // (the deck of its bridge, or the ground: not the deck of something else that crosses above)
        let hit = null;
        for (const h of [0.4, 1.6, 2.8, 4.0]) { hit = ix.hits([x - uz * 1.45, g + h, z + ux * 1.45], [x + uz * 1.45, g + h, z - ux * 1.45]); if (hit) break; }
        if (!hit) hit = ix.hits([x, g + 0.4, z], [x, g + 4.0, z]);
        if (hit) { touches++; const k = hit.i < 0 ? 'L' : 'cv' + (hit.t.cv ? hit.t.cv[hit.i] : '?'); by[k] = (by[k] || 0) + 1; if (where.length < 6) where.push([+x.toFixed(0), +z.toFixed(0), k, hit.t.key + '#' + hit.i]); } } } }
  // the posts, and the ground under the roofs
  let n = 0, nearTrack = 0, nearRoad = 0, pass = 0, shut = 0, minT = 99, minR = 99, cells = 0, free = 0, roofs = 0, inGauge = 0, onWay = 0;
  for (const t of pl._shown) { if (!t.cut) continue; for (const [i, C] of t.cut) { const R = C.roof; if (!R) continue; roofs++;
    for (let k = 0; k < R.posts.length; k += 2) { const x = R.posts[k] + t.ox, z = R.posts[k + 1] + t.oz; n++;
      let dT = 99, dR = 99;
      for (const rd of rails) { const p = rd.pts; for (let j = 0; j + 3 < p.length; j += 2) { const d = seg(x, z, p[j], p[j + 1], p[j + 2], p[j + 3]) - (rd.width / 2 + 0.8); if (d < dT) dT = d; } }
      for (const rd of roads) { const p = rd.pts; for (let j = 0; j + 3 < p.length; j += 2) { const d = seg(x, z, p[j], p[j + 1], p[j + 2], p[j + 3]) - Math.max(1.2, rd.width / 2 - 0.3); if (d < dR) dR = d; } }
      if (dT < minT) minT = dT; if (dR < minR) minR = dR; if (dT < -0.3) nearTrack++; if (dR < -0.3) nearRoad++;
      if (dT + 0.8 < 0) inGauge++;   // (nearer to a track centre than half the width of the track's band: inside the structure gauge, 1.9 m on a 3.8 m band)
      let c = 99; for (const rd of roads) { const p = rd.pts; for (let j = 0; j + 3 < p.length; j += 2) { const d = seg(x, z, p[j], p[j + 1], p[j + 2], p[j + 3]) - rd.width / 2; if (d < c) c = d; } } if (c < -0.05) onWay++;   // (on a carriageway: rd.width is the carriageway without the pavements)
      if (!W.isBlocked(x, z, 0.3)) pass++;
      // (walled in: no place for a walker 1.2 m before or behind it along the row, nor 0.8 m to either side: the post stands inside something)
      if (W.isBlocked(x + R.ux * 1.2, z + R.uz * 1.2, 0.3) && W.isBlocked(x - R.ux * 1.2, z - R.uz * 1.2, 0.3) && W.isBlocked(x - R.uz * 0.8, z + R.ux * 0.8, 0.3) && W.isBlocked(x + R.uz * 0.8, z - R.ux * 0.8, 0.3)) shut++; }
    if (C.plan) continue;
    const o = i * 12, b = t.bld;
    for (let z = b[o + 1]; z < b[o + 3]; z += 1.5) for (let x = b[o]; x < b[o + 2]; x += 1.5) { const g = W.groundY(x, z); if (!(g === g)) continue; const up = ix.hits([x, g + 0.3, z], [x, g + 40, z]); if (!up || up.t !== t || up.i !== i) continue;
      let onT = false; for (const rd of rails) { const p = rd.pts; for (let j = 0; j + 3 < p.length && !onT; j += 2) if (seg(x, z, p[j], p[j + 1], p[j + 2], p[j + 3]) < rd.width / 2 + 0.3) onT = true; }
      if (onT) continue; cells++; if (!W.isBlocked(x, z, 0.3)) free++; } } }
  const r = { place: P.id, name: P.name, ride: { rails: rails.length, samples, touches, by, where }, posts: { roofs, n, inGauge, onWay, nearTrack, nearRoad, minTrack: +minT.toFixed(2), minRoad: +minR.toFixed(2), notStopped: pass, shutIn: shut }, walk: { cells, free } };
  return r;
}
if (process.argv[1].endsWith('fit.mjs')) {
  const [, , listFile, first = '0', count = '2', outFile] = process.argv;
  for (const P of JSON.parse(fs.readFileSync(listFile, 'utf8')).slice(+first, +first + +count)) {
    const B = await bench({ lat: P.lat, lon: P.lon, R: 300, pr: 260 }), r = fitPlace(P, B, triIndex(B.pl, B.X, B.Z, 300));
    fs.appendFileSync(outFile, JSON.stringify(r) + '\n'); console.log(JSON.stringify(r).slice(0, 600));
  }
  process.exit(0);
}
