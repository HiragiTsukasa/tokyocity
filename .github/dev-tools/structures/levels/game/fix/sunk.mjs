// along the streets, paths and decks: is a surface drawn above the feet of who walks there (feet in the asphalt)? node sunk.mjs place…; V=1 lists
import * as H from './h.mjs'; import { surf } from './surf.mjs';
const { World } = await import(process.env.ROOT+'/js/world.js?v=7'); const R=+(process.env.R||100),KEYM=1048576; let N=0,B=0,F=0;
for(const nm of process.argv.slice(2)){ let P; try{P=await H.place(nm,R);}catch(e){console.log(nm,'ERR',e.message);continue;} const S=surf(P),W=new World({config:{q:{viewRadius:280}}}); let nd=0; for(const c of P.cells){W.cells.set(c.gx*KEYM+c.gy,c);nd+=c.decks.length;} W._nDecks=nd;
 const hit=new Map(); let n=0,b=0,fl=0;
 for(const c of P.cells)for(const rd of c.roads){ if(rd.tunnel||rd.cls==='rail'||rd.cls==='transit'||rd.cls==='motorway'||rd.skip||rd.stepped)continue; for(const r of rd.parts||[rd]){ if(r.skip||r.stepped)continue; const p=r.pts,hw=r.width/2;
  for(let i=0;i+3<p.length;i+=2){const on=r.ey&&(!r.on||r.on[i/2])&&r.ey[i/2]===r.ey[i/2]&&r.ey[i/2+1]===r.ey[i/2+1],ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],l=Math.hypot(ex,ez)||1e-6; for(let s=.4;s<l;s+=1.2)for(const o of [0,.7*hw,-.7*hw]){const x=p[i]+ex*s/l+ez/l*o,z=p[i+1]+ez*s/l-ex/l*o; if(!S.cell(x,z)||Math.hypot(x-P.w.x,z-P.w.z)>R)continue; const y=on?r.ey[i/2]+(r.ey[i/2+1]-r.ey[i/2])*s/l:W.terrainY(x,z),f=W.floorY(x,z,y); n++;
   const a=S.at(x,z).filter(q=>q[2]>0&&q[1]!=='buildings'&&q[0]-f<1.7), up=a.find(q=>q[0]-f>.25), k0=[r.cls,r.name,Math.round(x/8)*8,Math.round(z/8)*8].join(' ');
   if(up){b++;const h=hit.get('SUNK '+k0)||[0,0,f,''];h[0]++;h[1]=Math.max(h[1],up[0]-f);h[3]=up[1]+(on?' deck':'');hit.set('SUNK '+k0,h);} else if(!a.some(q=>Math.abs(q[0]-f)<.3)){fl++;const h=hit.get('FLOAT '+k0)||[0,0,f,''];h[0]++;h[1]=a[0]?f-a[0][0]:99;h[3]=on?'deck':'';hit.set('FLOAT '+k0,h);} } } } }
 N+=n;B+=b;F+=fl;console.log(nm,'points',n,'sunk',b,'float',fl); if(process.env.V)for(const [k,h] of [...hit].sort((a,b)=>b[1][0]-a[1][0]).slice(0,+(process.env.V)))console.log('   ',k,'n',h[0],'by',h[1].toFixed(2),'y',h[2].toFixed(1),h[3]);}
console.log('TOTAL',N,'sunk',B,'float',F);process.exit(0)
