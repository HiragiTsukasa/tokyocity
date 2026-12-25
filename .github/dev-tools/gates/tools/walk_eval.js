(()=>{const G=window.__tw,w=G.world;const res={roads:0,stuck:0,list:[]};
const MX=111319.49*Math.cos(35.6812*Math.PI/180)*G.config.WORLD_SCALE,MZ=110946*G.config.WORLD_SCALE;
for(const c of w.cells.values())for(const r of c.roads){if(r.tunnel||r.elev||r.bridge||!['minor','tertiary','secondary','primary','trunk'].includes(r.cls))continue;
 const p=r.pts,n=p.length>>1;if(r.len<6)continue;res.roads++;
 let x=p[0],z=p[1];const s0=w.collide(x,z,0.35);x=s0.x;z=s0.z;let ok=true;
 for(let i=1;i<n&&ok;i++){const tx=p[i*2],tz=p[i*2+1];let stall=0,best=Math.hypot(tx-x,tz-z),guard=0;
  while(best>0.9&&guard++<4000){const d=Math.hypot(tx-x,tz-z);const q=w.collide(x+(tx-x)/d*0.3,z+(tz-z)/d*0.3,0.35);x=q.x;z=q.z;const nd=Math.hypot(tx-x,tz-z);if(nd<best-0.02){best=nd;stall=0;}else if(++stall>60){ok=false;break;}}}
 if(!ok){res.stuck++;if(res.list.length<12)res.list.push([+(139.7671+x/MX).toFixed(5),+(35.6812-z/MZ).toFixed(5),r.cls,+r.len.toFixed(0)]);}}
return res;})()
