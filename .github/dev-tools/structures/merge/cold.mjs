// cold cost of what the workers do at the start: node [--cpu-prof …] cold.mjs lat,lon   env ROOT. ms: tile worker, cells
import * as H from '/tmp/claude-0/s/543019230490/scratchpad/sh/tools/h.mjs';
const S = H.tw.store; let load = 0; if (S) { const f = S.load.bind(S); S.load = async (...a) => { const t = performance.now(), r = await f(...a); load += performance.now() - t; return r; }; }
const c0 = process.cpuUsage(), P = await H.place(process.argv[2], +(process.env.R || 250)), c = process.cpuUsage(c0);
console.log(process.env.ROOT.split('/').pop(), process.argv[2], 'tiles', H.cache.size, 'unpack', load.toFixed(0), 'tile worker', P.ms.toFixed(0), 'cells', P.cells.length, P.cells.reduce((a, b) => a + b.ms, 0).toFixed(0), 'slowest', Math.max(...P.cells.map((c) => c.ms)).toFixed(0), 'cpu', ((c.user + c.system) / 1000).toFixed(0));
