// boots.js <out.ndjson> name:lat:lon[:m],… : boots, settles, counts errors/warnings/failed requests, draw calls, triangles; one picture each. ROOT
const L=require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js'),G=L.G,fs=require('fs');
(async()=>{for(const e of process.argv[3].split(',')){const[n,la,lo,m]=e.split(':');let H;try{H=await G.start(m?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:960,height:600}});
let warn=0,fail=0;H.page.on('console',c=>{if(c.type()==='warning'&&!/GL Driver|GPU stall|swiftshader/i.test(c.text())){warn++;console.log('W',c.text().slice(0,150));}});H.page.on('requestfailed',r=>{fail++;console.log('F',r.url().slice(0,120));});
await H.boot(`autostart=1&nosave=1&q=${m?'low':'mid'}&plateau=1&lite=${m?1:0}&lat=${la}&lon=${lo}`,230000);await H.settle(200000,4);await H.page.waitForTimeout(3000);
const r=await H.page.evaluate(()=>{const G=window.__tw;return{calls:G.renderer.info.render.calls,tris:G.renderer.info.render.triangles,cells:G.world.cells.size}});await H.shot(`${__dirname}/v/b_${n}${m?'_m':''}.png`);
const o={n,m:!!m,...r,err:H.errs().length,warn,fail};console.log(JSON.stringify(o),H.errs().slice(0,3));fs.appendFileSync(process.argv[2],JSON.stringify(o)+'\n');}catch(x){console.log(n,'FAILED',x.stack.slice(0,300));}if(H)await H.close();}process.exit(0);})();
