// posts of opened models whose foot lies more than 2 m below a rail deck / platform within R m, and which rise above it
(()=>{const G=window.__tw,P=G.plateau,W=G.world,out=[],mods=[];
const px=window.__AT?window.__AT[0]:G.player.position?G.player.position.x:0;
for(const t of P._shown){if(!t.cut)continue;for(const [i,C] of t.cut){const R=C.roof;if(!R||!R.foot)continue;const o=i*7;let bad=0;const ex=[];
 const n=R.foot.length;for(let k=0;k<n;k++){const x=R.posts[k*2]+t.ox,z=R.posts[k*2+1]+t.oz,f=R.foot[k],u=R.top[k];if(!(u-f>0.3))continue;let best=NaN,bd=9;
  for(let a=0;a<17;a++){const r=a?(a<9?1.5:3.5):0,X=x+r*Math.cos(a*Math.PI/4),Z=z+r*Math.sin(a*Math.PI/4);const D=W._decksAt(X,Z,u,0,true);let y=D.deck&&D.deck.rail?D.top:NaN;const p=P._platformY(X,Z,u);if(p>y||!(y===y))y=p;if(y>f+2&&y<u-1&&r<bd){best=y;bd=r;}}
  if(best===best){bad++;ex.push([+x.toFixed(1),+z.toFixed(1),+f.toFixed(1),+u.toFixed(1),+best.toFixed(1),bd]);}}
 if(bad)mods.push({id:(t.key||t.id||t.name||'')+'#'+i,box:[...t.bld.slice(i*(t.bld.length/t.cv.length),i*(t.bld.length/t.cv.length)+5)].map(v=>Math.round(v)),kind:C.kind,mode:R.mode,up:C.up,plan:!!C.plan,n,bad,ex:ex.slice(0,12)});}}
return mods;})()
