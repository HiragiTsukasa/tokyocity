// houses of the map near a point as the game gets them: node hnear.mjs x,z … [R=12]
import * as H from './h.mjs';
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),P=await H.place(a,60);console.log('==',a);
 for(const c of P.cells)for(const b of c.buildings)if(Math.hypot(b.cx-x,b.cz-z)<b.rad+ +(process.env.R||2))console.log(b.cx.toFixed(0),b.cz.toFixed(0),'area',b.area.toFixed(0),'h',b.h.toFixed(1),'min',b.minH,'est',b.estimated,'base',c.lat.heightAt(b.cx,b.cz).toFixed(1),b.name||'',b.kind||'');}
process.exit(0)
