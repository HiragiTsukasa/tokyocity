import { world } from '/home/user/tokyocity/.github/dev-tools/structures/levels/game/w.mjs';
for (const a of process.argv.slice(2)) { const [x,z,r]=a.split(',').map(Number); const {P}=await world(x+','+z,150); console.log('== ',x,z);
 const hit=(X,Z,n)=>{for(let i=0;i+1<n;i++){const ax=X(i),az=Z(i),dx=X(i+1)-ax,dz=Z(i+1)-az,L=dx*dx+dz*dz||1;let t=((x-ax)*dx+(z-az)*dz)/L;t=t<0?0:t>1?1:t;if(Math.hypot(x-ax-dx*t,z-az-dz*t)<(r||8))return true;}return false;};
 for(const c of P.cells){ for(const q of c.roads||[]){const p=q.pts;if(hit(i=>p[2*i],i=>p[2*i+1],p.length/2))console.log('road',q.cls,q.name||'','w',q.width,'tun',!!q.tunnel,'br',!!q.bridge,'elev',!!q.elev,'lay',q.layer,'len',Math.round(q.len),'low',!!q.low,'pr',JSON.stringify(q.pr)?.slice(0,120),Array.from(p).map(v=>Math.round(v)).join(' ').slice(0,200));}
  for(const w of c.low?.ways||[]) if(hit(i=>w.X[i],i=>w.Z[i],w.n)) console.log('LOW n',w.n,Object.entries(w).filter(([k,v])=>typeof v!=='object').map(e=>e.join('=')).join(' '),'\n   ',Array.from({length:w.n},(_,i)=>`${w.X[i].toFixed(0)},${w.Z[i].toFixed(0)}:${w.Y[i].toFixed(1)}`).join(' ').slice(0,700)); } }
process.exit(0);
