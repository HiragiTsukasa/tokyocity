const G=require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async()=>{const H=await G.start({mobile:false,dpr:1});await H.boot('autostart=1&nosave=1&q=mid&plateau=0&lite=0&lat=35.6578&lon=139.6968',400000);await H.settle(200000,6);
console.log(JSON.stringify(await H.page.evaluate(()=>{const w=window.__tw.world;let b=0,t=0,near=0,c=0;for(const x of w.cells.values()){c++;for(const f of x.barriers||[]){b++;if(f.top)t++;}for(const m of x.meshes||[])if(m.userData&&m.userData.near)near++;}return {cells:c,b,t,near};})),'errors',H.errs().length);await H.close();process.exit(0);})();
