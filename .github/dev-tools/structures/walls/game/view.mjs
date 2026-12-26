// triangles of the walls that a camera can have in view: cells (248 m) that a 75° wide view from a point touches, up to the view distance R; and what the steps add to the ground
import { place } from './h.mjs'; import {P} from './places.mjs';
const R=+(process.argv[2]||360), A=75*Math.PI/360, only=process.argv[3];
for(const [n,p] of Object.entries(P)){ if(only&&!only.split(',').includes(n))continue;
 const r=await place(p,R+60);let worst=0,sumAll=0,by=null;
 const cells=r.cells.map(c=>{const g=c.meshes.find(m=>m.name==='ground');const M=c.meshes.find(m=>m.quads);return {c,Q:M?M.quads:null,w:c.wallTris||0,f:c.wallFine||0,g:g?g.a.index.length/3:0,all:c.meshes.reduce((s,m)=>s+m.a.index.length/3,0)};});
 for(let dx=-60;dx<=60;dx+=30)for(let dz=-60;dz<=60;dz+=30)for(let y=0;y<16;y++){const a=y/16*6.2832,X=r.w.x+dx,Z=r.w.z+dz;let s=0,g=0,all=0,near=0;
  for(const q of cells){const c=q.c;let hit=false;for(let i=0;i<=12&&!hit;i++)for(let j=0;j<=12&&!hit;j++){const x=c.x0+(c.x1-c.x0)*i/12-X,z=c.z0+(c.z1-c.z0)*j/12-Z,d=Math.hypot(x,z);if(d>R)continue;if(d<12){hit=true;break;}let e=Math.atan2(x,z)-a;e=Math.atan2(Math.sin(e),Math.cos(e));if(Math.abs(e)<A)hit=true;}if(hit){s+=q.w;if(X>c.x0-70&&X<c.x1+70&&Z>c.z0-70&&Z<c.z1+70)near+=q.f;if(q.Q)for(let k=0;k<16;k++){const sx=(c.x1-c.x0)/4,sz=(c.z1-c.z0)/4,x0=c.x0+k%4*sx,z0=c.z0+(k>>2)*sz;if(Math.hypot(Math.max(x0-X,0,X-x0-sx),Math.max(z0-Z,0,Z-z0-sz))<70)s+=q.Q[k]/3;}g+=q.g;all+=q.all;}}
  if(s>worst||!by){worst=s;by={g,all};}}
 console.log(n.padEnd(10),'walls in view, worst',String(worst).padStart(6),' ground there',by.g,' all there',by.all,' cells',cells.length);}
