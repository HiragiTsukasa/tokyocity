// bridge ends near a point: node nodes.mjs x,z [R=8]
import * as H from './h.mjs';
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),P=await H.place(a,60);console.log('==',a);
 for(const t of P.B._tiles.values()){if(!t.data)continue;const T=P.B.hydro.of(t);if(!T)continue;T._graph&&T._graph();const N=T.w.node,ND=N.length/T.nn;for(let i=0;i<T.nn;i++){const X=N[i*ND],Z=N[i*ND+1];if(Math.hypot(X-x,Z-z)>+(process.env.R||8))continue;const q=N[i*ND+2]===0?T.abut(i):null;console.log(i,X.toFixed(1),Z.toFixed(1),'kind',N[i*ND+2],'land',N[i*ND+3],'lead',T.w.lead[i*2+1],'g',T.h.groundAt(X,Z).toFixed(1),q&&JSON.stringify({y:q.y,m:q.m,p:q.p&&q.p.map(v=>+v.toFixed(1))}),'decks',T.ends[i].map(e=>{const k=T.known(e.d);const d=T.deck(e.d);const o=e.d*(T.w.deck.length/T.nd);return e.d+'/'+e.e+' kn'+(k?k.kind+(k.rel?'r':'')+' '+k.y[e.e?k.y.length-1:0].toFixed(1):'-')+' n'+T.w.deck[o+1]+' cls'+T.w.deck[o+8]}).join(' | '));}}}
process.exit(0)
