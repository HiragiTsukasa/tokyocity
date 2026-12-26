import * as g from '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-levels/js/geo.js?v=7';
for(const a of process.argv.slice(2)){const [p,q]=a.split(',').map(Number);const w=g.lonLatToWorld(q,p);console.log(a,w.x.toFixed(1)+','+w.z.toFixed(1));}
