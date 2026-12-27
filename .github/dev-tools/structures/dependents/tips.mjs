// tips.mjs <tile>: ends of low floors for people that no other low floor or stair continues: how far below the ground do they end, and which way joins there
import { world } from '/home/user/tokyocity/.github/dev-tools/structures/levels/game/w.mjs'; import fs from 'fs';
const nm=process.argv[2],q=fs.readFileSync('tiles.txt','utf8').split('\n').map(l=>l.split(' ')).find(l=>l[0]===nm)[1]; const {W,P}=await world(q,1000); const f=(v)=>+(+v).toFixed(1); const T=[];
for(const c of P.cells)for(const d of c.decks)if(d.low&&!d.stair&&!d.lid&&d.pts)for(const e of [0,1]){const n=d.pts.length,i=e?n-2:0,j=e?n-4:2,k=e?d.ey.length-1:0;T.push([d.pts[i],d.pts[i+1],d.ey[k],d,d.pts[j],d.pts[j+1]]);}
const S=new Set();for(const t of T){if(T.some(o=>o!==t&&o[3]!==t[3]&&Math.hypot(o[0]-t[0],o[1]-t[1])<1))continue;const [x,z,y,d]=t;const key=Math.round(x)+','+Math.round(z);if(S.has(key))continue;S.add(key);
 if(P.cells.some(c=>(c.stairs||[]).some(s=>[0,s.L.n-1].some(i=>Math.hypot(s.L.x[i]-x,s.L.z[i]-z)<2.5))))continue; const c=W.cellAt(x,z);if(!c)continue;const g=W.terrainY(x,z);const ways=new Set();for(const c of P.cells)for(const r of c.roads){const p=r.pts;if(!p)continue;for(const i of [0,p.length-2])if(Math.hypot(p[i]-x,p[i+1]-z)<0.8)ways.add(r.cls+'/'+(r.sub||'')+(r.tunnel?'T':'')+(r.pr?'k'+r.pr.kind:'')+' w'+f(r.width));}
 let L=0;for(let i=0;i+3<d.pts.length;i+=2)L+=Math.hypot(d.pts[i+2]-d.pts[i],d.pts[i+3]-d.pts[i+1]);console.log(nm,f(x),f(z),'floor',f(y),'ground',f(g),'deep',f(g-y),d.path?'path':'street','L',f(L),[...ways].join(' | ')); }
process.exit(0);
