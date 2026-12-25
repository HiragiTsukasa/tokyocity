const http=require('http'),fs=require('fs'),path=require('path');const {chromium,devices}=require('playwright');
const ROOT='/home/user/tokyocity';const prefix=process.argv[2];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,p);fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end('nf');return;}s.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});s.end(d);});}).listen(0,async()=>{
 const port=srv.address().port;
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1});const pg=await ctx.newPage();
 pg.on('console',m=>{const t=m.text();if(!/GPU stall/.test(t))console.log('[console.'+m.type()+']',t.slice(0,400));});pg.on('pageerror',e=>console.log('[pageerror]',e.message,(e.stack||'').split('\n').slice(0,4).join(' | ')));
 const shot=async n=>{await pg.screenshot({path:prefix+'_'+n+'.png'});console.log('saved',n);};const w=ms=>pg.waitForTimeout(ms);
 const U='http://127.0.0.1:'+port+'/_dev_ui.html';
 await pg.goto(U+'?stubfail=1&nosave=1');await w(3000);await shot('loading');
 await pg.evaluate("document.querySelector('#btn-start').click()");await w(1500);await shot('booterr');
 await pg.evaluate("document.querySelector('#btn-error-retry').click()");await w(4000);await shot('afterretry');
 console.log(await pg.evaluate("JSON.stringify([__tw.paused,__tw.ui.started])"));
 await pg.goto(U);await w(3000);await pg.evaluate("document.querySelector('#btn-start').click()");await w(3000);
 await pg.evaluate("__tw.player.teleport(300,200,1)");await w(6000);
 console.log(await pg.evaluate("localStorage.getItem('tokyo-walk-v1')"));
 await pg.goto(U);await w(3500);await shot('title_continue');
 await pg.evaluate("document.querySelector('#btn-continue').click()");await w(3500);await shot('continued');
 console.log(await pg.evaluate("JSON.stringify(__tw.player.pos)"));
 // travel via fast travel + filter
 await pg.evaluate("__tw.save.visitStation('shinjuku');__tw.ui._setQuality('low');__tw.ui.openMenu('travel');document.getElementById('travel-filter').value='shinj';__tw.ui._renderTravel()");await w(500);await shot('filter');
 await pg.evaluate("document.querySelector('.tst').click()");await w(300);await shot('fading');await w(4000);await shot('traveled');
 console.log(await pg.evaluate("JSON.stringify([__tw.player.pos,__tw.paused])"));
 await b.close();srv.close();});
