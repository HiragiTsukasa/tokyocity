// CPU time of the one thread that does the work (not of compiler and garbage collector threads, not of others on the machine): parts tile / cells
import fs from 'fs'; import * as H from '/tmp/claude-0/s/543019230490/scratchpad/sh/tools/h.mjs';
const T = () => { const f = fs.readFileSync(`/proc/self/task/${process.pid}/schedstat`, 'utf8').split(' '); return +f[0] / 1e6; };
let tile = 0; const f = H.tw.tile.bind(H.tw), t0 = T(); H.tw.tile = async (...a) => { const t = T(), d = await f(...a); tile += T() - t; return d; };
await H.place(process.argv[2], +(process.env.R || 250)); const all = T() - t0; console.log(process.env.ROOT.split('/').pop(), 'all', all.toFixed(0), 'tile', tile.toFixed(0), 'rest', (all - tile).toFixed(0));
