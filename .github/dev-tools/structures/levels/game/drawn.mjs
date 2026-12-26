import * as H from './h.mjs'; const g=await import(process.env.ROOT+'/js/geo.js?v=7');
for(const nm of process.argv.slice(2)){ const [la,lo]=nm.split(',').map(Number),c=g.lonLatToWorld(lo,la),P=await H.place(nm,280); let all=0,dr=0; const t={};
 for(const k of P.cells){ const dx=Math.max(k.x0-c.x,0,c.x-k.x1),dz=Math.max(k.z0-c.z,0,c.z-k.z1),here=Math.hypot(dx,dz)<70; for(const m of k.meshes){ const n=(m.near&&!here?m.near:m.a.index.length)/3; dr+=n; all+=m.a.index.length/3; t[m.name]=(t[m.name]||0)+n; } } console.log(nm,'cells',P.cells.length,'all',all,'drawn',dr,JSON.stringify(t)); }
process.exit(0)
