// ends of raised ways for people that meet nothing at their height: node ends.mjs [R=60] place …
import { world } from './w.mjs';
const R0=+(process.env.R||60); let tot=0,bad=0;
for(const nm of process.argv.slice(2)){ let w; try{ w=await world(nm,R0+60);}catch(e){console.log(nm,'ERR',String(e).slice(0,80));continue;} const {W,cells}=w; const m=nm.split(',').map(Number); let cx=m[0],cz=m[1]; const isLL=Math.abs(cx)<90&&cz>100;
 const seen=new Set(),B=[];
 for(const c of cells)for(const d of c.decks){ if(d.ring||d.rail||d.motor||!d.path||d.low||d.lid||d.stair)continue; const p=d.pts,n=p.length>>1;
  for(const e of [0,1]){ const k=e?n-1:0,j=e?n-2:1; const x=p[k*2],z=p[k*2+1],y=d.ey[k]; if(!isLL&&Math.hypot(x-cx,z-cz)>R0)continue; if(x<c.x0+0.6||x>c.x1-0.6||z<c.z0+0.6||z>c.z1-0.6)continue; const key=x.toFixed(0)+','+z.toFixed(0)+','+y.toFixed(0); if(seen.has(key))continue; seen.add(key); tot++;
   let ux=x-p[j*2],uz=z-p[j*2+1],l=Math.hypot(ux,uz)||1; ux/=l;uz/=l; let ok=false; for(const o of [0.4,0.8,1.3])for(const a of [0,0.6,-0.6,1.2,-1.2]){ const cs=Math.cos(a),sn=Math.sin(a),X=x+(ux*cs-uz*sn)*o,Z=z+(ux*sn+uz*cs)*o; const f=W.floorY(X,Z,y); if(Math.abs(f-y)<0.7)ok=true; }
   if(!ok)for(const c2 of cells)for(const l of c2.columns||[])if(l.a>=0.9&&l.a<2.5&&Math.hypot(l.x-x,l.z-z)<3.2)ok=true;
   if(!ok){bad++;B.push([x.toFixed(1),z.toFixed(1),'y',y.toFixed(1),'ground',W.terrainY(x,z).toFixed(1),d.rd&&d.rd.sub,d.rd&&d.rd.name].join(' '));} } }
 console.log(nm,'open ends',B.length); for(const b of B)console.log('   ',b); }
console.log('ends',tot,'open',bad); process.exit(0);
