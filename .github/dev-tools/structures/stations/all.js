({hall:
(()=>{const G=window.__tw,P=G.plateau,o=[];for(const t of P._shown)if(t.cut)for(const [i,C] of t.cut){if(!C.plan||!C.roof)continue;const b=t.bld.subarray(i*12,i*12+12);for(const W of C.plan.ways)if(W.rail)o.push([t.key+'#'+i,[...b.slice(0,5)].map(v=>Math.round(v)),'y0',+W.y0.toFixed(1),'hall',+(W.hall||0).toFixed(1),'rails',C.rails&&+C.rails.toFixed(1),'hi',+W.hi.toFixed(1),'m2',Math.round(W.cells.length*C.w.res**2),'top',+(t.seat[i]+b[4]).toFixed(1),'flat',C.flat?C.flat.length/3:0,'nv',C.nv,'doors',(C.bands||[]).filter(b=>b.door).length]);}return o;})()
,posts:
(()=>{const G=window.__tw,P=G.plateau,W=G.world,out=[],mods=[]
const px=window.__AT?window.__AT[0]:G.player.position?G.player.position.x:0
for(const t of P._shown){if(!t.cut)continue;for(const [i,C] of t.cut){const R=C.roof;if(!R||!R.foot)continue;const o=i*7;let bad=0;const ex=[]
 const n=R.foot.length;for(let k=0;k<n;k++){const x=R.posts[k*2]+t.ox,z=R.posts[k*2+1]+t.oz,f=R.foot[k],u=R.top[k];if(!(u-f>0.3))continue;let best=NaN,bd=9
  for(let a=0;a<17;a++){const r=a?(a<9?1.5:3.5):0,X=x+r*Math.cos(a*Math.PI/4),Z=z+r*Math.sin(a*Math.PI/4);const D=W._decksAt(X,Z,u,0,true);let y=D.deck&&D.deck.rail?D.top:NaN;const p=P._platformY(X,Z,u);if(p>y||!(y===y))y=p;if(y>f+2&&y<u-1&&r<bd){best=y;bd=r;}}
  if(best===best){bad++;ex.push([+x.toFixed(1),+z.toFixed(1),+f.toFixed(1),+u.toFixed(1),+best.toFixed(1),bd]);}}
 if(bad)mods.push({id:(t.key||t.id||t.name||'')+'#'+i,box:[...t.bld.slice(i*(t.bld.length/t.cv.length),i*(t.bld.length/t.cv.length)+5)].map(v=>Math.round(v)),kind:C.kind,mode:R.mode,up:C.up,plan:!!C.plan,n,bad,ex:ex.slice(0,12)});}}
return mods;})()
,wade:
(()=>{const G=window.__tw,P=G.plateau,W=G.world,p0=G.player.position||G.player.pos,R=330,S=[],H=new Map(),key=(x,z)=>Math.floor(x)*65536+Math.floor(z)
for(const c of W.cells.values()){if(c.x0>p0.x+R||c.x1<p0.x-R||c.z0>p0.z+R||c.z1<p0.z-R)continue;for(const d of c.decks){if(!d.path||!d.pts||d.under||d.low)continue;for(let k=0;k+3<d.pts.length;k+=2){const ax=d.pts[k],az=d.pts[k+1],dx=d.pts[k+2]-ax,dz=d.pts[k+3]-az,l=Math.hypot(dx,dz),n=Math.floor(l/1);for(let q=0;q<n;q++){const f=(q+0.5)/n,s={x:ax+dx*f,z:az+dz*f,y:d.ey[k>>1]+(d.ey[(k>>1)+1]-d.ey[k>>1])*f,st:d.stair?1:0,up:9};S.push(s);const h=key(s.x,s.z);let a=H.get(h);if(!a)H.set(h,a=[]);a.push(s);}}}}
for(const t of P._shown){const M=t.meshes.concat(t.liner?[t.liner]:[]);for(const m of M){if(!m||!m.geometry)continue;m.updateWorldMatrix(true,false);const e=m.matrixWorld.elements,A=m.geometry.attributes.position.array,I=m.geometry.index&&m.geometry.index.array,gd=m.geometry.drawRange,n0=I?I.length:A.length/3,n=Math.min(n0,gd.start+gd.count)
 for(let k=gd.start;k+2<n;k+=3){const a=(I?I[k]:k)*3,b=(I?I[k+1]:k+1)*3,c=(I?I[k+2]:k+2)*3;const ax=A[a]+e[12],az=A[a+2]+e[14],bx=A[b]+e[12],bz=A[b+2]+e[14],cx=A[c]+e[12],cz=A[c+2]+e[14];const D=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);if(!(D>1e-4))continue;const x0=Math.floor(Math.min(ax,bx,cx)),x1=Math.floor(Math.max(ax,bx,cx)),z0=Math.floor(Math.min(az,bz,cz)),z1=Math.floor(Math.max(az,bz,cz));if((x1-x0)*(z1-z0)>90000)continue
  for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){const L=H.get(i*65536+j);if(!L)continue;for(const s of L){const u=((s.x-ax)*(cz-az)-(s.z-az)*(cx-ax))/-D,v=((bx-ax)*(s.z-az)-(bz-az)*(s.x-ax))/-D;if(u<0||v<0||u+v>1)continue;const y=A[a+1]*(1-u-v)+A[b+1]*u+A[c+1]*v+e[13]-s.y;if(y>0.2&&y<1.5&&y<s.up)s.up=y;}}}}}
const bad=S.filter(s=>s.up<2),g=[];for(const s of bad){let q=g.find(q=>Math.hypot(q.x-s.x,q.z-s.z)<20&&q.st===s.st);if(!q)g.push(q={x:s.x,z:s.z,y:s.y,st:s.st,n:0,m:0});q.n++;q.m+=s.up;}
return {n:S.length,bad:bad.length,places:g.sort((a,b)=>b.n-a.n).slice(0,15).map(q=>[+q.x.toFixed(1),+q.z.toFixed(1),+q.y.toFixed(1),q.st,q.n,+(q.m/q.n).toFixed(2)])};})()
})
