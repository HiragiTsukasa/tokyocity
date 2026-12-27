// node cols.mjs place… : columns that stand in the clear width of a walked deck, stair or passage at body height
import * as H from './h.mjs';const R=+(process.env.R||60);let N=0;
for(const nm of process.argv.slice(2)){let P;try{P=await H.place(nm,R);}catch(e){console.log(nm,'ERR',e.message);continue;}const hit=new Map();
for(const c of P.cells)for(const d of c.decks){if(!d.pts||d.ring||d.rail||d.motor||d.lid||!(d.path||d.stair||d.low))continue;const p=d.pts;
 for(const e of P.cells)for(const q of e.columns){if(q.x<d.x0-1||q.x>d.x1+1||q.z<d.z0-1||q.z>d.z1+1)continue;if(Math.hypot(q.x-P.w.x,q.z-P.w.z)>R)continue;
  let b=1e9,o=0,y=0;for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l2=ex*ex+ez*ez||1e-9,t=Math.max(0,Math.min(1,((q.x-p[i])*ex+(q.z-p[i+1])*ez)/l2)),D=Math.hypot(q.x-p[i]-ex*t,q.z-p[i+1]-ez*t);if(D<b){b=D;o=((q.x-p[i])*ez-(q.z-p[i+1])*ex)/Math.sqrt(l2);y=d.ey[i/2]+(d.ey[i/2+1]-d.ey[i/2])*t;}}
  const half=o>0?d.l:d.r,a=Math.max(q.a,q.w);if(b>half+a-.05||q.y1<y+.3)continue;const w=d.l+d.r;N++;const k=q.x.toFixed(1)+' '+q.z.toFixed(1);if(hit.has(k))continue;hit.set(k,1);
  const near=[];for(const f of P.cells)for(const g of f.decks)if(g.pts&&!g.low){for(let i=0;i+3<g.pts.length;i+=2)if(Math.hypot(g.pts[i]-q.x,g.pts[i+1]-q.z)<6){near.push((g.rail?'rail':g.motor?'motor':g.stair?'stair':g.path?'path':'road')+g.ey[i/2].toFixed(1));break;}}
  console.log(nm,k,'a',q.a.toFixed(2),'w',q.w.toFixed(2),'top',q.y1.toFixed(1),q.pier?'pier':'',Object.keys(q).join(),'| deck',d.stair?'stair':d.low?'low'+d.low:'path','y',y.toFixed(1),'w',w.toFixed(1),'off',b.toFixed(2),'near',[...new Set(near)].slice(0,6).join());}}}
console.log('TOTAL',N);process.exit(0)
