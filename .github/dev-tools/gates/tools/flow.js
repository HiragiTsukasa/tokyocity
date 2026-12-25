const http=require('http'),fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const ROOT='/home/user/tokyocity';const out='../shots/flow';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
 fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end('nf');return;}s.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});s.end(d);});}).listen(0,async()=>{
 const port=srv.address().port;
 const b=await chromium.launch({proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1,localhost'}:undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext({viewport:{width:960,height:540},deviceScaleFactor:1});
 const pg=await ctx.newPage();pg.on('console',m=>{const t=m.text();if((m.type()==='error'||m.type()==='warning')&&!/GPU stall/.test(t))console.log('[console.'+m.type()+']',t.slice(0,400));});pg.on('pageerror',e=>console.log('[pageerror]',e.message,(e.stack||'').split('\n').slice(0,4).join(' | ')));
 const S=()=>pg.evaluate(()=>{const G=window.__tw,p=G.player.pos;return {x:+p.x.toFixed(1),z:+p.z.toFixed(1),t:+G.time.toFixed(1),blocked:G.world.isBlocked(p.x,p.z,0.25),ward:document.querySelector('#place-ward').textContent,town:document.querySelector('#place-town').textContent,hint:document.querySelector('#station-hint').textContent.trim(),calls:G.renderer.info.render.calls,tris:G.renderer.info.render.triangles,paused:G.paused};});
 await pg.goto('http://127.0.0.1:'+port+'/index.html?autostart=1&nosave=1&q=mid');await pg.waitForTimeout(40000);
 console.log('boot',JSON.stringify(await S()));
 console.log('dist',JSON.stringify(await pg.evaluate(()=>{const r=window.__tw.rail,a=r.byId('tokyo'),d=(id)=>{const b=r.byId(id);return b?+Math.hypot(a.x-b.x,a.z-b.z).toFixed(0):null;};return {yurakucho:d('yurakucho'),shinjuku:d('shinjuku'),kanda:d('kanda'),ids:r.stations.filter(s=>/有楽町|新宿$/.test(s.name)).map(s=>s.id)};})));
 await pg.screenshot({path:out+'_0.png'});
 // run forward with the keyboard
 const s0=await S();let path2=0,last=s0;
 await pg.mouse.click(480,270);
 await pg.keyboard.down('Shift');await pg.keyboard.down('KeyW');
 for(let i=0;i<40;i++){await pg.waitForTimeout(3000);const s=await S();path2+=Math.hypot(s.x-last.x,s.z-last.z);last=s;if(s.blocked)console.log('BLOCKED at',JSON.stringify(s));if(path2>320)break;
   if(i%4===3){ // turn the camera a little if we are pushing against a wall
     }}
 await pg.keyboard.up('KeyW');await pg.keyboard.up('Shift');
 const s1=await S();console.log('run',JSON.stringify({from:s0,to:s1,path:+path2.toFixed(1),gameSeconds:+(s1.t-s0.t).toFixed(1),speed:+(path2/(s1.t-s0.t)).toFixed(2)}));
 await pg.screenshot({path:out+'_1.png'});
 // train ride Tokyo -> Shinjuku on the Chuo line
 const ride=await pg.evaluate(async()=>{const G=window.__tw,r=G.rail;const a=r.byId('tokyo'),bb=r.byId('shinjuku');const line=r.lines.find(l=>l.stations.includes('tokyo')&&l.stations.includes('shinjuku')&&/中央/.test(l.name));
   const t0=performance.now();await G.ui._ride(line,line.stations.indexOf('tokyo'),line.stations.indexOf('shinjuku'));const p=G.player.pos;
   return {line:line.name,ms:Math.round(performance.now()-t0),d:+Math.hypot(p.x-bb.x,p.z-bb.z).toFixed(1),blocked:G.world.isBlocked(p.x,p.z,0.4),gy:G.world.groundY(p.x,p.z)};});
 console.log('ride',JSON.stringify(ride));await pg.waitForTimeout(6000);console.log('after ride',JSON.stringify(await S()));await pg.screenshot({path:out+'_2.png'});
 // can we walk away from the arrival spot?
 const m=await pg.evaluate(()=>{const G=window.__tw,w=G.world,p=G.player.pos;let best=0;for(let a=0;a<16;a++){let x=p.x,z=p.z;const dx=Math.cos(a*Math.PI/8),dz=Math.sin(a*Math.PI/8);for(let i=0;i<300;i++){const q=w.collide(x+dx*0.3,z+dz*0.3,0.35);x=q.x;z=q.z;}best=Math.max(best,Math.hypot(x-p.x,z-p.z));}return +best.toFixed(1);});
 console.log('free walk reach from arrival (90 m attempted):',m);
 for(const id of ['shibuya','ueno','ikebukuro']){
  const ft=await pg.evaluate(async(id)=>{const G=window.__tw,st=G.rail.byId(id);const ok=await G.ui.travel({x:st.x,z:st.z,station:st},{});const p=G.player.pos,w=G.world;let best=0;for(let a=0;a<16;a++){let x=p.x,z=p.z;const dx=Math.cos(a*Math.PI/8),dz=Math.sin(a*Math.PI/8);for(let i=0;i<300;i++){const q=w.collide(x+dx*0.3,z+dz*0.3,0.35);x=q.x;z=q.z;}best=Math.max(best,Math.hypot(x-p.x,z-p.z));}
    return {id,ok,d:+Math.hypot(p.x-st.x,p.z-st.z).toFixed(1),blocked:w.isBlocked(p.x,p.z,0.4),reach:+best.toFixed(1)};},id);
  console.log('fast travel',JSON.stringify(ft));await pg.waitForTimeout(7000);console.log(' ',JSON.stringify(await S()));await pg.screenshot({path:out+'_ft_'+id+'.png'});
 }
 await b.close();srv.close();});
