// whose ground is it: node who.mjs x,z : profile of the ground across ±12 m (x and z), the raster's owner
import * as H from './h.mjs';
const [x,z]=process.argv[2].split(',').map(Number), M=(await import((process.env.ROOT||'/home/user/tokyocity')+'/js/streets.js?v=5')).Streets.prototype; 
const f=M._trace; let done=0;
M._trace=function*(step,marked){ yield* f.call(this,step,marked); this.__s=step; if(x>=this.box.x0&&x<this.box.x1&&z>=this.box.z0&&z<this.box.z1) globalThis.__S=this; };
const P=await H.place(x+','+z,20), S=globalThis.__S, c=P.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1);
for(const ax of [0,1]) console.log(ax?'z':'x',[-12,-8,-6,-4,-2,0,2,4,6,8,12].map(e=>e+':'+c.lat.heightAt(x+(ax?0:e),z+(ax?e:0)).toFixed(2)+'/'+P.B.hydro.groundAt(x+(ax?0:e),z+(ax?e:0)).toFixed(2)).join('  '));
for(const W of S.all){ const v=W.rd,m=W.l+4; if(x<v.x0-m||x>v.x1+m||z<v.z0-m||z>v.z1+m) continue; let b=1e9,bs=0; for(let a=0;a+1<W.n;a++){const ax=W.p[a*2],az=W.p[a*2+1],ex=W.p[a*2+2]-ax,ez=W.p[a*2+3]-az,L=Math.hypot(ex,ez)||1; let t=((x-ax)*ex+(z-az)*ez)/L/L; t=Math.max(0,Math.min(1,t)); const d=Math.hypot(x-ax-ex*t,z-az-ez*t); if(d<b){b=d;bs=W.cum[a]+L*t;}} if(b<W.l+6) console.log(' ',v.cls,v.sub,'layer',v.layer,'d',b.toFixed(1),'l',W.l.toFixed(1),'level',S.level(W,bs).toFixed(2),'pr',v.pr?'k'+v.pr.kind:'-','low',W.low,'cap',W.cap,'dive',S._dive(W,bs),'raised',S._raised(W,bs)); }
console.log(' levelAt',S.levelAt(x,z).toFixed(2));
