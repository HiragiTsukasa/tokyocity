// ground across the street nearest a point, every 1 m from -12 to 12, for places along it every 2 m: node cross.mjs x,z
import { world } from './w.mjs';
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),{W,cells,P}=await world(a,70);let b=null,bd=1e9;
 for(const c of cells)for(const r of c.roads){if(r.tunnel||['rail','transit','path','motorway'].includes(r.cls))continue;const p=r.pts;for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l=Math.hypot(ex,ez)||1,t=Math.max(0,Math.min(1,((x-p[i])*ex+(z-p[i+1])*ez)/l/l)),d=Math.hypot(p[i]+ex*t-x,p[i+1]+ez*t-z);if(d<bd){bd=d;b=[p[i]+ex*t,p[i+1]+ez*t,ex/l,ez/l,r];}}}
 const [X,Z,ux,uz]=b;console.log('==',a,b[4].name);
 for(let s=-10;s<=10;s+=2){const L=[];for(let o=-12;o<=12;o+=1)L.push(W.terrainY(X+ux*s+uz*o,Z+uz*s-ux*o).toFixed(1).padStart(5));const c=cells.find(c=>X+ux*s>=c.x0&&X+ux*s<c.x1&&Z+uz*s>=c.z0&&Z+uz*s<c.z1),la=c&&c.lat;let lv='';if(la&&la.lv){const i=Math.floor((X+ux*s-la.x0)/(la.x1-la.x0)*la.n),j=Math.floor((Z+uz*s-la.z0)/(la.z1-la.z0)*la.n);lv=la.lv[j*la.n+i]+'/'+la.n;}console.log(String(s).padStart(4),L.join(''),' lv',lv);}
}
process.exit(0)
