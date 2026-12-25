// node seq_player.js <out> <query> <evalJs> <n> <intervalMs> [--mobile]
const http=require('http'),fs=require('fs'),path=require('path');const {chromium,devices}=require('playwright');
const ROOT='/home/user/tokyocity';const [out,query,ev,n,iv]=process.argv.slice(2);const mobile=process.argv.includes('--mobile');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,p);fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end('nf');return;}s.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});s.end(d);});}).listen(0,async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext(mobile?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:640,height:640},deviceScaleFactor:1});
 const pg=await ctx.newPage();pg.on('console',m=>{const t=m.text();if(!/ReadPixels/.test(t))console.log('[console.'+m.type()+']',t.slice(0,300));});pg.on('pageerror',e=>console.log('[pageerror]',e.message,e.stack));
 await pg.goto('http://127.0.0.1:'+srv.address().port+'/_dev_player.html?'+query);await pg.waitForTimeout(1500);
 if(ev&&ev!=='-')console.log('[eval]',JSON.stringify(await pg.evaluate(ev)));
 for(let i=0;i<+n;i++){await pg.waitForTimeout(+iv);await pg.screenshot({path:out+'_'+i+'.png'});}
 console.log('[state]',JSON.stringify(await pg.evaluate("(()=>{const p=__tw.player;return {x:p.pos.x,z:p.pos.z,h:p.heading,sp:p.speed,yaw:__tw.followCam.yaw}})()")));
 await b.close();srv.close();});
