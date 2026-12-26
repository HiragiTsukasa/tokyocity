// low ways: list and walk from outside to outside. node lw.mjs place…
import { world, walk } from './w.mjs';
const A={}; const inc=(k)=>A[k]=(A[k]||0)+1; const V=process.env.V;
for(const nm of process.argv.slice(2)){ const {W,cells,P}=await world(nm,+(process.env.R||150)); let tri={};
 for(const c of cells){ for(const m of c.meshes) tri[m.name]=(tri[m.name]||0)+m.a.index.length/3;
  for(const w of c.lowways.ways){ const pts=w.X.map((x,i)=>[x,w.Z[i]]); const k=(w.tun?'tunnel':'ramp')+(w.foot?' foot':' road'); inc(k+(w.rd.cls==='motorway'?' motorway':'')); if(w.mouth[0]+w.mouth[1]) inc('mouths'); if(w.dark[0]+w.dark[1]) inc('dark'); if(w.rd.cls==='motorway') continue;
   for(const d of [0,1]){ const q=d?pts.slice().reverse():pts, r=walk(W,q,W.floorY(q[0][0],q[0][1],(d?w.Y[w.n-1]:w.Y[0])+0.2)); const e=d?w.Y[0]:w.Y[w.n-1], ok=r.ok&&Math.abs(r.y-e)<0.6; inc(k+(ok?' ok':' FAIL')); if(ok&&r.jump) inc('jump');
    if(V&&(!ok||V>1)) console.log(ok?'ok':'FAIL',k,w.rd.cls,'len',(w.S[w.n-1]-w.S[0]).toFixed(1),'at',r.x.toFixed(1),r.z.toFixed(1),'y',r.y.toFixed(2),'end',e.toFixed(2),'Y',w.Y[0].toFixed(1),w.Y[w.n-1].toFixed(1),'M',w.M[0].toFixed(1),w.M[w.n-1].toFixed(1),'G',w.G[0][w.n>>1].toFixed(1),w.G[1][w.n>>1].toFixed(1),'E',w.E[0][w.n>>1].toFixed(1),'lid',[...w.lid].join(''),'mouth',w.mouth.join(''),'dark',w.dark.join('')); } } }
 console.log(nm,JSON.stringify(tri)); }
console.log(A); process.exit(0);
