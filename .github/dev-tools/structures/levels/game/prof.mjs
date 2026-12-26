// the final floor along the streets near a point, with what lies there: node prof.mjs x,z [R=30]
import { world } from './w.mjs';
const R=+(process.env.R||30);
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),{W,cells,P}=await world(a,R+60);console.log('==',a);
 for(const c of cells)for(const r of c.roads){if(['rail','transit'].includes(r.cls)||(r.cls==='path'&&!process.env.PATH_))continue;const p=r.pts,n=p.length>>1;let out=[],near=false,s0=0;
  for(let i=0;i+1<n;i++){const l=Math.hypot(p[i*2+2]-p[i*2],p[i*2+3]-p[i*2+1]),m=Math.max(1,Math.ceil(l/4));for(let k=0;k<m+(i===n-2?1:0);k++){const t=k/m,X=p[i*2]+(p[i*2+2]-p[i*2])*t,Z=p[i*2+1]+(p[i*2+3]-p[i*2+1])*t;if(Math.hypot(X-x,Z-z)>R){if(out.length&&out[out.length-1]!=='…')out.push('…');continue;}near=true;const dk=r.on&&r.on[i],y=dk?r.ey[i]+(r.ey[i+1]-r.ey[i])*t:W.terrainY(X,Z);out.push((k===0?'['+X.toFixed(0)+','+Z.toFixed(0)+']':'')+y.toFixed(1)+(dk?'*':'')+(process.env.DEM?'('+P.B.hydro.groundAt(X,Z).toFixed(1)+')':''));}}
  if(near)console.log(r.cls,r.sub||'',r.name||'','w'+(+r.width).toFixed(1),'L'+r.layer,r.tunnel?'TUN':'',r.bridge?'BR':'','kind',r.pr&&r.pr.kind,'low',r.low||'',':',out.join(' '));}}
process.exit(0)
