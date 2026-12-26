import * as H from './h.mjs';
for(const a of process.argv.slice(2)){const P=await H.place(a,300);for(const c of P.cells)for(const b of c.buildings)if(b.estimated&&b.minH>2.5&&b.area<130&&b.h-b.minH<0.35)console.log(a,b.cx.toFixed(1),b.cz.toFixed(1),'area',b.area.toFixed(0),'min',b.minH.toFixed(1),'h',b.h.toFixed(1));else if(b.thru)console.log(a,'thru',b.cx.toFixed(1),b.cz.toFixed(1),b.area.toFixed(0));}
process.exit(0)
