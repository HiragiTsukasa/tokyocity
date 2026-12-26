// steps between two points with all parts of the answer: node jw.mjs x,z,y,x2,z2,y2  (y = height of the feet, for the first place)
import { world } from './w.mjs';
for (const a of process.argv.slice(2)) { const [x,z,y,x2,z2]=a.split(',').map(Number); const {W,cells}=await world(x+','+z,60).catch(()=>world(x+','+z)); 
 const d=(X,Z,Y)=>{const D=W._decksAt(X,Z,Y,0); return JSON.stringify({top:+D.top.toFixed(2),low:D.low&&+(+D.low).toFixed(2),open:D.open,roof:+D.roof.toFixed(1),st:D.deck&&D.deck.stair,l:D.deck&&D.deck.l,g:+W.terrainY(X,Z).toFixed(2)});};
 console.log('from',x,z,y,d(x,z,y)); console.log('to  ',x2,z2,d(x2,z2,y),'floor',W.floorY(x2,z2,y).toFixed(2),'below',W.isBelow(x2,z2,y));
 const k=W._keep(x2,z2,y); console.log('keep',k&&{...k}, 'collide',{...W.collide(x2,z2,0.3,y)}); }
process.exit(0)
