// dips and humps of streets that no street has: node humps.mjs name|lat,lon …  (one line each: kind, height, length, flanks, place)
import { makeWorld, WT } from './wnc.mjs';
const K=8,own=process.argv.slice(2);
for(const nm of own){const lp=WT.list.find(q=>q.name===nm),p=lp?[lp.lat,lp.lon]:nm.split(',').map(Number);let M,tl;try{M=await makeWorld();tl=await M.at(p[0],p[1],1);}catch(e){console.log('ERR',nm,e.message);continue;}
 const W=M.W,cells=[];for(let cy=0;cy<K;cy++)for(let cx=0;cx<K;cx++)cells.push(M.cell(tl.tx*K+cx,tl.ty*K+cy));W.cells.clear();let nd=0;for(const c of cells){W.cells.set(c.gx*1048576+c.gy,c);nd+=c.decks.length;}W._nDecks=nd;
 // chains of streets
 const R=[];for(const c of cells)for(const r of c.roads){if(r.tunnel||['rail','transit','path','motorway'].includes(r.cls)||r.sub==='steps')continue;R.push(r);}
 const key=(x,z)=>Math.round(x*4)+','+Math.round(z*4),at=new Map();R.forEach((r,i)=>{const q=r.pts,n=q.length;for(const [e,a,b] of [[0,0,2],[1,n-2,n-4]]){const k=key(q[a],q[a+1]);const l=Math.hypot(q[b]-q[a],q[b+1]-q[a+1])||1;(at.get(k)||at.set(k,[]).get(k)).push([i,e,(q[b]-q[a])/l,(q[b+1]-q[a+1])/l]);}});
 const nextOf=(i,e)=>{const q=R[i].pts,n=q.length,a=e?n-2:0,L=at.get(key(q[a],q[a+1]));const me=L.find(v=>v[0]===i&&v[1]===e);let b=null,bc=-0.85;for(const v of L)if(v[0]!==i){const c=me[2]*v[2]+me[3]*v[3]-(R[v[0]].cls===R[i].cls?0.1:0);if(c<bc&&R[v[0]].cls===R[i].cls){bc=c;b=v;}}return b;};
 const samp=(i,rev,out)=>{const r=R[i],q=r.pts,n=q.length>>1;for(let k=0;k+1<n;k++){const a=rev?n-1-k:k,b=rev?a-1:a+1,l=Math.hypot(q[b*2]-q[a*2],q[b*2+1]-q[a*2+1]),m=Math.max(1,Math.ceil(l/0.5));for(let s=0;s<m;s++){const t=s/m,x=q[a*2]+(q[b*2]-q[a*2])*t,z=q[a*2+1]+(q[b*2+1]-q[a*2+1])*t,seg=Math.min(a,b),dk=r.on&&r.on[seg],y=dk?r.ey[a]+(r.ey[b]-r.ey[a])*t:W.floorY(x,z,out.length?out[out.length-1][2]:undefined);out.push([x,z,y,l/m,dk?1:0,i]);}}};
 const seen=new Set();
 for(let i=0;i<R.length;i++){const S=[];/* back 100 m, on 100 m */ const back=[];{let j=i,e=0,len=0;for(let h=0;h<12&&len<100;h++){const v=nextOf(j,e);if(!v)break;back.unshift([v[0],v[1]===0]);j=v[0];e=v[1]?0:1;len+=R[j].len||30;}}
  for(const [j,rev] of back)samp(j,rev,S);samp(i,false,S);{let j=i,e=1,len=0;for(let h=0;h<12&&len<100;h++){const v=nextOf(j,e);if(!v)break;samp(v[0],v[1]===1,S);j=v[0];e=v[1]?0:1;len+=R[j].len||30;}}
  if(S.length<6)continue;const C=[0];for(let k=1;k<S.length;k++)C.push(C[k-1]+S[k-1][3]);
  // steep places, paired with the next steep place of the other sign
  const g=(k)=>{let a=k,b=k;while(a>0&&C[k]-C[a]<2)a--;while(b<S.length-1&&C[b]-C[k]<2)b++;return(S[b][2]-S[a][2])/((C[b]-C[a])||1);};
  let last=null;for(let k=0;k<S.length;k++){const s=g(k);if(Math.abs(s)<0.2)continue;if(last&&Math.sign(last.s)!==Math.sign(s)&&C[k]-C[last.k]<110){let a=last.k,b=k;while(a>0&&g(a)*last.s>0.05*Math.abs(last.s)&&C[last.k]-C[a]<15)a--;while(b<S.length-1&&g(b)*s>0.05*Math.abs(s)&&C[b]-C[k]<15)b++;
     let m=0,mi=a;for(let q=a;q<=b;q++){const v=S[q][2]-(S[a][2]+(S[b][2]-S[a][2])*(C[q]-C[a])/(C[b]-C[a]||1));if(Math.abs(v)>Math.abs(m)){m=v;mi=q;}}
     if(Math.abs(m)>1.2){const kk=(m>0?'H':'D')+Math.round(S[mi][0]/12)+','+Math.round(S[mi][1]/12);if(!seen.has(kk)){seen.add(kk);console.log(m>0?'HUMP':'DIP',m.toFixed(2),'len',(C[b]-C[a]).toFixed(0),'flanks',(last.s*100).toFixed(0),(s*100).toFixed(0),'at',S[mi][0].toFixed(1)+','+S[mi][1].toFixed(1),R[S[mi][5]].cls,R[S[mi][5]].name||'','deck',S.slice(a,b+1).some(q=>q[4])?1:0,nm);}}}
   if(!last||Math.sign(last.s)!==Math.sign(s)||Math.abs(s)>Math.abs(last.s)||C[k]-C[last.k]>110)last={k,s};else if(C[k]-C[last.k]>4)last={k,s};}
 }
 console.log('done',nm);}
process.exit(0)
