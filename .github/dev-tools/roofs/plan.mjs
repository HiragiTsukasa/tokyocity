// a roof from above with its posts (P) and the ways of the map (= - track, s : street): ROOT=<checkout> node plan.mjs lat,lon <tile>#<model>
import { bench } from './rig.mjs';
const [lat,lon]=process.argv[2].split(',').map(Number),id=process.argv[3],B=await bench({lat,lon,R:300,pr:260}),{pl,W}=B;
for(const t of pl._shown)if(t.cut)for(const[i,C]of t.cut){if(t.key+'#'+i!==id)continue;const o=i*12,b=t.bld,R=C.roof;console.log('cv',t.cv[i],'mode',R&&R.mode,'posts',R&&R.posts.length/2,'rails',C.rails,'above',(t.seat[i]+b[o+4]-C.rails).toFixed(1),'top',b[o+4].toFixed(1));
 // map 4 m: own roof with distance to nearest post, tracks/streets
 const w=pl._ways(t),d=t.hm;const S=Math.max(3,(b[o+2]-b[o])/110);
 for(let z=b[o+1]-9;z<b[o+3]+9;z+=S){let s='';for(let x=b[o]-9;x<b[o+2]+9;x+=S){const c=Math.floor((x-d.x0)/d.res),r=Math.floor((z-d.z0)/d.res),p=r*d.nx+c,own=C.cells&&C._s?C._s.has(p):(C._s=new Set(C.cells)).has(p);
  let P=false;if(R)for(let k=0;k<R.posts.length;k+=2)if(Math.abs(R.posts[k]+t.ox-x)<S/2&&Math.abs(R.posts[k+1]+t.oz-z)<S/2)P=true;let T=0;for(let q=0;q<w.length;q+=7){const ex=w[q+2]-w[q],ez=w[q+3]-w[q+1],f=Math.max(0,Math.min(1,((x-w[q])*ex+(z-w[q+1])*ez)/(ex*ex+ez*ez||1))),D=Math.hypot(x-w[q]-ex*f,z-w[q+1]-ez*f);if(D<w[q+6]&&w[q+5]===0)T|=1;if(D<1.9&&w[q+5]===1)T|=2;}
  s+=P?'P':own?(T&2?'=':T&1?'s':'o'):(T&2?'-':T&1?':':' ');}console.log(s);}}
process.exit(0);
