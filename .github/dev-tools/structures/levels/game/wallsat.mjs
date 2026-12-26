// the retaining walls (as fitted) near a point: node wallsat.mjs x,z [R=10]
import * as H from './h.mjs';
const R=+(process.env.R||10);
for(const a of process.argv.slice(2)){const [x,z]=a.split(',').map(Number),P=await H.place(a,40);console.log('==',a);const s=new Set();
 for(const t of P.B._tiles.values()){const T=t.walls;if(!T||s.has(T))continue;s.add(T);for(let p=0;p<T.parts;p++){for(let k=T.first[p];k+1<T.first[p]+T.count[p];k++){const X=T.P;const ex=X[k*2+2]-X[k*2],ez=X[k*2+3]-X[k*2+1],u=Math.max(0,Math.min(1,((x-X[k*2])*ex+(z-X[k*2+1])*ez)/(ex*ex+ez*ez||1))),d=Math.hypot(X[k*2]+ex*u-x,X[k*2+1]+ez*u-z);if(d<R)console.log('part',p,'mark',T.mark[p],'kind',T.kind[p],'run',T.run[p].toFixed(1),'d',d.toFixed(1),[0,1,2,3].map(q=>X[k*2+q].toFixed(1)).join(','),'head',T.H[k].toFixed(1),T.H[k+1].toFixed(1),'foot',T.F[k].toFixed(1),T.F[k+1].toFixed(1));}}}
}
process.exit(0)
