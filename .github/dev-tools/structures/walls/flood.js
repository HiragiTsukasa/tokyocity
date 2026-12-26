// Which places can be walked to from the streets, and can one get back? flood.js name:lat,lon … (window 150 x 150 m, nodes every 0.6 m, moves = the player's own _hop, 3 x 0.2 m)
// free: nodes one can stand on outside buildings; reached: from a carriageway; trapped: reached, but no way back to a street; closed: never reached (regions of 10 m2 and more);
// ways: points of mapped footpaths and stairs on the ground, and how many of them are not reached. WALLS=0: barriers of the retaining walls off (control)
const G=require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async()=>{const H=await G.start({mobile:false,dpr:1});let first=true;const all={free:0,reached:0,trapped:0,ways:0,wayMiss:0};
for(const a of process.argv.slice(2)){const [n,ll]=a.split(':'),[lat,lon]=ll.split(',');
 if(first){await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=${lat}&lon=${lon}`,400000);first=false;}
 else await H.page.evaluate(async([lat,lon])=>{const G=window.__tw,geo=await window.__gate_geo(),w=geo.lonLatToWorld(+lon,+lat);G.player.teleport(w.x,w.z,0,G.world.floorY(w.x,w.z)+.1);},[lat,lon]);
 await H.settle(240000,6);
 const r=await H.page.evaluate(async([lat,lon,off])=>{const G=window.__tw,w=G.world,P=G.player,geo=await window.__gate_geo(),c0=geo.lonLatToWorld(+lon,+lat),S=.6,N=250,x0=c0.x-S*N/2,z0=c0.z-S*N/2;G.paused=true;if(off){for(const c of w.cells.values())for(const f of c.barriers)if(f.top)f.__o=1;w._fencePush=()=>null;}
  const X=i=>x0+(i+.5)*S,Z=j=>z0+(j+.5)*S,Y=new Float32Array(N*N),st=new Uint8Array(N*N),D=[[1,0],[0,1],[-1,0],[0,-1]],adj=new Uint8Array(N*N);let free=0;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=X(i),z=Z(j),q=j*N+i;if(!P._worldReady(x,z))continue;const y=Y[q]=w.floorY(x,z);const c=w.collide(x,z,P.radius,y);if(Math.hypot(c.x-x,c.z-z)>.04||w.isBlocked(x,z,.1,true,y))continue;st[q]=1;free++;}
  for(let j=0;j<N;j++){for(let i=0;i<N;i++){const q=j*N+i;if(!st[q])continue;for(let d=0;d<4;d++){const a=i+D[d][0],b=j+D[d][1];if(a<0||b<0||a>=N||b>=N||!st[b*N+a])continue;let x=X(i),z=Z(j),y=Y[q],ok=true;for(let k=0;k<4;k++){const tx=X(a)-x,tz=Z(b)-z,l=Math.hypot(tx,tz);if(l<.05)break;const m=Math.min(.2,l)/l,h=P._hop(x,z,tx*m,tz*m,y);if(!h){ok=false;break;}x=h.x;z=h.z;y=w.floorY(x,z,y);}if(ok&&Math.hypot(x-X(a),z-Z(b))<.12&&Math.abs(y-Y[b*N+a])<.5)adj[q]|=1<<d;}}if(j%10===9)await new Promise(r=>setTimeout(r,0));}
  const node=(x,z)=>{const i=Math.floor((x-x0)/S),j=Math.floor((z-z0)/S);return i<0||j<0||i>=N||j>=N?-1:j*N+i;},seed=[],way=[];
  for(const c of w.cells.values())for(const R of c.roads){if(R.tunnel||R.bridge||R.elevated||R.cls==='rail'||R.cls==='transit')continue;const p=R.pts,foot=R.cls==='path';for(let k=0;k+3<p.length;k+=2){const l=Math.hypot(p[k+2]-p[k],p[k+3]-p[k+1]),m=Math.max(1,Math.ceil(l/1.5));for(let s=0;s<m;s++){const x=p[k]+(p[k+2]-p[k])*s/m,z=p[k+1]+(p[k+3]-p[k+1])*s/m,q=node(x,z);if(q>=0)(foot?way:seed).push(q);}}}
  const F=new Uint8Array(N*N),B=new Uint8Array(N*N);let Q=[];for(const q of seed)if(st[q]&&!F[q]){F[q]=B[q]=1;Q.push(q);}const S0=Q.slice(),off4=[1,N,-1,-N];
  while(Q.length){const q=Q.pop();for(let d=0;d<4;d++)if(adj[q]>>d&1){const t=q+off4[d];if(!F[t]){F[t]=1;Q.push(t);}}}
  // (one that ends where nothing goes on inside the window may be reached from outside: the rim is a way out as well)
  Q=S0;for(let i=0;i<N;i++)for(const q of [i,(N-1)*N+i,i*N,i*N+N-1])if(st[q]&&!B[q]){B[q]=1;Q.push(q);}
  while(Q.length){const q=Q.pop();for(let d=0;d<4;d++){const i=q%N-D[d][0],j=(q/N|0)-D[d][1];if(i<0||j<0||i>=N||j>=N)continue;const s=j*N+i;if(!B[s]&&(adj[s]>>d&1)){B[s]=1;Q.push(s);}}}
  let reached=0;const tr=[],cl=[];for(let q=0;q<N*N;q++){if(F[q])reached++;}
  const comp=(f)=>{const seen=new Uint8Array(N*N),L=[];for(let q=0;q<N*N;q++){if(!st[q]||seen[q]||!f(q))continue;const s=[q];seen[q]=1;let n=0,sx=0,sz=0,rim=false;while(s.length){const t=s.pop();n++;const i=t%N,j=t/N|0;sx+=i;sz+=j;if(!i||!j||i===N-1||j===N-1)rim=true;for(let d=0;d<4;d++){const a=i+D[d][0],b=j+D[d][1];if(a<0||b<0||a>=N||b>=N)continue;const u=b*N+a;if(st[u]&&!seen[u]&&f(u)&&((adj[t]>>d&1)||(adj[u]>>((d+2)%4)&1))){seen[u]=1;s.push(u);}}}L.push([+(n*S*S).toFixed(1),+X(q%N).toFixed(1),+Z(q/N|0).toFixed(1),rim]);}return L.sort((a,b)=>b[0]-a[0]);};
  const T=comp(q=>F[q]&&!B[q]),C=comp(q=>!F[q]).filter(a=>!a[3]);const uw=way.filter(q=>st[q]),miss=uw.filter(q=>!F[q]&&!C.length===false&&!F[q]);
  const ex=[];let last=-9;for(const q of miss){if(Math.abs(q-last)>3&&ex.length<6)ex.push([+X(q%N).toFixed(1),+Z(q/N|0).toFixed(1)]);last=q;}
  if(off)delete w._fencePush;G.paused=false;
  return {free:Math.round(free*S*S),reached:Math.round(reached*S*S),trappedM2:+T.reduce((a,b)=>a+b[0],0).toFixed(1),trapped:T.filter(a=>a[0]>=.7).slice(0,6),closedM2:Math.round(C.reduce((a,b)=>a+b[0],0)),closed10:C.filter(a=>a[0]>=10).length,big:C.slice(0,3),ways:uw.length,wayMiss:miss.length,ex};},[lat,lon,process.env.WALLS==='0']);
 console.log(n,JSON.stringify(r));}
console.log('errors',H.errs().length);await H.close();process.exit(0);})().catch(e=>{console.log('FAILED',e.stack.slice(0,900));process.exit(1);});
