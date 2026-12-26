const [x,z,r]=process.argv.slice(2).map(Number);const {place}=await import('./h.mjs');const F=globalThis.TWWallFit,h0=F.heads;let once=0;
F.heads=function(T,L){for(let p=0;p<T.parts;p++){const a=T.first[p],b=a+T.count[p]-1;for(const k of [a,b])if(Math.hypot(T.P[k*2]-x,T.P[k*2+1]-z)<r)console.log('part',p,'mark',T.mark[p],k===a?'FIRST':'LAST',T.P[k*2].toFixed(1),T.P[k*2+1].toFixed(1),'F',T.F[k].toFixed(1),'H',T.H[k].toFixed(1),'end',T.end0[p],T.end1[p],'n',T.count[p],'run',T.run[p]);}return h0.call(this,T,L);};
await place(x+','+z,60);
