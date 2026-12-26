import { place } from './h.mjs'; import {P} from './places.mjs';
for(const n of process.argv.slice(2)){for(const k in globalThis.CN||{})delete CN[k];const r=await place(P[n],420);let t=0,f=0,m=0;for(const c of r.cells){t+=c.wallTris||0;f+=c.wallFine||0;m=Math.max(m,c.wallFine||0);}console.log(n,'all',t,'near',f,'most in a cell',m,JSON.stringify(CN));}
