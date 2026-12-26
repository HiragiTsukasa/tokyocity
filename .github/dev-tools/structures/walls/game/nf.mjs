import { place } from './h.mjs'; import {P} from './places.mjs';
let f0=globalThis.TWWallFit.fronts,ms=0,n=0,t=0;globalThis.TWWallFit.fronts=(T,R)=>{const a=performance.now(),v=f0(T,R);ms+=performance.now()-a;t++;n+=v;return v;};
for(const [k,p] of Object.entries(P)){const b=n;await place(p,100);console.log(k,n-b);}console.log('tiles',t,'joined',n,'ms per tile',(ms/t).toFixed(2));
