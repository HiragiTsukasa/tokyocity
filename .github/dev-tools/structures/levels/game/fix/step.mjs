// node step.mjs place …: steps > 0.3 m inside the surface of streets (along: 1 m apart, across: at 0 and 0.35 w), and where a bridge ends. V=1 lists
import * as H from './h.mjs'; import { deckAt } from '../snap/s2/js/levels.js?v=8';
const R=+(process.env.R||200);let T=[0,0,0,0];
for(const q of process.argv.slice(2)){try{const P=await H.place(q,R),cs=P.cells,B=P.B;const cell=(x,z)=>cs.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1);const g=(x,z)=>{const c=cell(x,z);return c?c.lat.heightAt(x,z):NaN;};
let n=0,a=0,b=0,e=0;const out=[];const seen=new Set();
for(const c of cs)for(const rd of c.roads){if(rd.cls==='path'||rd.cls==='rail'||rd.cls==='transit'||rd.tunnel||rd.width<2.5||rd.low)continue;const p=rd.pts;
 if(rd.bridge)continue;
 for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l=Math.hypot(ex,ez);if(l<.5)continue;const ux=ex/l,uz=ez/l;let last=null;
  for(let s=0;s<=l;s+=1){const x=p[i]+ux*s,z=p[i+1]+uz*s;if(!cell(x,z)){last=null;continue;}const w=rd.width*.35,h=[g(x,z),g(x+uz*w,z-ux*w),g(x-uz*w,z+ux*w)];n++;
   if(last){let m=0;for(let k=0;k<3;k++)m=Math.max(m,Math.abs(h[k]-last[k]));if(m>.3){a++;out.push(['along',rd.name||rd.cls,x.toFixed(1),z.toFixed(1),m.toFixed(2)]);}}
   const o=Math.max(Math.abs(h[1]-h[0]),Math.abs(h[2]-h[0]));if(o>Math.max(.3,.12*w)){b++;out.push(['across',rd.name||rd.cls,x.toFixed(1),z.toFixed(1),o.toFixed(2)]);}last=h;}}}
for(const c of cs)for(const d of c.decks){const rd=d.rd;if(!rd||!d.pts||d.low||d.stair||rd.cls==='path'||rd.cls==='rail'||rd.cls==='transit'||rd.cls==='motorway')continue;const p=d.pts,m=p.length;for(const k of[0,1]){const j=k?m-2:0,o=k?m-4:2,x=p[j],z=p[j+1];const key=Math.round(x)+','+Math.round(z);if(seen.has(key)||!cell(x,z))continue;
 let on=0;for(const c2 of cs)for(const d2 of c2.decks)if(d2!==d&&d2.pts&&d2.rd){const q=d2.pts;for(const f of[0,q.length-2])if(Math.hypot(q[f]-x,q[f+1]-z)<.3)on=1;}if(on)continue;seen.add(key);
 const l=Math.hypot(x-p[o],z-p[o+1])||1,gx=x+(x-p[o])/l*2.2,gz=z+(z-p[o+1])/l*2.2,y=d.ey[k?d.ey.length-1:0];
 if(!isFinite(y))continue;let str=false;for(const c2 of cs)for(const r of c2.roads)if(!r.bridge&&!r.tunnel&&r.cls!=='path')for(const f of[0,r.pts.length-2])if(Math.hypot(r.pts[f]-x,r.pts[f+1]-z)<.3)str=true;if(!str)continue;T[3]++;const v=y-g(gx,gz);if(Math.abs(v)>.3){e++;out.push(['end',rd.name||rd.cls,x.toFixed(1),z.toFixed(1),v.toFixed(2),'y '+y.toFixed(2)+' pr '+!!rd.pr]);}}}
T[0]+=n;T[1]+=a;T[2]+=b;T[4]=(T[4]||0)+e;console.log(q,'m',n,'along',a,'across',b,'ends',e);if(process.env.V){let k='';for(const o of out){const u=o[0]+o[1]+Math.round(o[2]/12)+Math.round(o[3]/12);if(u!==k)console.log('   ',o.join(' '));k=u;}}}catch(e){console.log(q,'ERR',e.stack.slice(0,200));}}
console.log('all: m',T[0],'along',T[1],'across',T[2],'bridge ends',T[3],'off',T[4]);process.exit(0)
