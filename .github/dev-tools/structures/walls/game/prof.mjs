// ground of the game on lines through a place, beside the surveyed walls: prof.mjs lat,lon [half] [step]
import { place } from './h.mjs'; const [p,H,D]=[process.argv[2],+(process.argv[3]||40),+(process.argv[4]||8)];
const r=await place(p,H+40),at=(x,z)=>{for(const c of r.cells)if(x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1)return {h:c.lat.heightAt(x,z),dem:c.demY?c.demY(x,z):NaN,c};return {h:NaN,dem:NaN};};
for(const k of ['h'])for(let z=-H;z<=H;z+=D){let s='';for(let x=-H;x<=H;x+=D)s+=at(r.w.x+x,r.w.z+z)[k].toFixed(1).padStart(6);console.log(s);}
const T=r.cells[0].tileOf,W=T.walls;if(W){let n=0;W.each(r.w.x-H,r.w.z-H,r.w.x+H,r.w.z+H,(q)=>{n++;const L=W.look(q);if(n<25)console.log("wall",q,"mark",W.mark[q],"kind",W.kind[q],"bank",W.bank(q),"H",L.height.toFixed(1),"mat",L.material,"at",(W.P[W.first[q]*2]-r.w.x).toFixed(0),(W.P[W.first[q]*2+1]-r.w.z).toFixed(0));});console.log("walls",n);}
if(process.env.ROADS)for(const c of r.cells)for(const w of (c.roads||[]))console.log("road",w.cls,w.sub,w.name||"","br",w.bridge,"tun",w.tunnel,"l",w.layer,"at",(w.pts[0]-r.w.x).toFixed(0),(w.pts[1]-r.w.z).toFixed(0),"-",(w.pts[w.pts.length-2]-r.w.x).toFixed(0),(w.pts[w.pts.length-1]-r.w.z).toFixed(0));
