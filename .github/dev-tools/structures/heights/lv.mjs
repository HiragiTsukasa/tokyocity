import * as H from './h.mjs';
const [x,z]=process.argv[2].split(',').map(Number), P=await H.place(x+','+z,40), S=(await import((process.env.ROOT||'/home/user/tokyocity')+'/js/streets.js?v=7')).Streets.prototype;
const seen=new Set(), o=S.divide?0:0; 
const _l=S._station; const c=P.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1);
S._station=function(W,i){ const y=_l.call(this,W,i), q=this._place(W,Math.min(i*2,W.len)); if(Math.hypot(q.x-x,q.z-z)<40&&!seen.has(W.rd.cls+q.x.toFixed(0)+','+q.z.toFixed(0))){seen.add(W.rd.cls+q.x.toFixed(0)+','+q.z.toFixed(0)); console.log(W.rd.cls,q.x.toFixed(0),q.z.toFixed(0),'level',y.toFixed(2),'centre',this._centre(W,Math.min(i*2,W.len)).toFixed(2),'dem',this.demY(q.x,q.z).toFixed(2),'rise',this.rise?this.rise(q.x,q.z,-99).toFixed(2):'-');} return y; };
await H.place(x+','+(z+0.01),1);
