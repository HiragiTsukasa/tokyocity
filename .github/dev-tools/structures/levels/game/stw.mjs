// every stair of the data, up and down: node stw.mjs place…
import { world, walk } from './w.mjs';
const A={}; const inc=(k)=>A[k]=(A[k]||0)+1; const V=process.env.V;
for(const nm of process.argv.slice(2)){ const {W,cells}=await world(nm,+(process.env.R||200)); let tri={};
 for(const c of cells){ for(const m of c.meshes) tri[m.name]=(tri[m.name]||0)+m.a.index.length/3; for(const s of c.stairs){ if(!s.own) continue; if(s.indoors){inc('indoors');continue;} const L=s.L,n=L.n; const p=[]; for(let i=0;i<n;i++)p.push([L.x[i],L.z[i]]);
   const inn=(q)=>cells.some(k=>q[0]>k.x0+3&&q[0]<k.x1-3&&q[1]>k.z0+3&&q[1]<k.z1-3); if(!p.every(inn)) continue;
   if(s.under&&s.shut!==null){inc('under shut');continue;}
   // out over both ends
   const ex=(a,b,f)=>{const l=Math.hypot(a[0]-b[0],a[1]-b[1])||1;return[a[0]+(a[0]-b[0])/l*f,a[1]+(a[1]-b[1])/l*f]}; const q=p; for(const e of [0,1]){ const a=e?p[n-1]:p[0],b=e?p[n-2]:p[1],y=e?L.y[n-1]:L.y[0]; let free=false; for(let k=0;k<16&&!free;k++){const t=k*Math.PI/8,ux=Math.cos(t),uz=Math.sin(t); const bx=b[0]-a[0],bz=b[1]-a[1],bl=Math.hypot(bx,bz)||1; if((ux*bx+uz*bz)/bl>0.5) continue; let X=a[0],Z=a[1],Y=W.floorY(X,Z,y+0.2),ok=true; for(let i=0;i<14;i++){const r=W.collide(X+ux*0.1,Z+uz*0.1,0.35,Y); if(r.stop){ok=false;break;} X=r.x;Z=r.z;Y=W.floorY(X,Z,Y);} if(ok&&Math.hypot(X-a[0],Z-a[1])>1.0&&Math.abs(Y-y)<0.9) free=true; } inc('end '+(free?'joined':'CLOSED')); if(!free&&V) console.log('closed end',s.build,'hang',s.hang|0,'pr',s.problem,a.map(v=>v.toFixed(1)).join(),'y',y.toFixed(2),'terr',W.terrainY(a[0],a[1]).toFixed(2)); }
   for(const dir of [0,1]){ const w=dir?q.slice().reverse():q, y=dir?L.y[n-1]:L.y[0]; const r=walk(W,w,W.floorY(w[0][0],w[0][1],y+0.3)); const end=dir?L.y[0]:L.y[n-1]; const ok=r.ok&&Math.abs(r.y-end)<0.6; inc(s.build+(ok?' ok':r.ok?' WRONGLEVEL':' blocked')); if(ok&&r.jump) inc('jump'); if((!ok||r.jump>0.5)&&V) console.log(ok?'jump '+r.jump.toFixed(2):r.ok?'level':'blocked',s.build,dir?'rev':'fwd','pr',s.problem,'at',r.x.toFixed(1),r.z.toFixed(1),'y',r.y.toFixed(2),'end',end.toFixed(2),'s',(r.s||0).toFixed(1)+'/'+(r.L||0).toFixed(1),'hang',s.hang|0,'terr',W.terrainY(r.x,r.z).toFixed(2),'JP',r.jump?globalThis.JP:'','from',p[0].map(v=>v.toFixed(1)).join(),L.y.map(v=>v.toFixed(1)).join(' ')); } } }
 console.log(nm,JSON.stringify(tri)); }
console.log(A); process.exit(0);
