// posts nearer than 1.9 m to a track centre or on a carriageway: ROOT=<checkout> node posts.mjs lat,lon …
import { bench } from './rig.mjs';
const seg=(x,z,a,b,c,d)=>{const ex=c-a,ez=d-b,f=Math.max(0,Math.min(1,((x-a)*ex+(z-b)*ez)/(ex*ex+ez*ez||1)));return Math.hypot(x-a-ex*f,z-b-ez*f)};
for (const a of process.argv.slice(2)) { const [lat,lon]=a.split(',').map(Number),B=await bench({lat,lon,R:300,pr:260}),{pl,W}=B;
 const roads=[];for(const c of W.cells.values())for(const r of c.roads||[])roads.push(r);
 for(const t of pl._shown)if(t.cut)for(const[i,C]of t.cut){const R=C.roof;if(!R)continue;const w=pl._ways(t);for(let k=0;k<R.posts.length;k+=2){const x=R.posts[k],z=R.posts[k+1];
  for(const [X,Z,s] of [[x,z,'local'],[x+t.ox,z+t.oz,'world']]){for(let q=0;q<w.length;q+=7){const d=seg(X,Z,w[q],w[q+1],w[q+2],w[q+3]);if(w[q+5]===1&&d<1.9&&s==='world'||w[q+5]!==1&&w[q+5]!==2&&d<w[q+6]&&s==='world')console.log(a,t.key+'#'+i,'cv',t.cv[i],'mode',R.mode,'slid',!!C.slid,'post',k/2,'of',R.posts.length/2,s,'kind',w[q+5],'d',d.toFixed(2),'half',w[q+4],w[q+6],'at',(x+t.ox).toFixed(1),(z+t.oz).toFixed(1));}}
 }}}
process.exit(0);
