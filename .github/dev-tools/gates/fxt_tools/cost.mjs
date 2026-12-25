// cost.mjs <place> […]: time of the build steps of a tile (no meshes), and of the levels of the tracks in it
import { rig, tileOf, PLACES } from './rig.mjs';
const R = await rig();
for (const nm of process.argv.slice(2)) { const t = tileOf(...PLACES[nm]); const c0 = process.cpuUsage(), t0 = performance.now(); const { W } = await R.build(t.tx, t.ty); const c = process.cpuUsage(c0); const s = W.tracks.stats; console.log(nm.padEnd(6, '　'), 'wall', Math.round(performance.now() - t0), 'cpu', Math.round(c.user / 1000), '| levels', s.levels, 'levelMs', Math.round(s.levelMs), 'cells', s.cells, 'sampleMs', Math.round(s.sampleMs), 'warm', Math.round(s.warmMs || 0)); }
process.exit(0);
