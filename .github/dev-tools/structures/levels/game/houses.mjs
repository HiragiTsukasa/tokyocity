// raised ways and stairs for people that run through a house of the map (no real model known in Node): node houses.mjs x,z|lat,lon …  | ALL
import fs from 'fs'; import * as H from './h.mjs';
let A=process.argv.slice(2); if(A[0]==='ALL'){let P=JSON.parse(fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/st/st-levels/places.json'));if(!Array.isArray(P))P=P.places;A=P.map(p=>p.lat+','+p.lon);}
const inR=(r,x,z)=>{let on=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)if((r[i+1]>z)!==(r[j+1]>z)&&x<(r[j]-r[i])*(z-r[i+1])/(r[j+1]-r[i+1])+r[i])on=!on;return on;};
const T={};const add=(k,n=1)=>T[k]=(T[k]||0)+n; const seen=new Set();
for(const nm of A){let P;try{P=await H.place(nm,120);}catch(e){console.log(nm,'ERR',e.message);continue;}
 const bs=P.cells.flatMap(c=>c.buildings.map(b=>{b.c0=c;return b;}));
 for(const c of P.cells)for(const d of c.decks){if(d.ring||d.rail||d.motor||d.low||d.lid||!(d.path||d.stair))continue;const p=d.pts,n=p.length>>1;
  const S=[];for(let i=0;i+1<n;i++){const l=Math.hypot(p[i*2+2]-p[i*2],p[i*2+3]-p[i*2+1]),m=Math.max(1,Math.ceil(l/0.5));for(let k=0;k<m;k++){const t=k/m;S.push([p[i*2]+(p[i*2+2]-p[i*2])*t,p[i*2+1]+(p[i*2+3]-p[i*2+1])*t,d.ey[i]+(d.ey[i+1]-d.ey[i])*t]);}}
  for(const b of bs){ if(b.minH>=2.4&&false)continue; const [bx0,bz0,bx1,bz1]=[b.cx-b.rad,b.cz-b.rad,b.cx+b.rad,b.cz+b.rad]; if(d.x1<bx0||d.x0>bx1||d.z1<bz0||d.z0>bz1)continue;
   let a=-1,e=-1,n0=0;S.forEach((s,i)=>{const top=b.baseY+b.h,bot=b.baseY+b.minH; if(top>s[2]-0.3&&bot<s[2]+2&&inR(b.ring,s[0],s[1])&&!(b.holes||[]).some(h=>inR(h,s[0],s[1]))){n0++;if(a<0)a=i;e=i;}});
   if(!n0||n0<2)continue; const key=[d.x0,d.z0,b.cx,b.cz].map(v=>v.toFixed(0)).join();if(seen.has(key))continue;seen.add(key);
   const thr=a>1&&e<S.length-2?'THROUGH':a>1||e<S.length-2?'into':'inside'; const k=(d.stair?'stair ':'deck ')+thr+(b.estimated?' est':' known');add(k);
   console.log(nm,k,S[a].map(v=>v.toFixed(1)).join(),'len',(n0/2).toFixed(0),'of',(S.length/2).toFixed(0),'house',b.cx.toFixed(0),b.cz.toFixed(0),'area',b.area.toFixed(0),'base',b.baseY.toFixed(1),'min',b.minH.toFixed(1),'h',b.h.toFixed(1),'over ground',(S[a][2]-b.baseY).toFixed(1)); }}}
console.log(T);process.exit(0);
