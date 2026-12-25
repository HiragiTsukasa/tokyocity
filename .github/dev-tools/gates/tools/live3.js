const {chromium,devices}=require('playwright');(async()=>{
const b=await chromium.launch({proxy:{server:process.env.HTTPS_PROXY},args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1});const pg=await ctx.newPage();
pg.on('console',m=>{if(m.type()=='error')console.log('[err]',m.text().slice(0,300))});pg.on('pageerror',e=>console.log('[pageerror]',e.message));
pg.on('response',r=>{if(r.status()>=400)console.log('[http]',r.status(),r.url().slice(0,120))});
await pg.goto('https://laxiel.com/tokyo-walk/?nosave=1');await pg.waitForTimeout(6000);await pg.screenshot({path:'../shots/live_title.png'});
await pg.tap('#btn-start');
await pg.waitForFunction(()=>window.__tw&&window.__tw.world&&window.__tw.player&&window.__tw.world.isReadyAt(window.__tw.player.pos.x,window.__tw.player.pos.z)&&!window.__tw.paused,null,{timeout:120000});
await pg.waitForTimeout(30000);
const p0=await pg.evaluate(()=>({...window.__tw.player.pos}));
const c=await ctx.newCDPSession(pg);const T=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
await T('touchStart',[{x:90,y:540,id:1}]);for(let i=1;i<=8;i++){await T('touchMove',[{x:90,y:540-i*7,id:1}]);await pg.waitForTimeout(60);}
await pg.waitForTimeout(12000);
const p1=await pg.evaluate(()=>({...window.__tw.player.pos,place:document.querySelector('#hud,body').innerText.slice(0,80).replace(/\n/g,' '),calls:window.__tw.renderer.info.render.calls,cells:window.__tw.world.cells.size}));
await pg.screenshot({path:'../shots/live_walk.png'});await T('touchEnd',[]);
console.log('moved',Math.hypot(p1.x-p0.x,p1.z-p0.z).toFixed(1),'m',JSON.stringify(p1));await b.close();})();
