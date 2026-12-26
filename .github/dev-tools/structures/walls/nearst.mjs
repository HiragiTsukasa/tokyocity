// streets and decks round a point as the tile worker has them for fit(): nearst.mjs x z r
const [x,z,r]=process.argv.slice(2).map(Number);const {place}=await import('./h.mjs');const F=globalThis.TWWallFit,f0=F.fit,h0=F.heads,S=new Set();
F.fit=function(T,roads){roads.forEach((R,i)=>{for(let k=0;k+1<R.n;k++){const ax=R.pts[k*2],az=R.pts[k*2+1],ex=R.pts[k*2+2]-ax,ez=R.pts[k*2+3]-az,l=ex*ex+ez*ez||1,u=Math.max(0,Math.min(1,((x-ax)*ex+(z-az)*ez)/l)),d=Math.hypot(ax+ex*u-x,az+ez*u-z);if(d<r){const s=`${i} hw ${(R.width/2).toFixed(1)}+${R.sw} ${R.skip?'SKIP ':''}(${ax.toFixed(0)},${az.toFixed(0)})-(${(ax+ex).toFixed(0)},${(az+ez).toFixed(0)}) d ${d.toFixed(1)}`;if(!S.has(s)){S.add(s);console.log(s);}}}});return f0.call(this,T,roads);};
F.heads=function(T,L){for(const h of L)if(Math.hypot(h.x-x,h.z-z)<r*2)console.log('HEAD',h.x.toFixed(1),h.z.toFixed(1),h.ux.toFixed(2),h.uz.toFixed(2),'w',h.w,'y',h.y.toFixed(1),'long',h.long.toFixed(0));return h0.call(this,T,L);};
await place(x+','+z,60);
