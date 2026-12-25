// what.mjs x,z …: lattice, bed and street level at places
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), c = W._cellAt(x, z), B = c && c.beds, S = W.tracks._streets(c.gx, c.gy);
  const b = B && B.bedAt ? B.bedAt(x, z) : NaN;
  console.log(x, z, 'drawn', W.terrainY(x, z).toFixed(2), 'lattice', c.lat ? c.lat.heightAt(x, z).toFixed(2) : '?', 'bed', typeof b === 'number' ? b.toFixed(2) : JSON.stringify(b), 'street', S.levelAt(x, z).toFixed(2), 'raw', W.hydro.groundAt(x, z).toFixed(2), 'keys', done.get(key).once ? '' : Object.keys(B || {}).join(','));
}
process.exit(0);
