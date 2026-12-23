// usage: node stat.js <outPrefix> <query> <waitMs> [--root dir] [--eval js]
const http=require('http'),fs=require('fs'),path=require('path');const {chromium,devices}=require('playwright');
const args=process.argv.slice(2);const ri=args.indexOf('--root');const ROOT=ri>=0?args[ri+1]:'/home/user/tokyocity';
const out=args[0],query=args[1]||'',wait=+args[2]||40000;const ei=args.indexOf('--eval');const ev=ei>=0?args[ei+1]:null;const mobile=args.includes('--mobile');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const STAT=`(()=>{const G=window.__tw,i=G.renderer.info;const w=G.world;let b=0,rd=0;for(const c of w.cells.values()){b+=c.buildings.length;rd+=c.roads.length;}
 // blocked share of street centrelines
 let tot=0,blk=0;for(const c of w.cells.values())for(const r of c.roads){if(r.tunnel||r.elev||r.bridge||['motorway','rail','transit','path','service'].includes(r.cls))continue;const p=r.pts;for(let k=0;k<p.length-2;k+=2){const L=Math.hypot(p[k+2]-p[k],p[k+3]-p[k+1]);const m=Math.max(1,Math.round(L/2));for(let q=0;q<m;q++){const x=p[k]+(p[k+2]-p[k])*(q+.5)/m,z=p[k+1]+(p[k+3]-p[k+1])*(q+.5)/m;tot++;if(w.isBlocked(x,z,0.5))blk++;}}}
 return {calls:i.render.calls,tris:i.render.triangles,geos:i.memory.geometries,tex:i.memory.textures,cells:w.cells.size,bld:b,roads:rd,pos:[+G.player.pos.x.toFixed(1),+G.player.pos.z.toFixed(1)],place:(document.querySelector('#place')||{}).textContent,cl:[tot,blk],paused:G.paused};})()`;
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
 fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end('nf');return;}s.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});s.end(d);});}).listen(0,async()=>{
 const port=srv.address().port;
 const b=await chromium.launch({proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1,localhost'}:undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext(mobile?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1280,height:720},deviceScaleFactor:1});
 const pg=await ctx.newPage();pg.on('console',m=>{const t=m.text();if(m.type()==='error'||m.type()==='warning')console.log('[console.'+m.type()+']',t.slice(0,400));});pg.on('pageerror',e=>console.log('[pageerror]',e.message,(e.stack||'').split('\n').slice(0,4).join(' | ')));
 await pg.goto('http://127.0.0.1:'+port+'/index.html'+(query?'?'+query:''));await pg.waitForTimeout(wait);
 try{console.log('[stat]',JSON.stringify(await pg.evaluate(STAT)));}catch(e){console.log('[stat error]',e.message);}
 await pg.screenshot({path:out+'.png'});
 if(ev){try{const r=await pg.evaluate(ev);console.log('[eval]',JSON.stringify(r));}catch(e){console.log('[eval error]',e.message);}await pg.waitForTimeout(2500);await pg.screenshot({path:out+'_2.png'});try{console.log('[stat2]',JSON.stringify(await pg.evaluate(STAT)));}catch(e){}}
 await b.close();srv.close();});
