import * as H from './h.mjs';
for(const s of process.argv.slice(2)){const [x,z,y]=s.split(',').map(Number);const P=await H.place(x+','+z,60);console.log('==',s);
 for(const c of P.cells)for(const f of c.barriers){const p=f.pts;let m=1e9,at=0;for(let k=0;k+3<p.length;k+=2){const ex=p[k+2]-p[k],ez=p[k+3]-p[k+1],l=ex*ex+ez*ez||1,t=Math.max(0,Math.min(1,((x-p[k])*ex+(z-p[k+1])*ez)/l)),d=Math.hypot(x-p[k]-ex*t,z-p[k+1]-ez*t);if(d<m){m=d;at=k>>1;}}if(m<1)console.log(m.toFixed(2),'y',f.y&&f.y[at].toFixed(2),'top',f.top&&f.top[at].toFixed(2),'run',f.run,'guard',f.guard,'di',f.di,'on',f.on,'n',p.length/2,'from',p[0].toFixed(1),p[1].toFixed(1),'to',p[p.length-2].toFixed(1),p[p.length-1].toFixed(1));}}
process.exit(0)
