// wall piers through which a street's line runs. node piers.mjs place …
import fs from 'fs';const w=await import(process.env.ROOT+'/.github/dev-tools/structures/levels/game/w.mjs');let N=0,C=0,T=0;
for(const a of process.argv.slice(2)){const P=await w.H.place(a,+(process.env.R||350));for(const c of P.cells){const roads=c.roads.filter(r=>!r.tunnel&&!/rail|transit|path/.test(r.cls)&&!r.ey&&r.width>0);for(const q of c.columns||[]){if(!q.pier||q.w<4)continue;N++;let hit=null;for(const r of roads){const p=r.pts;for(let i=0;i+3<p.length&&!hit;i+=2){const l=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1]),m=Math.ceil(l/0.5);for(let k=0;k<=m;k++){const x=p[i]+(p[i+2]-p[i])*k/m-q.x,z=p[i+1]+(p[i+3]-p[i+1])*k/m-q.z;if(Math.abs(x*q.ux+z*q.uz)<q.a+.3&&Math.abs(z*q.ux-x*q.uz)<q.w+.3){hit=r.cls+' '+(r.name||'');break;}}}}
 if(hit){C++;console.log(a,'pier',q.x.toFixed(1),q.z.toFixed(1),'half',q.w.toFixed(1),hit);}}}}
console.log('piers and abutments',N,'crossed',C);process.exit(0)
