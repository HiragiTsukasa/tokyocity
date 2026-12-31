// known-answer test: throttling of page and workers, longtask, thread clock, rAF recorder, per-thread /proc
const {chromium,devices}=require('playwright'),fs=require('fs'),http=require('http');
(async()=>{const srv=http.createServer((q,r)=>{if(q.url.includes('w.js')){r.writeHead(200,{'content-type':'text/javascript'});r.end("onmessage=e=>{const t=performance.now();let x=0;const N=e.data;for(let i=0;i<N;i++)x+=Math.sqrt(i);postMessage([performance.now()-t,x])}");}else{r.writeHead(200,{'content-type':'text/html'});r.end('<body>x');}}).listen(0,'127.0.0.1');await new Promise(r=>setTimeout(r,200));
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-proxy-server']});console.log('chromium',b.version());
for(const rate of [1,4]){const c=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),p=await c.newPage();
await p.addInitScript(()=>{window.lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())lt.push(Math.round(e.duration));}).observe({type:'longtask',buffered:true});});
const cdp=await c.newCDPSession(p);await p.goto('http://127.0.0.1:'+srv.address().port+'/');await cdp.send('Emulation.setCPUThrottlingRate',{rate});await cdp.send('Performance.enable',{timeDomain:'threadTicks'});
const M=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value])).TaskDuration;
const r=await p.evaluate(async()=>{const o={};const N=5e7;const loop=()=>{const t=performance.now();let x=0;for(let i=0;i<N;i++)x+=Math.sqrt(i);window.sink=x;return performance.now()-t;};loop();o.pageLoop=[loop(),loop(),loop()].map(Math.round);
const w=new Worker('w.js');const ask=()=>new Promise(r=>{w.onmessage=e=>r(Math.round(e.data[0]));w.postMessage(N);});await ask();o.workerLoop=[await ask(),await ask(),await ask()];return o;});
const m0=await M();
const l=await p.evaluate(async()=>{lt.length=0;const z=ms=>new Promise(r=>setTimeout(r,ms));for(const ms of [30,60,120,250,500]){await z(150);const t=performance.now();while(performance.now()-t<ms);}await z(300);return lt.slice();});
const m1=await M();console.log('rate',rate,JSON.stringify(r),'busy 30,60,120,250,500 (sum 960) -> longtasks',l.join(),'| TaskDuration(thread) ms',Math.round((m1-m0)*1000));await c.close();}
await b.close();srv.close();process.exit(0);})();
