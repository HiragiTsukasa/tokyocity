// real models: how far they are moved from their true elevation, and how high their floors stand over the drawn ground. seat.js <tag> name:lat,lon …
const G=require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'),fs=require('fs');
(async()=>{const H=await G.start({mobile:false,dpr:1});let first=true;const T={n:0,moved:0,far:0,gap:0,deep:0};
for(const a of process.argv.slice(3)){const [n,ll]=a.split(':'),[lat,lon]=ll.split(',');
 if(first){await H.boot(`autostart=1&nosave=1&q=low&plateau=1&lite=0&lat=${lat}&lon=${lon}`,400000);first=false;}
 else await H.page.evaluate(async([lat,lon])=>{const G=window.__tw,geo=await window.__gate_geo(),w=geo.lonLatToWorld(+lon,+lat);G.player.teleport(w.x,w.z,0,G.world.floorY(w.x,w.z)+.1);},[lat,lon]);
 await H.settle(240000,6);
 const r=await H.page.evaluate(()=>{const G=window.__tw,W=G.world,P=G.plateau,out={n:0,moved:0,far:0,gap:0,deep:0,known:0};const BST=P._shown.length?Math.round(P._shown[0].bld.length/(P._shown[0].seat||[1]).length):0;
  for(const t of P._shown){if(!t.seat)continue;const B=t.bld,sg=t.segs;for(let i=0;i<t.seat.length;i++){const o=i*BST;if(!B[o+9]||Math.hypot(B[o+5]-G.player.pos.x,B[o+6]-G.player.pos.z)>300)continue;const h=[];for(let k=B[o+8],e=k+B[o+9];k<e;k++){const ax=sg[k*4]+t.ox,az=sg[k*4+1]+t.oz,ex=sg[k*4+2]+t.ox-ax,ez=sg[k*4+3]+t.oz-az,l=Math.hypot(ex,ez);if(l<1)continue;for(let q=1;q<l;q+=2.5){const x=ax+ex*q/l+ez/l*.9,z=az+ez*q/l-ex/l*.9,c=W.cellAt(x,z);if(c)h.push(c.lat.heightAt(x,z));}}if(h.length<3)continue;h.sort((a,b)=>a-b);out.n++;out.known+=t.how[i]!==3;const e=Math.abs(t.seat[i]-P._trueY(t,i));if(t.how[i]===2)out.moved++;if(e>1)out.far++;if(t.seat[i]-h[h.length*.1|0]>.5)out.gap++;if(h[h.length>>1]-t.seat[i]>1.5)out.deep++;}}return out;});
 for(const k in T)T[k]+=r[k];console.log(n,JSON.stringify(r));}
console.log(process.argv[2],JSON.stringify(T),'errors',H.errs().length);await H.close();process.exit(0);})().catch(e=>{console.log('FAILED',e.stack.slice(0,500));process.exit(1);});
