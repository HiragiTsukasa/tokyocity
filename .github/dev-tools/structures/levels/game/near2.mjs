// every way near a point with its measured profile and the ground: node near2.mjs x,z [R=14]
import * as H from './h.mjs'; import { profileY } from '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-levels/js/levels.js?v=7';
const R=+(process.env.R||14);
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),P=await H.place(a,150),B=P.B;console.log('==',a);const seen=new Set();
 for(const c of P.cells){const rs=B._records(c.tileOf,c.gx,c.gy).roads;rs.forEach((r,ri)=>{const p=r.pts;let m=1e9;for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],t=Math.max(0,Math.min(1,((x-p[i])*ex+(z-p[i+1])*ez)/(ex*ex+ez*ez||1)));m=Math.min(m,Math.hypot(p[i]+ex*t-x,p[i+1]+ez*t-z));}
  if(m>R)return;let l=0,s=[];for(let i=0;i<p.length;i+=2){if(i)l+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]);if(p.length<=12||i===0||i===p.length-2||i%8===0)s.push(p[i].toFixed(0)+','+p[i+1].toFixed(0)+' g'+B.hydro.groundAt(p[i],p[i+1]).toFixed(1)+(r.pr?'/'+(r.pr.rel?'rel':'')+profileY(r.pr,r.s0+l).toFixed(1):''));}
  const rd=c.roads[ri];console.log(m.toFixed(1),r.cls,r.sub||'',r.name||'','w'+r.width,'tun',!!r.tunnel,'br',!!r.bridge,'di',r.di,'layer',r.layer,'kind',r.pr&&r.pr.kind,'shut',c.low.shut&&c.low.shut.has(r),'low',rd&&rd.low,'dark',rd&&rd.dark,'|',s.join(' ; '));});}}
process.exit(0)
