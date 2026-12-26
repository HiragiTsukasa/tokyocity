// walks against every retaining wall near a place from both sides with the real step of the player. cross.js name:lat,lon …
const G=require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async()=>{const H=await G.start({mobile:false,dpr:1});let first=true;
for(const a of process.argv.slice(2)){const [n,ll]=a.split(':'),[lat,lon]=ll.split(',');
 if(first){await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=${lat}&lon=${lon}`,400000);first=false;}
 else await H.page.evaluate(async([lat,lon])=>{const G=window.__tw,geo=await window.__gate_geo(),w=geo.lonLatToWorld(+lon,+lat);G.player.teleport(w.x,w.z,0,G.world.floorY(w.x,w.z)+.1);},[lat,lon]);
 await H.settle(240000,6);
 for(const off of [false,true]){const r=await H.page.evaluate((off)=>{const G=window.__tw,w=G.world,P=G.player,o={off,walls:0,m:0,tried:0,up:0,down:0,wedged:0,free:0,ex:[],wx:[]};
  if(off)w._fencePush=()=>null;for(const c of w.cells.values())for(const f of c.barriers){if(!f.top)continue;o.walls++;const p=f.pts;for(let k=0;k+3<p.length;k+=2){const ax=p[k],az=p[k+1],ex=p[k+2]-ax,ez=p[k+3]-az,l=Math.hypot(ex,ez);o.m+=l;if(l<1)continue;const j=k/2,ft=(f.y[j]+f.y[j+1])/2,hd=(f.top[j]+f.top[j+1])/2;if(hd-ft<.8)continue;const mx=ax+ex/2,mz=az+ez/2,nx=-ez/l,nz=ex/l;
   for(const s of [1,-1]){const D=f.run+1.2;let x=mx+nx*D*s,z=mz+nz*D*s,y=w.floorY(x,z);if(!P._worldReady(x,z)||!P._worldReady(x-nx*2*D*s,z-nz*2*D*s)){o.far=(o.far||0)+1;continue;}const c0=w.collide(x,z,.35,y);if(Math.hypot(c0.x-x,c0.z-z)>.02)continue;const y0=y;if(Math.abs(y0-(s>0?ft:hd))>.7)continue;o.tried++;let crossed=false;for(let d=-2;d<=2;d++){x=mx+nx*D*s;z=mz+nz*D*s;y=y0;const an=d*.35,dx=(-nx*Math.cos(an)-nz*Math.sin(an))*s,dz=(-nz*Math.cos(an)+nx*Math.sin(an))*s;let big=0;for(let q=0;q<14;q++){const h=P._hop(x,z,dx*.2,dz*.2,y);if(!h)break;const ny=w.floorY(h.x,h.z,y);big=Math.max(big,Math.abs(ny-y));x=h.x;z=h.z;y=ny;}const side=((x-mx)*nx+(z-mz)*nz)*s;if(side<-.3&&big>.6)crossed=true;}
    if(crossed){s>0?o.up++:o.down++;if(o.ex.length<6)o.ex.push([mx.toFixed(1),mz.toFixed(1),s,(hd-ft).toFixed(1),l.toFixed(1)]);}
    if(!P._canLeave(mx+nx*D*s,mz+nz*D*s,y0,3,0)){o.wedged++;if(o.wx.length<4)o.wx.push([(mx+nx*D*s).toFixed(1),(mz+nz*D*s).toFixed(1),s]);}}}}delete w._fencePush;return o;},off);
 console.log(n,JSON.stringify(r));}}
console.log('errors',H.errs().length);await H.close();process.exit(0);})().catch(e=>{console.log('FAILED',e.stack.slice(0,600));process.exit(1);});
