import { rig, tileOf } from './rig.mjs';
const R = await rig(), t = tileOf(35.6938, 139.7000); console.log(t);
let t0 = Date.now(); const { W } = await R.build(t.tx, t.ty, { mesh: process.argv[2] === 'mesh' });
console.log('cells', W.cells.size, 'decks', W._nDecks, Date.now() - t0, 'ms'); let f = 0, b = 0; for (const c of W.cells.values()) { f += c.fences.length; b += c.barriers.length; } console.log('fences', f, 'barriers', b);
process.exit(0);
