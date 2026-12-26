// node ll.mjs lat lon | node ll.mjs -w x z
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
const g = await import(ROOT + 'js/geo.js'); const a = process.argv.slice(2);
if (a[0] === '-w') { const r = g.worldToLonLat(+a[1], +a[2]); console.log(JSON.stringify(r)); } else { const r = g.lonLatToWorld(+a[1], +a[0]); console.log(JSON.stringify(r)); }
