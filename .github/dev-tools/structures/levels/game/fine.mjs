// the floor every 0.5 m along the street nearest to a point, 16 m either way: node fine.mjs x,z …
import { world } from './w.mjs';
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),{W,cells,P}=await world(a,70);let b=null,bd=1e9;
 const rs=[];for(const c of cells)for(const r of c.roads){if(r.tunnel||['rail','transit','path','motorway'].includes(r.cls))continue;rs.push(r);const p=r.pts;for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l=Math.hypot(ex,ez)||1,t=Math.max(0,Math.min(1,((x-p[i])*ex+(z-p[i+1])*ez)/l/l)),d=Math.hypot(p[i]+ex*t-x,p[i+1]+ez*t-z);if(d<bd){bd=d;b=[p[i]+ex*t,p[i+1]+ez*t,ex/l,ez/l,r];}}}
 const [X,Z,ux,uz,r]=b,A=[],B=[],C=[];for(let s=-16;s<=16;s+=1){const px=X+ux*s,pz=Z+uz*s,D=W._decksAt(px,pz,undefined,0);A.push(W.terrainY(px,pz).toFixed(1));B.push(D.top>-1e9?D.top.toFixed(1):'-');C.push(P.B.hydro.groundAt(px,pz).toFixed(1));}
 console.log('==',a,r.cls,r.name,'w',(+r.width).toFixed(1),'br',r.bridge,'di',r.di,'\n ground',A.join(' '),'\n deck  ',B.join(' '),'\n data  ',C.join(' '));}
process.exit(0)
