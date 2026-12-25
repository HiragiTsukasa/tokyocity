// records and decks near a place: node rc.mjs x,z [r]
import * as H from './h.mjs';
const [x,z]=process.argv[2].split(',').map(Number), R=+(process.argv[3]||12), P=await H.place(x+','+z,R+10), c=P.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1);
const near=(p)=>{let b=1e9;for(let i=0;i+3<p.length;i+=2){const dx=p[i+2]-p[i],dz=p[i+3]-p[i+1],L=dx*dx+dz*dz||1;let t=((x-p[i])*dx+(z-p[i+1])*dz)/L;t=Math.max(0,Math.min(1,t));b=Math.min(b,Math.hypot(x-p[i]-dx*t,z-p[i+1]-dz*t));}return b;};
const f=(p)=>{const o=[];for(let i=0;i<p.length;i+=2)if(Math.hypot(p[i]-x,p[i+1]-z)<40)o.push((p[i]-x).toFixed(0)+','+(p[i+1]-z).toFixed(0));return o.join(' ');};
for(const r of c.roads){const d=near(r.pts);if(d<R)console.log('rd',r.cls,r.sub,'d',d.toFixed(1),'w',(r.width||0).toFixed(1),'cap',r.cap,'low',r.low,'br',r.bridge,'on',r.on?Array.from(r.on).join(''):'-',r.pr?'k'+r.pr.kind+' y '+Array.from(r.pr.y).map(v=>v.toFixed(1)).slice(0,8):'','|',f(r.pts));}
for(const d of c.decks){if(x<d.x0-R||x>d.x1+R||z<d.z0-R||z>d.z1+R)continue;console.log('deck',d.ring?'ring':'line',d.rail?'rail':d.path?'path':d.motor?'motor':'road','ey',Array.from(d.ey||[]).map(v=>v.toFixed(1)).slice(0,10).join(' '),'|',d.pts?f(d.pts):'');}
