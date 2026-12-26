// one bridge head: node pit.mjs x z : profile of the ground along the street before the deck
import { place, geo } from './h.mjs';
const [x0,z0]=process.argv.slice(2,4).map(Number);const q=geo.worldToLonLat(x0,z0),lon=q.lon??q[0],lat=q.lat??q[1];
const out={};let geom=null;
for(const off of [1,0]){if(off)process.env.NOWALLS='1';else delete process.env.NOWALLS;
 const r=await place(lat+','+lon,60);const at=(X,Z)=>r.cells.find(t=>X>=t.x0&&X<t.x1&&Z>=t.z0&&Z<t.z1);
 if(!geom){let b=1e9;for(const c of r.cells)for(const d of c.decks){if(!d.pts||!d.ey||d.rail)continue;const m=d.pts.length/2;for(const e of [0,1]){const k=e?m-1:0,j=e?m-2:1;const X=d.pts[k*2],Z=d.pts[k*2+1],h=Math.hypot(X-x0,Z-z0);if(h<b){b=h;const l=Math.hypot(X-d.pts[j*2],Z-d.pts[j*2+1]);geom={X,Z,ux:(X-d.pts[j*2])/l,uz:(Z-d.pts[j*2+1])/l,y:d.ey[k],l:d.l,name:d.rd&&(d.rd.name||d.rd.cls),pr:!!(d.rd&&d.rd.pr)};}}}console.log(lat.toFixed(5),lon.toFixed(5),JSON.stringify(geom));}
 for(let s=-1;s<=14;s+=1){const X=geom.X+geom.ux*s,Z=geom.Z+geom.uz*s,c=at(X,Z);(out[s]??=[]).push(c?c.lat.heightAt(X,Z)-geom.y:NaN);if(!off&&c){const w=c.walls;let n=null;for(const T of [...new Set([...r.B._tiles.values()].map(t=>t.walls).filter(Boolean))]){const a=T.nearest(X,Z,12,()=>true);if(a&&(!n||a.d<n.d)){n=a;n.T=T;}}out[s].push(n?`d ${n.d.toFixed(1)} side ${n.side} foot ${(n.foot-geom.y).toFixed(1)} head ${(n.head-geom.y).toFixed(1)} mark ${n.T.mark[n.part]} run ${n.T.run[n.part].toFixed(1)}`:'-');}}
}
for(const s of Object.keys(out).map(Number).sort((a,b)=>a-b))console.log(String(s).padStart(3),out[s].map(v=>typeof v==='number'?v.toFixed(2).padStart(7):v).join(' '));
