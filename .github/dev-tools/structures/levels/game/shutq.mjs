// node shutq.mjs x,z …: why a place of a closed strip is open (js/shutways.js)
import * as H from './h.mjs';const S=await import(process.env.ROOT+'/js/shutways.js?v=7');
const P=await H.place(process.argv[2],60);
for(const a of process.argv.slice(2)){const[x,z]=a.split(',').map(Number);for(const c of P.cells){if(!(x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1))continue;const r=S.shutAt(c,x,z,{});const L=c._shutWays;
const near=(l)=>l.filter(s=>{const l2=s.ex*s.ex+s.ez*s.ez||1,t=Math.max(0,Math.min(1,((x-s.ax)*s.ex+(z-s.az)*s.ez)/l2));return Math.hypot(s.ax+s.ex*t-x,s.az+s.ez*t-z)<s.w;}).map(s=>[s.ax,s.az,s.ax+s.ex,s.az+s.ez,s.w].map(v=>v.toFixed(1)).join(' '));
console.log(a,'result',JSON.stringify(r),'shut',near(L.shut),'open',near(L.open));
for(const rd of c.roads){const p=rd.pts;for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],t=Math.max(0,Math.min(1,((x-p[i])*ex+(z-p[i+1])*ez)/(ex*ex+ez*ez||1)));if(Math.hypot(p[i]+ex*t-x,p[i+1]+ez*t-z)<rd.width/2+rd.sidewalk+1){console.log('  ',rd.cls,rd.sub,rd.name,'w',rd.width,'sw',rd.sidewalk,'on',rd.on?rd.on[i>>1]:'-');break;}}}}}
process.exit(0)
