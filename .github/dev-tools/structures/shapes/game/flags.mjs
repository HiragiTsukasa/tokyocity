// node flags.mjs : over all shipped tiles: columns of decks (not footbridges) by source of the bent and by what their foot stands in (flags of the data)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const S = globalThis.TWStruct, SH = globalThis.TWShapes, FL = SH.FLAG, disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null), store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 4 });
const files = fs.readdirSync(ROOT + 'data/struct').filter(f => /^14_\d+_\d+\.bin$/.test(f)), N = {}, add = (k) => { N[k] = (N[k] || 0) + 1; };
let tiles = 0;
for (const f of files) {
  const [, tx, ty] = f.match(/^14_(\d+)_(\d+)/).map(Number);
  {
    const t = await store.load(tx, ty); if (!t || !t.shapes) continue; tiles++; const T = t.shapes;
    for (let d = 0; d < T.count.decks; d++) { const D = T.deck(d); if (D.cls === 'foot') continue;
      for (let i = D.first; i < D.first + D.count; i++) { const b = T.bent(i); if (b.flags & FL.end || !b.cols.length) continue;
        for (const c of b.cols) { add('all'); add('src ' + b.src); add('kind ' + b.kind); if (c.flags & FL.road) { add('road'); add('road ' + b.src); add('road ' + D.cls); add('road kind ' + b.kind); if (b.flags & FL.median || c.flags & FL.median) add('road median'); } if (c.flags & FL.track) { add('track'); add('track ' + b.src); add('track kind ' + b.kind); } if (c.flags & FL.building) add('building'); if (c.flags & FL.water) add('water'); if (c.flags & FL.moved) add('moved'); if (c.flags & FL.narrow) add('narrow'); } } }
  }
}
console.log('tiles', tiles); for (const k of Object.keys(N).sort()) console.log(k, N[k]);
