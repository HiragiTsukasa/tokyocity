// node rast.mjs outdir tx_ty …: per map tile a raster (2 m) of what the game has: ground (elevation data), 1 house, 2 bridge/viaduct deck, 4 path or street on the ground
import * as H from './h.mjs'; import fs from 'fs'; import * as geo from '../../wt/struct-fix-levels/js/geo.js?v=8';
const [out,...T]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});const K=8,ST=2;
const inR=(r,x,z)=>{let c=false;const n=r.length>>1;for(let i=0,j=n-1;i<n;j=i++)if((r[2*i+1]>z)!==(r[2*j+1]>z)&&x<(r[2*j]-r[2*i])*(z-r[2*i+1])/(r[2*j+1]-r[2*i+1])+r[2*i])c=!c;return c;};
for(const q of T){try{const[tx,ty]=q.split('_').map(Number);if(fs.existsSync(out+'/'+q+'.bin'))continue;
 const n=2**14,lon=(tx+.5)/n*360-180,lat=Math.atan(Math.sinh(Math.PI*(1-2*(ty+.5)/n)))*180/Math.PI,w=geo.lonLatToWorld(lon,lat);
 const P=await H.place(w.x+','+w.z,-1e-3,{}).catch(e=>{throw e});const B=P.B,t=B._tiles.get(tx*H.KEYM+ty);if(!t||t.state!=='ready'){console.log(q,'none');continue;}
 const d=t.data,x0=d.xb[0],z0=d.zb[0],nx=Math.ceil((d.xb[K]-x0)/ST),nz=Math.ceil((d.zb[K]-z0)/ST),m=new Uint8Array(nx*nz),g=new Float32Array(nx*nz);
 const box=(x,z,X,Z,f)=>{for(let j=Math.max(0,Math.floor((z-z0)/ST));j<=Math.min(nz-1,Math.ceil((Z-z0)/ST));j++)for(let i=Math.max(0,Math.floor((x-x0)/ST));i<=Math.min(nx-1,Math.ceil((X-x0)/ST));i++)f(j*nx+i,x0+(i+.5)*ST,z0+(j+.5)*ST);};
 for(let cy=0;cy<K;cy++)for(let cx=0;cx<K;cx++){const c=B._makeCell(t,tx*K+cx,ty*K+cy);
  for(const b of c.buildings){let a=1e9,e=1e9,f=-1e9,h=-1e9;for(let i=0;i<b.ring.length;i+=2){a=Math.min(a,b.ring[i]);f=Math.max(f,b.ring[i]);e=Math.min(e,b.ring[i+1]);h=Math.max(h,b.ring[i+1]);}box(a,e,f,h,(k,x,z)=>{if(!(m[k]&1)&&inR(b.ring,x,z))m[k]|=1;});}
  for(const r of c.roads){if(r.tunnel)continue;const p=r.pts,wd=r.width/2+(r.sidewalk||0)+.8,v=r.bridge?2:r.cls==='rail'||r.cls==='transit'?8:r.cls==='path'?4:16;for(let i=0;i+3<p.length;i+=2){const ax=p[i],az=p[i+1],ex=p[i+2]-ax,ez=p[i+3]-az,l2=ex*ex+ez*ez||1;box(Math.min(ax,ax+ex)-wd,Math.min(az,az+ez)-wd,Math.max(ax,ax+ex)+wd,Math.max(az,az+ez)+wd,(k,x,z)=>{const s=Math.max(0,Math.min(1,((x-ax)*ex+(z-az)*ez)/l2));if(Math.hypot(ax+ex*s-x,az+ez*s-z)<wd)m[k]|=v;});}}}
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)g[j*nx+i]=B.hydro.groundAt(x0+(i+.5)*ST,z0+(j+.5)*ST);
 const af=[];for(const a of[0,1])for(const b of[0,1]){const x=x0+a*nx*ST,z=z0+b*nz*ST,u=geo.worldToLonLat(x,z);af.push([u.lon??u[0],u.lat??u[1],x,z]);}{const x=x0+nx*ST/2,z=z0+nz*ST/2,u=geo.worldToLonLat(x,z);af.push([u.lon??u[0],u.lat??u[1],x,z]);}
 fs.writeFileSync(out+'/'+q+'.json',JSON.stringify({x0,z0,nx,nz,st:ST,af}));fs.writeFileSync(out+'/'+q+'.bin',Buffer.concat([Buffer.from(m.buffer),Buffer.from(g.buffer)]));console.log(q,nx,nz,'houses',m.reduce((a,v)=>a+(v&1),0));H.cache.clear();}catch(e){console.log(q,'ERR',String(e.stack).slice(0,300));}}
process.exit(0)
