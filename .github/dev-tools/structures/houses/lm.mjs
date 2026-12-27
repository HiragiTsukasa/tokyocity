// footprints of the map that lie on the towers, piers and anchorages of the landmark bridges
import fs from 'fs';
const S='/tmp/claude-0/s/543019230490/scratchpad/',ROOT=S+'wt/struct-fix-shapes';
for(const f of ['structdata','structlevels','structshapes'])(0,eval)(fs.readFileSync(ROOT+'/js/'+f+'.js','utf8'));
const L=TWStruct.page({base:ROOT+'/data/struct/',marks:300,fetch:u=>{u=u.replace(/\?.*/,'');return Promise.resolve(fs.existsSync(u)?new Uint8Array(fs.readFileSync(u)):null)}}).landmarks;await L.ready;
const B=new Map();for(const i of [0,1,2])for(const l of fs.readFileSync(`est_${i}.ndjson`,'utf8').split('\n'))if(l)for(const b of JSON.parse(l).B)B.set(b.x+','+b.z+','+b.h,b);
const all=[...B.values()];const inR=(r,x,z)=>{let c=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)if((r[i+1]>z)!==(r[j+1]>z)&&x<(r[j]-r[i])*(z-r[i+1])/(r[j+1]-r[i+1])+r[i])c=!c;return c;};
const out=[];
for(const it0 of L.items){const near=all.filter(b=>Math.hypot(b.x-it0.x,b.z-it0.z)<it0.r+60&&b.a>4);if(!near.length)continue;const it=await L.load(it0.key);if(!it||!it.parts){console.log('no',it0.key);continue;}
 const G=new Map();   // 1 m cell -> [lo, hi, pierlo]
 for(const p of it.parts){if(p.role==='cable'||p.role==='railing')continue;const V=p.position,I=p.index;for(let t=0;t<I.length;t+=3){const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3;const ab=Math.hypot(V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]),ac=Math.hypot(V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]),n=Math.min(200,Math.ceil(Math.max(ab,ac)/0.7)+1);
   for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){const u=i/n,v=j/n,x=V[a]+(V[b]-V[a])*u+(V[c]-V[a])*v,y=V[a+1]+(V[b+1]-V[a+1])*u+(V[c+1]-V[a+1])*v,z=V[a+2]+(V[b+2]-V[a+2])*u+(V[c+2]-V[a+2])*v,k=Math.floor(it.x+x)*1e6+Math.floor(it.z+z);let g=G.get(k);if(!g)G.set(k,g=[1e9,-1e9,1e9]);if(y<g[0])g[0]=y;if(y>g[1])g[1]=y;if(p.role==='pier'&&y<g[2])g[2]=y;}}}
 for(const b of near){let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(let i=0;i<b.r.length;i+=2){x0=Math.min(x0,b.r[i]);x1=Math.max(x1,b.r[i]);z0=Math.min(z0,b.r[i+1]);z1=Math.max(z1,b.r[i+1]);}
  let n=0,any=0,low=0,pier=0,hi=[],lo=[];for(let x=Math.floor(x0);x<x1;x++)for(let z=Math.floor(z0);z<z1;z++){if(!inR(b.r,x+.5,z+.5))continue;n++;const g=G.get(x*1e6+z);if(!g)continue;any++;hi.push(g[1]);lo.push(g[0]);if(g[2]<8)pier++;}
  if(n<3||!any)continue;hi.sort((a,b)=>a-b);lo.sort((a,b)=>a-b);const f=any/n;if(f<.15)continue;out.push({key:it0.key,x:b.x,z:b.z,a:b.a,h:b.h,m:b.m,e:b.e,f:+f.toFixed(2),pier:+(pier/n).toFixed(2),hi:+hi[hi.length>>1].toFixed(1),lo:+lo[lo.length>>1].toFixed(1)});}}
fs.writeFileSync('lm.json',JSON.stringify(out));for(const o of out)if(o.f>.4)console.log(JSON.stringify(o));
