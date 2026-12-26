// walks 山王隧道 along its line in both directions with the player's step rules: floor and collision
const G=require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async()=>{const H=await G.start({mobile:false,dpr:1});await H.boot('autostart=1&nosave=1&q=mid&lat=35.6282&lon=139.42394',400000);await H.settle(240000,6);
console.log(JSON.stringify(await H.page.evaluate(()=>{const G=window.__tw,w=G.world,o={ways:[],walk:[]};
 for(const c of w.cells.values())for(const r of (c.roads||(c.tw&&c.tw.roads)||[]))if(r.name==='山王隧道')o.ways.push([!!r.tunnel,r.kind,!!r.pr,r.pts.length/2,Math.round(r.pts[0]),Math.round(r.pts[1]),Math.round(r.pts[r.pts.length-2]),Math.round(r.pts[r.pts.length-1])]);
 const L=[[-31062,5905],[-31069,5880],[-31103,5780],[-31112,5755]];
 for(const P of [L,[...L].reverse()]){let y=w.terrainY(P[0][0],P[0][1]);const t=[];for(let i=0;i<3;i++){const a=P[i],b=P[i+1],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3);for(let k=0;k<n;k++){const x=a[0]+(b[0]-a[0])*k/n,z=a[1]+(b[1]-a[1])*k/n;y=w.floorY(x,z,y);const c=w.collide(x,z,.35,y);t.push([+y.toFixed(1),+w.terrainY(x,z).toFixed(1),+Math.hypot(c.x-x,c.z-z).toFixed(1)].join('/'));}}o.walk.push(t.join(' '));}
 return o;})));await H.close();process.exit(0);})().catch(e=>{console.log(e.stack.slice(0,600));process.exit(1)});
