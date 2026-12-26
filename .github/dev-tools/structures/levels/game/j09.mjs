import * as H from './h.mjs';
const C=[['新宿西口',35.69091,139.69813],['汐留',35.66305,139.75989],['銀座四丁目',35.67153,139.76521]];
for(const [n,a,b] of C){const P=await H.place(a+','+b,230); let k=0,s=0,cov=0,un=0,ex={},near=0; for(const c of P.cells){for(const q of c.buildings) if(q.estimated&&q.area<45&&Math.hypot(q.cx-P.w.x,q.cz-P.w.z)<220){s++; if(q.h>6){k++; console.log('  ',q.cx.toFixed(1),q.cz.toFixed(1),q.area.toFixed(0),'m2',q.h.toFixed(1));}}
 for(const st of c.stairs||[]) if(st.own&&st.under&&Math.hypot(st.L.x[0]-P.w.x,st.L.z[0]-P.w.z)<220){un++; if(st.covered)cov++; if(process.env.V)console.log('U',st.L.x[0].toFixed(1),st.L.z[0].toFixed(1),'top',Math.max(...st.L.y).toFixed(1),'low',Math.min(...st.L.y).toFixed(1),'half',st.half,'cov',st.covered,'in',!!st.indoors,'shut',st.shut,st.name,st.problem);}}
 const T=P.cells[0].tileOf.data.struct?.shapes||P.cells[0].shapes; if(T){const m=T.n||T.names; const bx=T.inBox(P.w.x-220,P.w.z-220,P.w.x+220,P.w.z+220); console.log(Object.keys(bx)); for(const i of bx.names||[]){const q=T.name(i); ex[q.kind]=(ex[q.kind]||0)+1; if(process.env.V&&q.kind.includes('xit')) console.log(JSON.stringify(q));}}
 console.log('built under open', P.cells.flatMap(c=>c.stairs||[]).filter(q=>q.own&&q.under&&!q.indoors&&q.roof).length); console.log(n,'guessed small',s,'over 6 m',k,'under stairs',un,'covered',cov,JSON.stringify(ex)); }
process.exit(0)
