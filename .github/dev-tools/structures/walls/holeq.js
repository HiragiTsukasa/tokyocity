// what is open in the ground at a hole: holeq.js x z tag → picture from above + the openings of the cell near by
const G=require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');const [x,z,tag]=[+process.argv[2],+process.argv[3],process.argv[4]];
(async()=>{const H=await G.start({mobile:false,dpr:1});await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lite=0&x=${x}&z=${z}&lat=35.6895&lon=139.70`,400000);
 await H.page.evaluate(([x,z])=>{const G=window.__tw;G.player.teleport(x+12,z+12,0,G.world.floorY(x+12,z+12)+.1);},[x,z]);await H.settle(200000,3);
 const r=await H.page.evaluate(async([x,z])=>{const G=window.__tw,W=G.world;G.followCam.update=()=>{};if(G.player.model)G.player.model.visible=false;const c=W._cellAt(x,z);const y=W.terrainY(x,z);G.camera.position.set(x+3,y+24,z+10);G.camera.lookAt(x,y,z);G.camera.updateMatrixWorld(true);await new Promise(r=>setTimeout(r,1200));
  const out={y,keys:Object.keys(c).filter(k=>c[k]&&typeof c[k]==='object'),floor:W.floorY(x,z,y+1),low:W.floorY(x,z,y-6)};
  const near=(p,st=2)=>{let b=1e9;for(let i=0;i+1<p.length;i+=st)b=Math.min(b,Math.hypot(p[i]-x,p[i+1]-z));return b;};
  out.patch=(c.patches||[]).filter(p=>p.ring&&near(p.ring)<15).map(p=>({y:p.y,n:p.ring.length/2,k:p.kind}));out.decks=(c.decks||[]).filter(d=>d.pts&&near(d.pts)<15).map(d=>({y:d.ey&&[Math.min(...d.ey),Math.max(...d.ey)],rail:d.rail,path:d.path,l:d.l,r:d.r}));
  return out;},[x,z]);console.log(JSON.stringify(r));await H.shot(`../shots/hole_${tag}.png`);await H.close();process.exit(0);})().catch(e=>{console.log(e.stack);process.exit(1);});
