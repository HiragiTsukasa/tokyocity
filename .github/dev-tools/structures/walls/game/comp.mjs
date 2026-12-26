// what the triangles of the walls are: segments, height classes, boards, copings (cells around a place)
import { place } from './h.mjs'; import {P} from './places.mjs';
const { buildWalls } = await import(process.env.ROOT+'/js/wallfaces.js?v=7');
for(const n of process.argv.slice(2)){const r=await place(P[n],420);let t=0,f=0,parts=0,seg=0,len=0;for(const c of r.cells){t+=c.wallTris||0;f+=c.wallFine||0;}
 const S={seg:0,h2:0,h3:0,len:0,short:0};const T=[...new Set(r.cells.map(c=>c.tileOf.walls).filter(Boolean))];const top={};
 for(const c of r.cells){const W=c.tileOf.walls;if(!W)continue;W.each(c.x0,c.z0,c.x1,c.z1,p=>{if(W.mark[p]===1||W.mark[p]===2||W.bank(p))return;const L=W.look(p);W.strip(p,c.x0,c.z0,c.x1,c.z1,s=>{const q=s.length/9;for(let i=0;i+1<q;i++){const h=s[i*9+4]-s[i*9+1];S.seg++;S.len+=s[i*9+17]-s[i*9+8];if(h>2.7)S.h2++;if(L.height>3)S.h3++;if(s[i*9+17]-s[i*9+8]<2)S.short++;top[L.onTop]=(top[L.onTop]||0)+1;}});});}
 console.log(n,'cells',r.cells.length,'wall tris',t,'fine',f,JSON.stringify(S),'onTop',JSON.stringify(top));}
