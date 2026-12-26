import * as H from './h.mjs'; const [x,z]=process.argv[2].split(',').map(Number); const P=await H.place(process.argv[2],100);
for(const c of P.cells){console.log('cell',c.x0.toFixed(1),c.z0.toFixed(1),c.x1.toFixed(1),c.z1.toFixed(1));for(const s of c.stairs)if(Math.hypot(s.L.x[0]-x,s.L.z[0]-z)<30)console.log('  ',s.own,Array.from(s.L.x).map((v,i)=>v.toFixed(1)+','+s.L.z[i].toFixed(1)+','+s.L.y[i].toFixed(2)).join(' | '));}
for(const [k,d] of H.cache){const T=d&&d.struct&&d.struct.shapes;if(!T)continue;const b=T.inBox(x-25,z-25,x+25,z+25);for(const i of b.stairs)console.log('tile',Math.floor(k/1048576),k%1048576,i,T.stair(i).path.map(p=>p.x.toFixed(1)+','+p.z.toFixed(1)+','+p.y.toFixed(2)+'/'+p.steps).join(' | '));}
process.exit(0)
