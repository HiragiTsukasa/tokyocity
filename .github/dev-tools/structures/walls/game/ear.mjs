import { place } from './h.mjs'; import * as G from '../../st/sd-walls/tools/geo.mjs';
const { CellWalls } = await import(process.env.ROOT+'/js/cellwalls.js?v=7');
const [p,X,Z]=process.argv.slice(2);const r=await place(p,40),x=r.w.x+ +X,z=r.w.z+ +Z,orig=globalThis.TWWallGround.level;
const g=new Map(),grid=(x,z)=>{const [a,b]=G.tileAt(x,z),k=a+'_'+b;if(!g.has(k))g.set(k,G.readGrid(a,b));return g.get(k)?.at(x,z)??NaN;};
const c=r.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1),tiles=[...new Set([...r.B._tiles.values()].map(t=>t.walls).filter(Boolean))];
// elevation window of its own: 3.9 m raster
const t=r.B.G.terrain,P=t.pixelsPerCell(8),win=t.windowPx(c.gx*P-P,c.gy*P-P,3*P,3*P,null);const F=new CellWalls(tiles,win,c,280);
const row=(f)=>{for(let j=-6;j<=6;j+=2)console.log(Array.from({length:13},(_,i)=>f(x+(i-6)*2,z+j)?.toFixed(1).padStart(6)).join(''));};
console.log('game');row((x,z)=>c.lat.heightAt(x,z));console.log('level');row((x,z)=>orig(F.F,x,z));console.log('terrace');row((x,z)=>F.F.terrace(x,z));console.log('grid');row(grid);
const L=c.lat;console.log('nodes near');for(let j=0;j<=32;j++)for(let i=0;i<=32;i++){const q=L.n/32,nx=L.nodeX(i*q),nz=L.nodeZ(j*q);if(Math.hypot(nx-x,nz-z)<10)console.log((nx-x).toFixed(1),(nz-z).toFixed(1),L.h[j*q*(L.n+1)+i*q].toFixed(2),'level',orig(F.F,nx,nz).toFixed(2),'terr',F.F.terrace(nx,nz).toFixed(2),'grid',grid(nx,nz).toFixed(2));}
