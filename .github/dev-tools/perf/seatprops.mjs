// every small thing at the side of the street: does its foot reach the ground? ROOT=<checkout> node seatprops.mjs lat lon metres quality [list]
import {props} from './seatprops_rig.mjs'; const [la,lo,R,q,li]=process.argv.slice(2); const B=await props(+la,+lo,+R,q||'mid'); const P=B.P,W=B.W;
const N={1:'signal posts',2:'lamps',3:'poles',4:'vending',5:'signs, post boxes, bus stops',6:'trees',8:'guard rails',9:'hedges',10:'walls'}; const T={};const L=[];
P.recs.forEach(r=>{const it=r.items,c=r.cell;for(let o=0;o<it.length;o+=11){const k=it[o],t=T[k]=T[k]||{n:0,noSolid:0,hang:0,worst:-9,barely:0,high:0,corner:0};t.n++;const col=(m,a,b)=>{const V=[];if(m){const p=m.geometry.attributes.position.array;for(let i=a*3;i<b*3;i+=3)V.push([p[i]+c.ox,p[i+1],p[i+2]+c.oz]);}return V;};
 const V=col(r.solid,it[o+5],it[o+6]).concat(col(r.board,it[o+9],it[o+10])).filter(v=>isFinite(v[1])); if(!V.length){t.noSolid++;continue;}
 // lowest vertex over each 0.3 m square, and the ground there
 let lo=Infinity,v0;for(const v of V)if(v[1]<lo){lo=v[1];v0=v;}
 const g=(x,z)=>Math.max(W.terrainY(x,z),P._foot(x,z,it[o+4])); let a=lo-g(v0[0],v0[2]);
 if(a>1.2){t.high++;continue;}      // hangs on a wall or a post of its own: not a foot
 if(a>0.0){t.hang++;L.push([N[k],v0[0]|0,v0[2]|0,+a.toFixed(2)]);}else if(a>-0.1)t.barely++; t.worst=Math.max(t.worst,+a.toFixed(3));
 // the other corners of the foot: vertices within 0.12 m of the lowest (upright things) 
 for(const v of V)if(v[1]<lo+0.15){const d=v[1]-W.terrainY(v[0],v[2]);if(d>0.02&&v[1]-P._foot(v[0],v[2],it[o+4])>0.02){t.corner++;L.push([N[k]+' corner',v[0]|0,v[2]|0,+d.toFixed(2)]);break;}}
}});
console.log(la,lo,q);for(const k in T)console.log(' ',N[k]||k,JSON.stringify(T[k])); if(li)console.log(L.slice(0,+li).map(x=>x.join(' ')).join(' ; ')); process.exit(0);
