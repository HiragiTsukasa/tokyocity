// cause.mjs <name>: why the stopped stairs of k1.ndjson stop: column (whose), fence (which fields), edge (what lies ahead)
import { world } from '/home/user/tokyocity/.github/dev-tools/structures/levels/game/w.mjs'; import fs from 'fs';
const nm=process.argv[2],q=fs.readFileSync('tiles.txt','utf8').split('\n').map(l=>l.split(' ')).find(l=>l[0]===nm)[1]; const {W,cells}=await world(q,1000);
const f=(v)=>v===undefined?'-':+(+v).toFixed(1), S=new Set();
for(const l of fs.readFileSync(process.argv[3]||'k1.ndjson','utf8').trim().split('\n')){const d=JSON.parse(l); if(d.k!=='A stop'||d.nm!==nm)continue; const key=Math.round(d.at[0]/3)+','+Math.round(d.at[1]/3); if(S.has(key))continue; S.add(key);
 const [x,z,y]=d.at; let st=null; for(const c of cells)for(const k of c.decks){if(!k.stair||!k.pts)continue;const p=k.pts,n=p.length; const a=[p[0],p[1]],b=[p[n-2],p[n-1]]; const h=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1])<0.2; if((h(a,d.from)&&h(b,d.to))||(h(b,d.from)&&h(a,d.to)))st=k;}
 // direction: next point of the line
 const p=st.pts,P=[];for(let i=0;i<p.length;i+=2)P.push([p[i],p[i+1]]); if(Math.hypot(P[0][0]-d.from[0],P[0][1]-d.from[1])>0.2)P.reverse(); let s=d.s,i=0; const tgt=(s)=>{for(let i=0;i+1<P.length;i++){const l=Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1]);if(s<=l||i+2===P.length)return[P[i][0]+(P[i+1][0]-P[i][0])*Math.min(1,s/l),P[i][1]+(P[i+1][1]-P[i][1])*Math.min(1,s/l)];s-=l;}}; const [tx,tz]=tgt(s),m=Math.hypot(tx-x,tz-z)||1,ux=(tx-x)/m,uz=(tz-z)/m,nx=x+ux*0.1,nz=z+uz*0.1; const out=[];
 let col=null; for(const c of cells)for(const k of c.columns){const a=Math.abs((k.x-nx)*k.ux+(k.z-nz)*k.uz)-k.a,b=Math.abs(-(k.x-nx)*k.uz+(k.z-nz)*k.ux)-k.w; if(a<0.4&&b<0.4&&k.y1>y+0.3)col=k;} 
 if(W._columnPush(nx,nz,0.35,y,true)===true)out.push('COLUMN '+(col?[col.pier?'pier':'post',f(col.a),f(col.w),'top',f(col.y1)].join(' '):'?'));
 const fp=W._fencePush(nx,nz,0.35,y); if(fp){ let b=null,bd=9; for(const c of cells){for(const [kind,L] of [['fence',c.fences],['barrier',c.barriers]])for(const F of L||[]){const q=F.pts;for(let k=0;k+3<q.length;k+=2){const ex=q[k+2]-q[k],ez=q[k+3]-q[k+1],l2=ex*ex+ez*ez||1,t=Math.max(0,Math.min(1,((nx-q[k])*ex+(nz-q[k+1])*ez)/l2)),dd=Math.hypot(q[k]+ex*t-nx,q[k+1]+ez*t-nz);if(dd<bd){bd=dd;const h=F.y?F.y[k/2]+(F.y[k/2+1]-F.y[k/2])*t:undefined;b=[kind,'d',f(dd),'y',f(h),F.top?'top '+f(F.top[k/2]):'',F.low?'low':'',F.di>=0?'di':'',Object.keys(F).join('/')].join(' ');}}}} out.push('FENCE '+b); }
 const kp=W._keep(nx,nz,y); if(kp){const D=W._decksAt(x+ux*0.6,z+uz*0.6,y,0);out.push('EDGE ahead top '+f(D.top)+' low '+f(D.low)+' ground '+f(W.terrainY(x+ux*0.6,z+uz*0.6))+' open '+D.open+' wet '+W.isWater(nx,nz));}
 const T=(e)=>tgt(d.s+e),prof=[-2,-1,0,1,2].map(e=>f(st.ey?(()=>{const [a,b]=T(e);const D=W._decksAt(a,b,y+(0),0,true);return D.top;})():0));
 console.log(nm,d.at.join(),'low',d.low,'s',d.s+'/'+d.L,'|',out.join(' ; ')||'none','| floors',prof.join(' ')); }
process.exit(0);
