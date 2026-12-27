// own CPU time (ms) of building the cells of a place, tiles ready: best of N. node cpu.mjs place [N]
import fs from 'fs';const H=await import(process.env.ROOT+'/.github/dev-tools/structures/levels/game/h.mjs');const T=()=>+fs.readFileSync(`/proc/self/task/${process.pid}/schedstat`,'utf8').split(' ')[0]/1e6;
const nm=process.argv[2];await H.place(nm,250);let b=1e9;for(let i=0;i<+(process.argv[3]||3);i++){const t=T();await H.place(nm,250);b=Math.min(b,T()-t);}console.log(process.env.ROOT.split('/').pop(),nm,b.toFixed(0));process.exit(0)
