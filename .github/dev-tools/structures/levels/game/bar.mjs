// barriers and decks near a point: R=3 node bar.mjs x,z …
import * as H from './h.mjs';
const R=+(process.env.R||3);
const near=(p,x,z)=>{let b=1e9,k=0;for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],t=Math.max(0,Math.min(1,((x-p[i])*ex+(z-p[i+1])*ez)/(ex*ex+ez*ez||1))),d=Math.hypot(p[i]+ex*t-x,p[i+1]+ez*t-z);if(d<b){b=d;k=i;}}return[b,k];};
const f=(v)=>v===undefined?'-':(+v).toFixed(1);
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),P=await H.place(a,40);console.log('==',a);
 for(const c of P.cells){for(const b of c.barriers){const [d,k]=near(b.pts,x,z);if(d<R)console.log('bar',d.toFixed(2),b.pts.slice(k,k+4).map(f).join(','),'n',b.pts.length/2,Object.entries(b).filter(q=>q[0]!=='pts').map(q=>q[0]+'='+(typeof q[1]==='number'?q[1].toFixed(1):typeof q[1]==='object'?(q[1]&&q[1].length?[...q[1]].slice(k/2,k/2+2).map(f).join('/'):'o'):q[1])).join(' '));}
 for(const D of c.decks){if(D.ring)continue;const [d,k]=near(D.pts,x,z);if(d<R+D.l)console.log(D.stair?'STAIR':D.low?'LOW'+D.low:'deck',d.toFixed(2),D.rail?'rail':'',D.motor?'motor':'',D.under?'under':'',D.lid?'lid':'','l',f(D.l),f(D.r),'th',f(D.th),[...D.pts].slice(0,12).map(f).join(','),'ey',[...D.ey].slice(0,6).map(f).join(','));}}}
process.exit(0)
