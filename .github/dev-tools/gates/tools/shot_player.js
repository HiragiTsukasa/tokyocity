// usage: node shot.js <outPrefix> [urlQuery] [waitMs] [--mobile] [--eval "js"]
// Serves /home/user/tokyocity on a random port, opens index.html in headless Chromium (through the proxy),
// prints console logs/errors, saves <outPrefix>.png. Optional --eval runs JS in page after wait and prints result; then takes 2nd screenshot <outPrefix>_2.png after 2s.
const http=require('http'),fs=require('fs'),path=require('path');const {chromium,devices}=require('playwright');
const ROOT=process.env.ROOT||'/home/user/tokyocity';const args=process.argv.slice(2);
const out=args[0]||'shot';const query=(args[1]&&!args[1].startsWith('--'))?args[1]:'';const wait=+(args[2]&&!args[2].startsWith('--')?args[2]:15000);
const mobile=args.includes('--mobile');const ei=args.indexOf('--eval');const ev=ei>=0?args[ei+1]:null;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
 fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end('nf');return;}s.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});s.end(d);});}).listen(0,async()=>{
 const port=srv.address().port;
 const b=await chromium.launch({proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1,localhost'}:undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext(mobile?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1280,height:720},deviceScaleFactor:1});
 const pg=await ctx.newPage();pg.on('console',m=>console.log('[console.'+m.type()+']',m.text().slice(0,500)));pg.on('pageerror',e=>console.log('[pageerror]',e.message,(e.stack||'').split('\n').slice(0,4).join(' | ')));
 pg.on('requestfailed',r=>console.log('[reqfailed]',r.url().slice(0,150),r.failure()&&r.failure().errorText));
 await pg.goto('http://127.0.0.1:'+port+'/_dev_player.html'+(query?'?'+query:''));await pg.waitForTimeout(wait);
 await pg.screenshot({path:out+'.png'});console.log('saved',out+'.png');
 if(ev){try{const r=await pg.evaluate(ev);console.log('[eval]',JSON.stringify(r));}catch(e){console.log('[eval error]',e.message);}await pg.waitForTimeout(2500);await pg.screenshot({path:out+'_2.png'});console.log('saved',out+'_2.png');}
 await b.close();srv.close();});
