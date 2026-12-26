// surface of the game against the 0.5 m grid, before (NOWALLS) and after; borders between cells
import { place } from './h.mjs'; import * as G from '../../st/sd-walls/tools/geo.mjs';
export const P={dogenzaka:'35.6578,139.6968',miyamasu:'35.6594,139.7040',kagura:'35.7015,139.7400',kudan:'35.6950,139.7490',mejirodai:'35.7135,139.7230',hongo:'35.7110,139.7600',azabu:'35.6560,139.7330',denen:'35.5975,139.6660',tama:'35.6260,139.4300',hachioji:'35.6400,139.3300'};
const grids=new Map(), grid=(x,z)=>{const [a,b]=G.tileAt(x,z),k=a+'_'+b; if(!grids.has(k))grids.set(k,G.readGrid(a,b)); const g=grids.get(k); return g?g.at(x,z):NaN;};
const inR=(r,x,z)=>{let c=false;for(let i=0,j=r.length/2-1;i<r.length/2;j=i++){const zi=r[i*2+1],zj=r[j*2+1];if((zi>z)!==(zj>z)&&x<(r[j*2]-r[i*2])*(z-zi)/(zj-zi)+r[i*2])c=!c;}return c;};
const st=(a)=>{const v=Float64Array.from(a,Math.abs).sort(),n=v.length;return n?`n ${String(n).padStart(5)} p50 ${v[n>>1].toFixed(2)} p90 ${v[Math.floor(n*.9)].toFixed(2)} >0.5: ${(v.filter(e=>e>.5).length/n*100).toFixed(1).padStart(4)}%`:'-';};
const names=process.argv.slice(2).length?process.argv.slice(2):Object.keys(P), tot={};
for(const n of names) for(const mode of ['before','after']){ if(mode==='before')process.env.NOWALLS='1'; else delete process.env.NOWALLS;
 const r=await place(P[n]||n,300), E={}, W=[]; for(const t of r.B._tiles.values()){} const S0=[...new Set([...r.B._tiles.values()].map(t=>t.data&&globalThis.TWWalls&&t))];
 const walls=(globalThis.SP?SP.near(r.w.x,r.w.z,450):[]).map(t=>t.walls).filter(Boolean); let seed=5; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 let tris=0, ws=0; for(const c of r.cells){const g=c.meshes.find(m=>m.name==='ground');tris+=g.a.index.length/3; if(c.lat.wc)ws+=c.lat.wt.length/9;}
 for(let q=0;q<60000;q++){const x=r.w.x+(rnd()-.5)*600,z=r.w.z+(rnd()-.5)*600; const c=r.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1); if(!c)continue;
  let d=1e9,run=0,mk=0; for(const T of walls){const w=T.nearest(x,z,12);if(w&&w.d<d){d=w.d;run=T.run[w.part];mk=T.mark[w.part];}} if(d<Math.max(.75,run/2+.6)||(d<12&&mk>=1&&mk<=3))continue;
  if(c.buildings.some(b=>x>b._x0-1&&x<b._x1+1&&z>b._z0-1&&z<b._z1+1&&inR(b.ring,x,z)))continue; if(c.water.some(w=>inR(w,x,z)))continue; if(c.decks.some(D=>x>D.x0-2&&x<D.x1+2&&z>D.z0-2&&z<D.z1+2))continue;
  const h=grid(x,z); if(h!==h)continue; const e=c.lat.heightAt(x,z)-h; let on=false; for(const rd of c.roads){if(rd.tunnel||rd.cls==='rail'||rd.cls==='path'||rd.bridge)continue;const p=rd.pts,m=rd.width/2+rd.sidewalk;for(let i=0;i+3<p.length&&!on;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l=ex*ex+ez*ez;let t=l?((x-p[i])*ex+(z-p[i+1])*ez)/l:0;t=t<0?0:t>1?1:t;if(Math.hypot(x-p[i]-ex*t,z-p[i+1]-ez*t)<m)on=true;}}
  const k=(on?'street ':'lot    ')+(d<2?'<2 m ':d<4?'<4 m ':d<12?'<12 m':'far  '); (E[k]=E[k]||[]).push(e); ((tot[mode]=tot[mode]||{})[k]=tot[mode][k]||[]).push(e); }
 // borders
 let worst=0,bad=0,nb=0,at=''; const by=new Map(r.cells.map(c=>[c.gx+'_'+c.gy,c])); for(const c of r.cells)for(const [dx,dy] of [[1,0],[0,1]]){const o=by.get((c.gx+dx)+'_'+(c.gy+dy));if(!o)continue;for(let i=0;i<4000;i++){const f=(i+.5)/4000,x=dx?c.x1:c.x0+(c.x1-c.x0)*f,z=dy?c.z1:c.z0+(c.z1-c.z0)*f,e=Math.abs(c.lat.heightAt(x,z)-o.lat.heightAt(x,z));nb++;if(e>.01){bad++;if(e>worst){worst=e;at=x.toFixed(1)+','+z.toFixed(1);}}}}
 console.log('==',n,mode,'cells',r.cells.length,'ground tris',tris,'wall squares tris',ws,'border >1cm',bad,'/',nb,'worst',worst.toFixed(2),at,'ms',(r.cells.reduce((s,c)=>s+c.ms,0)/r.cells.length).toFixed(0));
 for(const k of Object.keys(E).sort())console.log('  ',k,st(E[k])); }
for(const m in tot)for(const k of Object.keys(tot[m]).sort())console.log('ALL',m,k,st(tot[m][k]));
