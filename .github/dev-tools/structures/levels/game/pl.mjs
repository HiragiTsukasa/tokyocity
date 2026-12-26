import * as H from './h.mjs';
for(const nm of process.argv.slice(2)){const P=await H.place(nm,250);for(const c of P.cells)for(const p of c.plates||[]){console.log(nm,p.kind,p.text,[p.x,p.y,p.z].map(v=>v.toFixed(1)).join(),'n',p.nx.toFixed(2),p.nz.toFixed(2),'w',p.w.toFixed(1),'h',p.h.toFixed(2));}
for(const c of P.cells)for(const d of c.decks)if(d.rd&&d.rd.name===undefined&&0)console.log(d)}
process.exit(0)
