const { startNet } = require('./net.js'), { chromium, devices } = require('playwright'), fs = require('fs');
(async()=>{ const N=await startNet({root:'/tmp/claude-0/s/543019230490/scratchpad/perfab/pub',kbps:50000,rtt:40});
for(const extra of [[],['--enable-gpu-compositing','--enable-gpu-rasterization','--ignore-gpu-blocklist'],['--disable-gpu-compositing']]){
const br=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-proxy-server','--ignore-certificate-errors-spki-list='+fs.readFileSync('spki.txt','utf8').trim(),...extra]});
const c=await br.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),p=await c.newPage(),cdp=await c.newCDPSession(p);
await p.goto(N.base+'?autostart=1&nosave=1&q=mid');await p.waitForFunction(()=>window.__tw&&__tw.ui&&__tw.ui.started,null,{timeout:60000});await p.waitForTimeout(8000);
await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await br.startTracing(p,{path:'t.json',categories:['toplevel','devtools.timeline','disabled-by-default-devtools.timeline','v8','gpu','cc','blink']});await p.waitForTimeout(3000);await br.stopTracing();
const ev=JSON.parse(fs.readFileSync('t.json')).traceEvents,nm={};for(const e of ev)if(e.name==='thread_name')nm[e.pid+'/'+e.tid]=e.args.name;const cnt={};for(const e of ev)if(e.name==='FireAnimationFrame'){const k=e.pid+'/'+e.tid;cnt[k]=(cnt[k]||0)+1;}const m=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];const E=ev.filter(e=>e.pid+'/'+e.tid===m&&e.ph==='X'),s={};for(const e of E){const o=s[e.name]||(s[e.name]=[0,0,0]);o[0]++;o[1]+=e.dur/1000;o[2]+=(e.tdur||0)/1000;}
console.log(extra.join(' ')||'as is','frames',cnt[m]);for(const [k,v] of Object.entries(s).sort((a,b)=>b[1][1]-a[1][1]).slice(0,16))console.log('  ',k.slice(0,60),v[0],Math.round(v[1]),Math.round(v[2]));await br.close();}
N.close();process.exit(0);})();
