// the real World over cells built in Node (houses left out unless H=1): world(place, radius) → { W, cells, P }
import * as H from './h.mjs';
const imp=(f)=>import(process.env.ROOT+'/js/'+f+'.js?v=7'); export const {World}=await imp('world'), {packCell,unpack}=await imp('cellpack'), {Elevation}=await imp('elevation'); export { H };
export async function world(nm,rad=200){ const P=await H.place(nm,rad); const G={config:{q:{viewRadius:280}}}, W=new World(G); G.world=W; G.terrain=new Elevation(G);
 const cells=[]; let nd=0; for(const c of P.cells){ if(!process.env.H){ c._col=null; } const p=packCell(c), u=unpack(structuredClone({data:p.data,lats:p.lats},{transfer:p.transfer})); u.stairs=c.stairs; u.lowways=c.low; cells.push(u); W.cells.set(u.key,u); nd+=u.decks.length; }
 W._nDecks=nd; return {W,cells,P}; }
// follow a line of points; returns null when it was walked, else what stopped it
export function walk(W,pts,y0,step=0.1){ let [x,z]=pts[0]; let y=y0===undefined?W.floorY(x,z):y0; let jump=0,top=-1e9; const cum=[0]; for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])); const L=cum[cum.length-1];
 const at=(s)=>{let i=0;while(i<pts.length-2&&cum[i+1]<s)i++;const f=cum[i+1]>cum[i]?Math.max(0,Math.min(1,(s-cum[i])/(cum[i+1]-cum[i]))):0;return[pts[i][0]+(pts[i+1][0]-pts[i][0])*f,pts[i][1]+(pts[i+1][1]-pts[i][1])*f];};
 let s=0,stall=0; for(let g=0;g<6000;g++){ while(s<L&&Math.hypot(at(s)[0]-x,at(s)[1]-z)<0.6)s+=0.05; const [tx,tz]=at(Math.min(L,s)),d=Math.hypot(tx-x,tz-z); if(s>=L&&d<1.0) return {ok:true,x,z,y,jump};
  const sx=(tx-x)/d*step,sz=(tz-z)/d*step; let r=W.collide(x+sx,z+sz,0.35,y); if(r.stop){let q0=r;r=W.collide(x+sx,z,0.35,y);if(r.stop)r=W.collide(x,z+sz,0.35,y);if(r.stop)r=W.isAstray(x,z,y)?q0:{x,z};}
  const y1=W.floorY(r.x,r.z,y); if(Math.abs(y1-y)>0.35&&Math.abs(y1-y)>jump){jump=Math.abs(y1-y);globalThis.JP=[r.x.toFixed(2),r.z.toFixed(2),y.toFixed(2),y1.toFixed(2)].join()} const m=d-Math.hypot(tx-r.x,tz-r.z); x=r.x;z=r.z;y=y1; if(m<0.01){if(++stall>40) return {ok:false,x,z,y,s,L,jump,tx,tz};} else stall=0; }
 return {ok:false,x,z,y,s,L,jump}; }
