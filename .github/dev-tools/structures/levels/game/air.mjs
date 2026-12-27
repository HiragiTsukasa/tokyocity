// walkable floors without anything drawn at their height: node air.mjs place… ; V=1 lists
import * as H from './h.mjs'; import { surf } from './surf.mjs';
let N=0,B=0,HO=0,HN=0; const R=+(process.env.R||90);
for(const nm of process.argv.slice(2)){ let P; try{P=await H.place(nm,R);}catch(e){console.log(nm,'ERR',e.message);continue;} const S=surf(P),hit=new Map(); let n=0,b=0;
 for(const c of P.cells)for(const d of c.decks){ if(d.rail||d.motor||d.ring||d.lid)continue; const p=d.pts;
  for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l=Math.hypot(ex,ez)||1e-6; for(let s=.25;s<l;s+=.5)for(const o of [0,.6*d.l,-.6*d.r]){const x=p[i]+ex*s/l+ez/l*o,z=p[i+1]+ez*s/l-ex/l*o,y=d.ey[i/2]+(d.ey[i/2+1]-d.ey[i/2])*s/l; if(!S.cell(x,z)||Math.hypot(x-P.w.x,z-P.w.z)>R)continue; n++;
   const a=S.at(x,z); if(a.some(q=>Math.abs(q[0]-y)<.35))continue; b++; const near=a.map(q=>q[0]-y).filter(v=>v<0.4)[0]; const k=[d.stair?(d.under?'stair-under':'stair'):d.low?'low'+d.low:d.path?'path':'road',Math.round(x/5)*5,Math.round(z/5)*5].join(' '); const h=hit.get(k)||[0,0,y]; h[0]++; h[1]=Math.max(h[1],near===undefined?99:-near); hit.set(k,h);} } }
 let ho=0,hn=0;const hm=new Map(); for(const c of P.cells){ if(!c.mask)continue; const hx=(c.x1-c.x0)/512,hz=(c.z1-c.z0)/512; for(let j=1;j<512;j++)for(let i=1;i<512;i++){ if(c.mask.data[j*513+i]>=100)continue; const x=c.x0+i*hx,z=c.z0+j*hz; if(Math.hypot(x-P.w.x,z-P.w.z)>R)continue; ho++; const a=S.at(x,z); if(a.some(q=>q[2]>0&&q[1]!=='buildings'))continue; hn++; const k=Math.round(x/4)*4+' '+Math.round(z/4)*4; hm.set(k,(hm.get(k)||0)+1);} }
 N+=n;B+=b;HO+=ho;HN+=hn; console.log(nm,'floor',n,'air',b,'| open',ho,'hole',hn); if(process.env.V){for(const [k,h] of [...hit].sort((a,b)=>b[1][0]-a[1][0]).slice(0,14))console.log('   air',k,'n',h[0],'drop',h[1].toFixed(1),'y',h[2].toFixed(1)); for(const [k,h] of [...hm].sort((a,b)=>b[1]-a[1]).slice(0,10))console.log('   hole',k,(h*.235).toFixed(1),'m2');}
}
console.log('TOTAL floor',N,'air',B,'open',HO,'hole',HN);process.exit(0)
