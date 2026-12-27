// stair heads that hang: ends of stairs >1 m over the ground with no other walkable deck within 0.6 m
import * as H from './h.mjs';let n=0,bad=[];const seen=new Set();
for(const nm of process.argv.slice(2)){let P;try{P=await H.place(nm,140);}catch(e){continue;}const D=[];for(const c of P.cells)for(const d of c.decks)if(d.pts&&!d.rail&&!d.motor)D.push(d);
for(const d of D){if(!d.stair||d.under)continue;const p=d.pts,k=p.length;for(const e of[0,k-2]){const x=p[e],z=p[e+1],y=d.ey[e/2],key=x.toFixed(1)+z.toFixed(1);if(seen.has(key))continue;seen.add(key);const c=P.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1);if(!c||y-c.lat.heightAt(x,z)<1)continue;n++;
let ok=false;for(const o of D){if(o===d)continue;const q=o.pts;for(let i=0;i+3<q.length&&!ok;i+=2){const ex=q[i+2]-q[i],ez=q[i+3]-q[i+1],l2=ex*ex+ez*ez||1,t=Math.max(0,Math.min(1,((x-q[i])*ex+(z-q[i+1])*ez)/l2)),w=Math.hypot(x-q[i]-ex*t,z-q[i+1]-ez*t),yy=o.ey[i/2]+(o.ey[i/2+1]-o.ey[i/2])*t;if(w<Math.max(o.l,o.r)+.6&&Math.abs(yy-y)<.6&&!(o.stair&&Math.hypot(q[0]-x,q[1]-z)<1.5&&Math.hypot(q[q.length-2]-p[k-2-e],q[q.length-1]-p[k-1-e])<3))ok=true;}if(ok)break;}
if(!ok)bad.push([nm,x.toFixed(1),z.toFixed(1),y.toFixed(1)]);}}}
console.log('raised heads',n,'hang',bad.length);for(const b of bad)console.log(b.join(' '));process.exit(0)
