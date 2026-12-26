// do the lanes the cars drive (js/traffic.js _carLane) go through a wall that is taller than a kerb? carwall.mjs [name:lat,lon …]
import { place } from './h.mjs';import {P} from './places.mjs';
const A=process.argv.slice(2).length?process.argv.slice(2).map(a=>a.split(':')):Object.entries(P);let KM=0,N=0;
for(const [nm,p] of A){const r=await place(p,300),G=new Map(),key=(i,j)=>i*65536+j;
 for(const W of new Set(r.cells.map(c=>c.tileOf.walls).filter(Boolean)))for(let q=0;q<W.parts;q++)for(let k=W.first[q];k<W.first[q]+W.count[q]-1;k++){const s=[W.P[k*2],W.P[k*2+1],W.P[k*2+2],W.P[k*2+3],W.F[k],W.F[k+1],W.H[k],W.H[k+1],W.mark[q]];
  for(let i=Math.floor(Math.min(s[0],s[2])/8);i<=Math.floor(Math.max(s[0],s[2])/8);i++)for(let j=Math.floor(Math.min(s[1],s[3])/8);j<=Math.floor(Math.max(s[1],s[3])/8);j++){const g=key(i,j);G.has(g)?G.get(g).push(s):G.set(g,[s]);}}
 const seen=new Set(),hit=new Map();let km=0;
 for(const c of r.cells)for(const R of c.roads){if(seen.has(R)||R.tunnel||R.bridge||R.elev||R.deck||!R.pts||['rail','transit','path','motorway','pedestrian'].includes(R.cls))continue;seen.add(R);const w=R.width||R.w,hw=w/2;if(!(w>2.5))continue;
  const n=Math.min(6,Math.max(1,Math.floor((w-.45)/3))),off=n===1||w<5?[0]:Array.from({length:n},(_,k)=>hw-.35-(w-.7)/n*(k+.5));
  for(const o of off)for(let i=0;i+3<R.pts.length;i+=2){let [a,b,e,f]=[R.pts[i],R.pts[i+1],R.pts[i+2],R.pts[i+3]];const l=Math.hypot(e-a,f-b);if(l<.1)continue;const nx=(f-b)/l*o,nz=-(e-a)/l*o;a+=nx;e+=nx;b+=nz;f+=nz;km+=l/1000;
   const T=new Set();for(let t=0;t<=l+4;t+=4){const u=Math.min(1,t/l),I=Math.floor((a+(e-a)*u)/8),J=Math.floor((b+(f-b)*u)/8);for(const s of G.get(key(I,J))||[])T.add(s);}
   for(const s of T){const D=(e-a)*(s[3]-s[1])-(f-b)*(s[2]-s[0]);if(Math.abs(D)<1e-6)continue;const u=((s[0]-a)*(s[3]-s[1])-(s[1]-b)*(s[2]-s[0]))/D,v=((s[0]-a)*(f-b)-(s[1]-b)*(e-a))/D;if(u<0||u>1||v<0||v>1)continue;const h=(s[6]-s[4])*(1-v)+(s[7]-s[5])*v;if(h<.5)continue;if(s[8]===4&&(i===0&&u*l<3||i+5>R.pts.length&&(1-u)*l<3))continue;/* the street goes on over the bridge */
    const X=a+(e-a)*u,Z=b+(f-b)*u,k=Math.round(X/6)+','+Math.round(Z/6);if(!hit.has(k))hit.set(k,`${X.toFixed(0)},${Z.toFixed(0)} h${h.toFixed(1)} m${s[8]} ${R.low?'low'+R.low+' ':''}${R.covered?'cov ':''}len${(R.len||0).toFixed(0)} ${R.cls} w${w.toFixed(1)} ${R.name||''}`);}}}
 KM+=km;N+=hit.size;console.log(nm,'lane km',km.toFixed(1),'places',hit.size,[...hit.values()].join(' | '));}
console.log('ALL lane km',KM.toFixed(1),'places',N);
