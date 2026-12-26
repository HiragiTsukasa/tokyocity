// The walls of the game (after join, heads, fit, gaps) against the steps of the 0.5 m grid, both ways. node wverify.mjs [place…]
import { place } from './h.mjs'; import * as G from '../../st/sd-walls/tools/geo.mjs'; import {P} from './places.mjs';
const grids=new Map(), grid=(x,z)=>{const [a,b]=G.tileAt(x,z),k=a+'_'+b; if(!grids.has(k))grids.set(k,G.readGrid(a,b)); const g=grids.get(k); return g?g.at(x,z):NaN;};
const inR=(r,x,z)=>{let c=false;for(let i=0,j=r.length/2-1;i<r.length/2;j=i++){const zi=r[i*2+1],zj=r[j*2+1];if((zi>z)!==(zj>z)&&x<(r[j*2]-r[i*2])*(z-zi)/(zj-zi)+r[i*2])c=!c;}return c;};
const pc=(v,f)=>v.length?(v.filter(f).length/v.length*100).toFixed(1).padStart(5):'  -  ', q=(v,p)=>{const s=v.map(Math.abs).sort((a,b)=>a-b);return s.length?s[Math.floor((s.length-1)*p)].toFixed(2):'-';};
const all={rec:[],off:[],dh:[],fa:[],F:[],H:[]};
console.log('place        | steps of the grid: n  wall<1m  <2m | walls: n  no step(false) | offset p50 p90 <=1m | height diff p50 p90 <=0.3m | foot<=.3 head<=.3');
for(const n of process.argv.slice(2).length?process.argv.slice(2):Object.keys(P)){
 const r=await place(P[n],300),{x:cx,z:cz}=r.w,R=290,walls=[...new Set([...r.B._tiles.values()].map(t=>t.walls).filter(Boolean))],ok=(T)=>(p)=>T.mark[p]===0||T.mark[p]>=3;
 const free=(x,z,m)=>{const c=r.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1);if(!c)return false;for(const b of c.buildings)if(x>b._x0-m&&x<b._x1+m&&z>b._z0-m&&z<b._z1+m){if(inR(b.ring,x,z))return false;for(const [i,j] of [[m,0],[-m,0],[0,m],[0,-m]])if(inR(b.ring,x+i,z+j))return false;}
  if(c.water.some(w=>inR(w,x,z)))return false;return !c.decks.some(D=>x>D.x0-3&&x<D.x1+3&&z>D.z0-3&&z<D.z1+3);};
 const near=(x,z,rr,f)=>{let d=1e9;for(const T of walls){const w=T.nearest(x,z,rr,f?f(T):ok(T));if(w&&w.d<d)d=Math.max(0,w.d-T.run[w.part]/2);}return d;};
 const rec=[],off=[],dh=[],fa=[],F=[],H=[];
 // steps of the grid: at least 1.0 m within 1.5 m, level on both sides
 for(let z=cz-R;z<cz+R;z+=1)for(let x=cx-R;x<cx+R;x+=1){const gx=grid(x+.5,z)-grid(x-.5,z),gz=grid(x,z+.5)-grid(x,z-.5),g=Math.hypot(gx,gz);if(!(g>.7))continue;const ux=gx/g,uz=gz/g,at=(s)=>grid(x+ux*s,z+uz*s);
  if(!(at(.75)-at(-.75)>=1))continue;if(!(Math.abs(at(2)-at(1))<.25&&Math.abs(at(-2)-at(-1))<.25))continue;
  const s0=at(.25)-at(-.25);if(at(.75)-at(.25)>s0||at(-.25)-at(-.75)>s0)continue;if(!free(x,z,1))continue;
  if(near(x,z,4,T=>p=>T.mark[p]===1||T.mark[p]===2)<4)continue;rec.push(near(x,z,6));}
 for(const T of walls)for(let p=0;p<T.parts;p++){if(!ok(T)(p)||T.mark[p]===4||T.mark[p]===5||T.bank(p))continue;for(let k=T.first[p];k<T.first[p]+T.count[p]-1;k++){const ax=T.P[k*2],az=T.P[k*2+1],ex=T.P[k*2+2]-ax,ez=T.P[k*2+3]-az,l=Math.hypot(ex,ez);if(l<.3)continue;for(let s=.5;s<l;s+=2){const f=s/l,x=ax+ex*f,z=az+ez*f;if(Math.abs(x-cx)>R||Math.abs(z-cz)>R)continue;const h=T.H[k]+(T.H[k+1]-T.H[k])*f,o=T.F[k]+(T.F[k+1]-T.F[k])*f;if(h-o<.8||!free(x,z,1))continue;const ux=ez/l,uz=-ex/l,at=(s)=>grid(x+ux*s,z+uz*s),w=T.run[p]/2;if(at(0)!==at(0))continue;
   let best=-1,bo=0;for(let t=-3;t<=3;t+=.25){const d=at(t+.25+w)-at(t-.25-w)-Math.abs(t)*.01;if(d>best){best=d;bo=t;}}const lo=at(bo-w-.75),hi=at(bo+w+.75),D=hi-lo;fa.push(D);if(D<.4)continue;off.push(bo);dh.push(D-(h-o));(globalThis.QQ??=[]).push([D-(h-o),h-o,T.run[p],Math.abs(at(bo+w+1.5)-at(bo+w+.5)),Math.abs(at(bo-w-1.5)-at(bo-w-.5)),T.mark[p]]);F.push(lo-o);H.push(hi-h);}}}
 const row=(n,rec,off,dh,fa,F,H)=>console.log(n.padEnd(12),'|',String(rec.length).padStart(5),pc(rec,d=>d<=1),pc(rec,d=>d<=2),'|',String(fa.length).padStart(5),pc(fa,d=>d<.4),'|',q(off,.5),q(off,.9),pc(off,d=>Math.abs(d)<=1),'|',q(dh,.5),q(dh,.9),pc(dh,d=>Math.abs(d)<=.3),'|',pc(F,d=>Math.abs(d)<=.3),pc(H,d=>Math.abs(d)<=.3));
 row(n,rec,off,dh,fa,F,H);for(const [k,v] of Object.entries({rec,off,dh,fa,F,H}))all[k].push(...v);if(n===Object.keys(P).at(-1)||n===process.argv.at(-1))row('ALL',all.rec,all.off,all.dh,all.fa,all.F,all.H);}
const Q=globalThis.QQ,sh=(n,f)=>{const v=Q.filter(f);if(!v.length)return;const m=v.map(a=>a[0]).sort((a,b)=>a-b);console.log(n.padEnd(26),v.length,'within .3:',(v.filter(a=>Math.abs(a[0])<=.3).length/v.length*100).toFixed(1),'signed median',m[m.length>>1].toFixed(2));};
sh('all',a=>1);sh('level both sides (<.2/m)',a=>a[3]<.2&&a[4]<.2);sh('sloping beside it',a=>a[3]>=.2||a[4]>=.2);for(const [a,b] of [[.8,1.5],[1.5,3],[3,6],[6,99]])sh('height '+a+'-'+b,q=>q[1]>=a&&q[1]<b);sh('run<=1',a=>a[2]<=1);sh('run 1-2',a=>a[2]>1&&a[2]<=2);sh('run>2',a=>a[2]>2);
