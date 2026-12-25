// cross-section of everything known: node cross.mjs x,z,dx,dz  (from the place across, ±30 m)
import * as H from './h.mjs';
for (const a of process.argv.slice(2)) { const [x,z,dx,dz]=a.split(',').map(Number), P=await H.place(x+','+z,60), O={}; const l=Math.hypot(dx,dz); console.log('==',a);
 const c=P.cells.find(c=>x>=c.x0&&x<c.x1&&z>=c.z0&&z<c.z1); const o=[]; for(let e=-32;e<=32;e+=4){const X=x+dx/l*e,Z=z+dz/l*e; o.push(e+':'+P.B.hydro.groundAt(X,Z).toFixed(1));} console.log(' dem',o.join(' '));
 for(const c of P.cells) for(const rd of c.roads){ if(rd.tunnel) continue; const p=rd.pts; let s=0; for(let i=0;i+3<p.length;i+=2){const ex=p[i+2]-p[i],ez=p[i+3]-p[i+1],L=Math.hypot(ex,ez),den=ex*dz-ez*dx; if(Math.abs(den)>1e-9){const t=((x-p[i])*dz-(z-p[i+1])*dx)/den, u=((x-p[i])*ez-(z-p[i+1])*ex)/den*l; if(t>=0&&t<=1&&Math.abs(u)<34) console.log('  at',u.toFixed(1),rd.cls,rd.sub,'w',rd.width.toFixed(1),'pr',rd.pr?'k'+rd.pr.kind+' '+H.levels.profileY(rd.pr,rd.s0+s+t*L).toFixed(2):'-',rd.ey?'ey '+rd.ey[i/2].toFixed(2):'');} s+=L;}}
}
