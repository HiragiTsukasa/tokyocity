// the props of the cells round a place, made in Node. export props(la,lo,R,q) 
const T = new URL('../', import.meta.url).href; process.env.ROOT = process.env.ROOT || new URL('../../../', import.meta.url).pathname.replace(/\/$/, '');
const rig = await import(T + 'roofs/rig.mjs');
export async function props(la,lo,R,q='mid',pr=0){
  const B=await rig.bench({lat:la,lon:lo,R,pr:pr||R,q,lite:true,plateau:pr>=0?undefined:false}); const {G,W}=B;
  const { Props } = await import(process.env.ROOT+'/js/props.js?'+rig.VQ);
  G.player={pos:{x:B.X,z:B.Z}}; G.time=0; const P=G.props=new Props(G); P.init();
  const run=()=>{let n=0; while((P.queue.length||P._job||P._seats.length)&&n++<4000){ if(P._seats.length)P._seatSome(Infinity); if(!P._job&&P.queue.length){let bi=0,bd=1e18;P.queue.forEach((c,i)=>{const d=(c.ox-B.X)**2+(c.oz-B.Z)**2;if(d<bd){bd=d;bi=i;}});P._start(P.queue.splice(bi,1)[0]);} while(P._job)P._step(Infinity);} return n;};
  const t=process.cpuUsage().user; run(); B.cpu=(process.cpuUsage().user-t)/1000; B.P=P; B.run=run; return B;
}
export function poles(P){ let n=0,none=0,bare=0,wires=0,tris=0,trees=0; const L=[]; P.recs.forEach(r=>{const it=r.items,W=r.wires||[];if(!it)return;tris+=r.solid?r.solid.geometry.index.count/3:0;wires+=W.length/3;const j=new Map(),a=new Set();for(let k=0;k<W.length;k+=3){a.add(W[k+1]);if(W[k+2]>=0){(j.get(W[k+1])||j.set(W[k+1],new Set()).get(W[k+1])).add(W[k+2]);(j.get(W[k+2])||j.set(W[k+2],new Set()).get(W[k+2])).add(W[k+1]);a.add(W[k+2]);}}
  const far=new Map();if(r.poles)for(const p of r.poles)far.set(p.i,p.to.length/2);
  for(let o=0;o<it.length;o+=11){if(it[o]===6)trees++;if(it[o]===3){n++;const m=r.poles?far.get(o)||0:(j.get(o)||new Set()).size;if(!m){none++;L.push([it[o+1],it[o+2]]);}if(!a.has(o)&&!m)bare++;}}}); return {poles:n,none,bare,wires,trees,tris,L}; }
