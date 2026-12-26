// walls near a place before and after js/wallfit.js: rawfit.mjs x z r
const [x,z,r]=process.argv.slice(2).map(Number);
const {place,tw}=await import('./h.mjs');
const list=(T,t)=>{let L=0,o=[];for(let p=0;p<T.parts;p++){let l=0,n=0,mx=0,mz=0,h=0;for(let k=T.first[p];k<T.first[p]+T.count[p]-1;k++){const a=T.P[k*2],b=T.P[k*2+1],c=T.P[k*2+2],d=T.P[k*2+3];if(Math.hypot((a+c)/2-x,(b+d)/2-z)>r)continue;const e=Math.hypot(c-a,d-b);l+=e;n++;mx=(a+c)/2;mz=(b+d)/2;h=Math.max(h,T.H[k]-T.F[k]);}if(l){L+=l;o.push([l.toFixed(1),mx.toFixed(0),mz.toFixed(0),'h'+h.toFixed(1),'m'+T.mark[p]].join(' '));}}console.log(t,L.toFixed(0),'m',o.slice(0,14).join(' | '));};
const F=globalThis.TWWallFit;if(F)for(const k of ['yards','join','fronts','heads','fit','gaps']){const f=F[k];let i=0;F[k]=function(T){list(T,'before '+k);const q=f.apply(this,arguments);list(T,' after '+k);return q;};}else console.log('no TWWallFit in this realm');
await place(x+','+z,60);
