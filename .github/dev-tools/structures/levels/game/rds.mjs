// all ways within R m of points: node rds.mjs x,z …
import { world } from './w.mjs';
for (const a of process.argv.slice(2)) { const [x,z]=a.split(',').map(Number); const {W,cells}=await world(a,150); console.log('==',a);
 for(const c of cells)for(const r of c.roads){ const p=r.pts; let m=1e9; for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],t=Math.max(0,Math.min(1,((x-p[i])*ex+(z-p[i+1])*ez)/(ex*ex+ez*ez||1)));m=Math.min(m,Math.hypot(p[i]+ex*t-x,p[i+1]+ez*t-z));} if(m<+(process.env.R||12))console.log(m.toFixed(1),r.cls,r.sub||'',r.name||'','w',r.width,'sw',r.sidewalk,'tun',r.tunnel,'kind',r.pr&&r.pr.kind,r.pr&&r.pr.rel,'low',!!r.low, p.length>>1); } }
process.exit(0)
