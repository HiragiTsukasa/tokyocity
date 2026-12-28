// what each part of the builder and its map tiles holds, all together: node --expose-gc held2.mjs place
import * as C from './cells.mjs';import v8 from 'v8';
const P=await C.setup(process.argv[2]);C.build(P,(c,p)=>{p(c);c.meshes=null;});const B=P.B;if(B.rest)B.rest();P.L=null;B.got=null;
const T=[...B._tiles.values()];
const mb=()=>{gc();gc();const m=process.memoryUsage();return [m.heapUsed/1e6,m.arrayBuffers/1e6];};let l=mb();const R=[];
const drop=(n,f)=>{f();const m=mb();R.push([n,l[0]-m[0],l[1]-m[1]]);l=m;};
const all=[...C.cache.values()];
const shared=new Set();for(const t of T){for(const k in t.data)shared.add(k);}
for(const r of T)for(const k of ['recs'])if(r[k])drop('t.'+k,()=>{r[k]=null;});
const hk=new Set();T.forEach(t=>t.hydro&&Object.keys(t.hydro).forEach(k=>hk.add(k)));
for(const k of hk)if(!['h','tile','data','w','t'].includes(k))drop('hydro.'+k,()=>T.forEach(t=>{if(t.hydro&&t.hydro[k]&&typeof t.hydro[k]==='object')t.hydro[k]=null;}));
drop('hydro',()=>T.forEach(t=>{t.hydro=null;}));drop('profs',()=>T.forEach(t=>{t.profs=null;}));drop('walls',()=>T.forEach(t=>{t.walls=null;}));
C.cache.clear();
for(const k of shared){const w=T.map(t=>t.data[k]).find(v=>v&&typeof v==='object');if(w)drop('data.'+k,()=>T.forEach(t=>{t.data[k]=null;}));}
drop('cells',()=>B.cells.clear());
R.sort((a,b)=>b[1]+b[2]-a[1]-a[2]);console.log(process.argv[2],R.slice(0,22).map(r=>r[0]+' '+r[1].toFixed(2)+'/'+r[2].toFixed(2)).join(' | '));
