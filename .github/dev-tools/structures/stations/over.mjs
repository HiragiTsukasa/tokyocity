import fs from 'fs';const H = await import('../levels/game/h.mjs');
const P=JSON.parse(fs.readFileSync(process.env.PTS||'pts.json')).slice(+process.argv[2],+process.argv[3]);
for(const [n,x,z] of P){try{const R=await H.place(x+','+z,130);let k=0,o=[];for(const c of R.cells)for(const h of c.halls||[]){k++;if(h.over)o.push([h.ax,h.az,Math.hypot(h.bx-h.ax,h.bz-h.az),h.ya,h.hw,h.ya-(c.lat.heightAt((h.ax+h.bx)/2,(h.az+h.bz)/2))].map(v=>+v.toFixed(1)));}
 fs.appendFileSync('over.txt',n+' halls '+k+' over '+JSON.stringify(o)+'\n');}catch(e){fs.appendFileSync('over.txt',n+' ERR '+e.message+'\n');}}
