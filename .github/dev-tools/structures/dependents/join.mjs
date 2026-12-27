import { world } from '/home/user/tokyocity/.github/dev-tools/structures/levels/game/w.mjs'; import fs from 'fs';
const V=await import(process.env.ROOT+'/js/levels.js?v=7'); const nm=process.argv[2],q=fs.readFileSync('tiles.txt','utf8').split('\n').map(l=>l.split(' ')).find(l=>l[0]===nm)[1]; const {W,P}=await world(q,1000); const f=(v)=>+(+v).toFixed(2);
for(const e of JSON.parse(fs.readFileSync('dead.txt','utf8').split('\n').find(l=>l.includes('"nm":"'+nm+'"'))).ex){ if(!/joins/.test(e[0]))continue; const [x,z]=e[1].split(',').map(Number); const o=[]; const seen=new Set();
 for(const c of P.cells)for(const rd of c.roads){const p=rd.pts;if(!p||rd.src)continue;for(let i=0;i<p.length;i+=2)if(Math.hypot(p[i]-x,p[i+1]-z)<0.6){const k=i?i-2:2;const id=rd.cls+f(p[k])+rd.width;if(seen.has(id))break;seen.add(id);const l=Math.hypot(p[k]-p[i],p[k+1]-p[i+1])||1,t=Math.min(1,2/l);const X=p[i]+(p[k]-p[i])*t,Z=p[i+1]+(p[k+1]-p[i+1])*t;let pr='';try{if(rd.pr)pr=f(V.profileY(rd.pr,rd.s0+(i?rd.len:0)))+'k'+rd.pr.kind}catch{}
  o.push([rd.cls,rd.sub||'',rd.tunnel?'tun':'',rd.di>=0?'di':'',rd.stepped?'stepped':'','ey '+(rd.ey?f(rd.ey[i/2]):'-'),'pr '+pr,'2m on: floor '+f(W.floorY(X,Z,e[2])),'len '+f(rd.len||0)].join(' '));break;}}
 console.log('#',nm,...e);for(const s of o)console.log('    ',s); }
process.exit(0);
