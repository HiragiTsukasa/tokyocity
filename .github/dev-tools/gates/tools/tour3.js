const http=require('http'),fs=require('fs'),path=require('path');const {chromium,devices}=require('playwright');
const ROOT='/home/user/tokyocity';const prefix=process.argv[2];const names=process.argv.slice(3);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,p);fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end('nf');return;}s.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});s.end(d);});}).listen(0,async()=>{
 const port=srv.address().port;
 const b=await chromium.launch({proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1,localhost'}:undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1});const pg=await ctx.newPage();
 pg.on('console',m=>{const t=m.text();if(!/GPU stall/.test(t))console.log('[console.'+m.type()+']',t.slice(0,400));});pg.on('pageerror',e=>console.log('[pageerror]',e.message,(e.stack||'').split('\n').slice(0,4).join(' | ')));
 const w=ms=>pg.waitForTimeout(ms);
 await pg.goto('http://127.0.0.1:'+port+'/index.html?nosave=1&autostart=1');for(let i=0;i<40;i++){await w(1000);if(await pg.evaluate("!!(window.__tw&&__tw.ui&&__tw.ui.started)"))break;}await w(1500);
 for(const n of names){
  console.log(n,await pg.evaluate(`(async()=>{const G=__tw;const s=G.rail.stations.find(s=>s.name==='${n}');const t0=performance.now();const ok=await G.ui.travel({x:s.x,z:s.z,station:s},{});return JSON.stringify({ok,ms:Math.round(performance.now()-t0),d:Math.round(Math.hypot(G.player.pos.x-s.x,G.player.pos.z-s.z)),board:G.ui.nearStation&&G.ui.nearStation.name})})()`));
  await w(2500);await pg.screenshot({path:prefix+'_'+n+'.png'});
 }
 await b.close();srv.close();});
