// sweep.js <root> <out> <pts.json> <evalfile> [from-to]: evaluates at every place
const [root,out,pf,ef,sel]=process.argv.slice(2);process.env.ROOT=root;
const G0=require(process.env.G_JS||'../../gates/gate_tools/g.js'),fs=require('fs');
let P=JSON.parse(fs.readFileSync(pf));if(sel){const [a,b]=sel.split('-').map(Number);P=P.slice(a,b);}
const done=new Set(fs.existsSync(out)?fs.readFileSync(out,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l).n):[]);P=P.filter(p=>!done.has(p[0]));
const ev=fs.readFileSync(ef,'utf8');
(async()=>{for(let k=0;k<P.length;k+=8){const L=P.slice(k,k+8);const H=await G0.start({root,mobile:false,dpr:1});try{await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=35.68&lon=139.767`,400000);
 for(const p of L){await H.page.evaluate(p=>{const G=window.__tw;G.noRender=true;G.player.teleport(p[1],p[2],0);G.followCam.snap();},p);await H.settle(150000,4);
  for(let i=0,q=0;i<100&&q<2;i++){q=await H.page.evaluate(()=>{const p=window.__tw.plateau;return !(p._cellDirty.size+p._wallDirty.size+p._seatDirty.size+p._queue.length);})?q+1:0;await H.page.waitForTimeout(500);}
  const R=await H.page.evaluate(ev);fs.appendFileSync(out,JSON.stringify({n:p[0],x:p[1],z:p[2],R,errs:H.errs().length})+'\n');}
 }catch(e){console.log('ERR',e.message.slice(0,200));}await H.close();}console.log('DONE');process.exit(0);})();
