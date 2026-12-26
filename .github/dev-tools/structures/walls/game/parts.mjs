import { place } from './h.mjs'; import {P} from './places.mjs';
for(const [n,p] of Object.entries(P)){globalThis.__pt={};const r=await place(p,420);const t=r.cells.reduce((s,c)=>s+(c.wallTris||0),0), fi=r.cells.reduce((s,c)=>s+(c.wallFine||0),0);const q=globalThis.__pt;q.faceOnly=q.face-(q.board||0)-(q.posts||0)-(q.plants||0);
 let kinds={},len=0;for(const c of r.cells)for(const b of c.barriers||[])if(b.top)for(let i=0;i+3<b.pts.length;i+=2)len+=Math.hypot(b.pts[i+2]-b.pts[i],b.pts[i+3]-b.pts[i+1]);
 console.log(n.padEnd(10),'main',t,'fine',fi,JSON.stringify(q),'barrier m',len.toFixed(0),'tris/m',(t/len).toFixed(1));}
