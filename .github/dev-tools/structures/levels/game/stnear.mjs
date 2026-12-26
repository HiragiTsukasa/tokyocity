// stairs and decks near points: node stnear.mjs place x,z [x,z…]
import { world, H } from './w.mjs';
const [nm,...pt]=process.argv.slice(2); const {W,cells,P}=await world(nm,+(process.env.R||200));
const f=(v)=>v.toFixed(2);
for(const s of pt){const [x,z]=s.split(',').map(Number); console.log('==',s,'ground',f(W.terrainY(x,z)));
 const seen=new Set(); for(const c of cells)for(const st of c.stairs){ if(!st.own)continue; const b=st.box; if(x<b[0]-3||x>b[2]+3||z<b[1]-3||z>b[3]+3)continue; const L=st.L; console.log('STAIR',st.kind,st.build,'half',st.half,'hang',st.hang,'shut',st.shut,'open',st.open,st.indoors?'INDOORS':'',L.x.map((v,i)=>f(v)+','+f(L.z[i])+','+f(L.y[i])).join(' | '),'runs',L.run.map(r=>r.join('/')).join(' ')); }
 for(const c of P.cells){for(const l of c.lifts||[])if(Math.hypot(l.x-x,l.z-z)<6)console.log('LIFT',f(l.x),f(l.z),f(l.y0),f(l.y1),'l',f(l.l),'w',f(l.w)); for(const l of c.columns||[])if(Math.hypot(l.x-x,l.z-z)<3)console.log('COL',f(l.x),f(l.z),'a',f(l.a),'w',f(l.w),'y1',f(l.y1));}
 for(const c of cells)for(const d of c.decks){ if(d.stair)continue; if(x<d.x0-2||x>d.x1+2||z<d.z0-2||z>d.z1+2)continue; const p=d.pts||[]; if(!p.length){console.log('RING',d.y,d.ring&&d.ring.length);continue;} let m=1e9,mi=0; for(let i=0;i<p.length;i+=2){const q=Math.hypot(p[i]-x,p[i+1]-z);if(q<m){m=q;mi=i/2;}} console.log('DECK l',f(d.l),'r',f(d.r),d.path?'path':'','low',d.low,'y',d.ey?f(d.ey[mi]):'', 'n',p.length/2,'from',f(p[0]),f(p[1]),d.ey&&f(d.ey[0]),'to',f(p[p.length-2]),f(p[p.length-1]),d.ey&&f(d.ey[d.ey.length-1])); }
 for(const c of cells)for(const r of c.roads){ if(r.cls!=='path')continue; const p=r.pts; let m=1e9; for(let i=0;i<p.length;i+=2)m=Math.min(m,Math.hypot(p[i]-x,p[i+1]-z)); if(m<5)console.log('WAY',r.sub,'w',r.width,'di',r.di,'stepped',!!r.stepped,'tun',r.tunnel,f(p[0]),f(p[1]),r.ey&&f(r.ey[0]),'->',f(p[p.length-2]),f(p[p.length-1]),r.ey&&f(r.ey[r.ey.length-1])); }
}
process.exit(0)
