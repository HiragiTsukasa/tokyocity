// plan of the ground layers around a point: gr.mjs x z [half width m]: per sample the top layer (W wood, g other green, . base …), and the wood rings near by
import { place } from './h.mjs';
const [x,z,r=2]=process.argv.slice(2).map(Number);
const R=await place(x+','+z,30),c=R.cells.find(t=>x>=t.x0&&x<t.x1&&z>=t.z0&&z<t.z1);
const {C}=await import(process.env.ROOT+'/js/surfaces.js?v=7');
const names=Object.fromEntries(Object.entries(C).map(([k,v])=>[v.slice(0,3).join()+'/'+v.mt,k]));
const L=[];for(const c of R.cells){const m=c.meshes.find(m=>m.name==='ground');if(!m)continue;const p=m.a.position,I=m.a.index,col=m.a.color,cx=(c.x0+c.x1)/2,cz=(c.z0+c.z1)/2;for(let t=0;t<I.length;t+=3){const a=I[t],b=I[t+1],d=I[t+2],X=[a,b,d].map(i=>p[i*3]+cx),Z=[a,b,d].map(i=>p[i*3+2]+cz);if(Math.min(...X)>x+r||Math.max(...X)<x-r||Math.min(...Z)>z+r||Math.max(...Z)<z-r)continue;L.push({X,Z,Y:[a,b,d].map(i=>p[i*3+1]),k:names[[col[a*3],col[a*3+1],col[a*3+2]].join()+'/'+(m.a.mt?m.a.mt[a]:0)]||'?',lr:m.a.lr?m.a.lr[a]:0});}}
const at=(px,pz)=>{const o=[];for(const t of L){const [a,b,d]=[0,1,2],D=(t.Z[b]-t.Z[d])*(t.X[a]-t.X[d])+(t.X[d]-t.X[b])*(t.Z[a]-t.Z[d]);if(Math.abs(D)<1e-12)continue;const u=((t.Z[b]-t.Z[d])*(px-t.X[d])+(t.X[d]-t.X[b])*(pz-t.Z[d]))/D,v=((t.Z[d]-t.Z[a])*(px-t.X[d])+(t.X[a]-t.X[d])*(pz-t.Z[d]))/D;if(u<-1e-9||v<-1e-9||u+v>1+1e-9)continue;o.push([u*t.Y[a]+v*t.Y[b]+(1-u-v)*t.Y[d],t.k,t.lr]);}return o.sort((p,q)=>q[0]-p[0]);};
console.log('at point',at(x,z).map(q=>q[1]+' '+q[0].toFixed(3)+' r'+q[2]).join(' | '));
for(let j=-10;j<=10;j++){let s='';for(let i=-20;i<=20;i++){const q=at(x+i*r/20,z+j*r/10);s+=q.length?(q[0][1]==='wood'?'W':q[0][1][0]):' ';}console.log(s);}
for(const g of c.green){const n=g.ring.length/2;let b=1e9;for(let i=0;i<n;i++)b=Math.min(b,Math.hypot(g.ring[i*2]-x,g.ring[i*2+1]-z));if(b<10)console.log(g.kind,g.tone,n,'nearest corner',b.toFixed(2));}
