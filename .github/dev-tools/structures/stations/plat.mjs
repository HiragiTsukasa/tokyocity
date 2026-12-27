// platforms of the data around places: node plat.mjs x,z,r …
const H = await import('../levels/game/h.mjs');
for (const a of process.argv.slice(2)) { const [x,z,r]=a.split(',').map(Number); const P=await H.place(x+','+z,r); const seen=new Set(), ST=TWStations;
 console.log('==',a);
 for(const c of P.cells){const st=P.B.struct.tile(c.tx,c.ty),t=st&&st.stations;if(!t)continue;t.each(c.x0,c.z0,c.x1,c.z1,(p)=>{if(seen.has(p.id))return;seen.add(p.id);const H0=ST.HEIGHT[p.kind];let s='';for(let v=0;v<=p.length;v+=8){const q=p.at(v),u=(q.a+q.b)/2,X=q.x+q.nx*u,Z=q.z+q.nz*u;const C=P.cells.find(c=>X>=c.x0&&X<c.x1&&Z>=c.z0&&Z<c.z1);const g=C?C.lat.heightAt(X,Z):NaN;s+=(q.y-H0-g).toFixed(1)+(P.B.struct.deckAt(X,Z,q.y-H0,2.5)?'D':'')+' ';}
  const m=p.at(p.length/2);console.log(p.id,p.name,p.ref,'kind',p.kind,'len',p.length.toFixed(0),'at',p.x.toFixed(0),p.z.toFixed(0),'y',m.y.toFixed(2),'w',(m.b-m.a).toFixed(1),'rings',p.rings.length,'roofs',p.roofs.map(r=>[r.v0,r.v1]).join('|'),'trk',p.tracks.length,'meas',p.measured,'closed',p.closed,'| bed-ground:',s);});
  for(const h of c.halls||[])console.log('  hall',c.gx,c.gy,[h.ax,h.az,h.bx,h.bz,h.ya,h.hw,h.H].map(v=>v.toFixed(1)).join(' '));}
}
