// Does a house made from the map stand in the way of an expressway, a railway or a street on a structure?
//   node overlap.mjs [x,z[,radius] …]      (without places: the big junctions and viaduct stations; TREE=<checkout> looks at another one)
// Builds the cells in Node (../levels/game/h.mjs) and walks along every deck: a sample counts when a house reaches into the room of the deck
// (1 m below the road to 4 m above it). "lifted": storeys on posts over a deck whose height is only a guess. A house that a real model
// replaces in the game is counted all the same, so the numbers are an upper limit. Exit code 1 when an expressway runs through a house.
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
const root = process.env.TREE || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
process.env.ROOT = root;
const { place } = await import(pathToFileURL(path.join(root, '.github/dev-tools/structures/levels/game/h.mjs')));
const PLACES = { hakozaki: '1852,-92,150', ohashi: '-7197,3351,150', manseibashi: '245,-1810,150', kinshicho: '4282,-1763,150', shimbashi: '-755,1369,150', edobashi: '960,-300,200', takebashi: '-850,-1150,200', tanimachi: '-2560,1700,200',
  hamazakibashi: '-880,3080,200', ichinohashi: '-2700,2900,200', horikiri: '5500,-7000,250', kosuge: '4700,-7600,250', tatsumi: '4700,3900,250', ariake: '2100,4900,250', nishishinjuku: '-7050,-900,200', akihabara: '640,-1900,150', akabane: '-4182,-10729,150', kanda: '335,-1120,150', yurakucho: '-330,690,150', gotanda: '-3980,6150,150' };
const list = process.argv.length > 2 ? process.argv.slice(2).map((a) => [a, a]) : Object.entries(PLACES);
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
let bad = 0;
for (const [name, at] of list) {
  const [x, z, R] = at.split(',').map(Number), P = await place(x + ',' + z, R || 150), n = { motor: 0, rail: 0, road: 0 }, hits = new Map(), houses = P.cells.flatMap((c) => c.buildings.filter((b) => !b.rise).map((b) => [c, b])), hit = { motor: 0, rail: 0, road: 0 };
  let lifted = 0;
  for (const [, b] of houses) if (b.estimated && b.minH > 3.5 && b.h - b.minH > 2.5 && b.top === undefined) lifted++;
  for (const c of P.cells) for (const d of c.decks) {
    if (!d.ey || d.path || d.stair) continue;
    const kind = d.motor ? 'motor' : d.rail ? 'rail' : 'road', hw = d.width / 2 - 1.2;
    for (let i = 0; i + 1 < d.ey.length; i++) {
      const ax = d.pts[i * 2], az = d.pts[i * 2 + 1], ex = d.pts[i * 2 + 2] - ax, ez = d.pts[i * 2 + 3] - az, l = Math.hypot(ex, ez);
      if (l < 0.1) continue;
      for (let s = 0; s < l; s += 3) for (const o of [-hw, 0, hw]) {
        const px = ax + ex * s / l - ez / l * o, pz = az + ez * s / l + ex / l * o, y = d.ey[i] + (d.ey[i + 1] - d.ey[i]) * s / l;
        n[kind]++;
        for (const [cc, b] of houses) {
          if (Math.abs(b.cx - px) > b.rad || Math.abs(b.cz - pz) > b.rad) continue;
          const base = b.at && b.at[1] === b.at[1] ? b.at[1] - b.h : cc.lat.heightAt(Math.min(cc.lat.x1 - 0.01, Math.max(cc.lat.x0 + 0.01, b.cx)), Math.min(cc.lat.z1 - 0.01, Math.max(cc.lat.z0 + 0.01, b.cz)));
          if (base + b.minH < y + 4 && base + b.h > y - 1 && inside(b.ring, px, pz) && !b.holes.some((h) => inside(h, px, pz))) { hit[kind]++; const q = Math.round(b.cx) + ',' + Math.round(b.cz) + ' ' + Math.round(b.area) + ' m² ' + b.minH.toFixed(1) + '–' + b.h.toFixed(1) + (b.estimated ? '' : ' (height from the map)'); hits.set(q, (hits.get(q) || 0) + 1); break; }
        }
      }
    }
  }
  bad += hit.motor;
  console.log(name.padEnd(14), 'samples in a house: expressway', hit.motor + '/' + n.motor, ' rail', hit.rail + '/' + n.rail, ' street', hit.road + '/' + n.road, ' lifted guesses', lifted);
  if (process.env.V) for (const [k, v] of [...hits].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log('     ', v, k);
}
process.exit(bad ? 1 : 0);
