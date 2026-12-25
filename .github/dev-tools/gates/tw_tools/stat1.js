const w = require('./w.js').load(), { list } = require('./watertiles.js');
let tot = { bodies: 0, shore: 0, ms: 0 }, comps = [], cls = {}, decks = 0, bridgeAreas = 0, k2 = 0, k2len = 0, border = 0;
for (const t of list) {
  const t0 = performance.now(); let d; try { d = w.tile(t.tx, t.ty); } catch (e) { console.log('FAIL', t.name, e.stack.split('\n').slice(0, 3).join(' | ')); continue; }
  const ms = performance.now() - t0, g = d.dbg; tot.ms += ms; tot.bodies += g.bodies.length; tot.shore += g.shore.length;
  for (const b of g.bodies) cls[b.cls] = (cls[b.cls] || 0) + 1;
  bridgeAreas += g.areas.filter(a => a.kind === 'bridge').length;
  const by = new Map();
  for (const R of g.decks) {
    decks++; if (R.deck === 2) { k2++; k2len += R.cum[R.n - 1]; }
    const c = g.dnodes[R.na].comp; let o = by.get(c); if (!o) by.set(c, o = { tile: t.name, len: 0, n: 0, wet: 0, anchors: 0, border: 0, cls: new Set(), kinds: new Set(), nodes: new Set() });
    o.len += R.cum[R.n - 1]; o.n++; for (let i = 0; i < R.wet.length; i += 2) o.wet += R.wet[i + 1] - R.wet[i]; o.cls.add(R.cls + (R.sub ? ':' + R.sub : '')); o.kinds.add(R.deck); o.nodes.add(R.na); o.nodes.add(R.nb);
  }
  for (const o of by.values()) { for (const n of o.nodes) { const q = g.dnodes[n]; if (q.border) o.border++; else if (q.deg === 1) o.anchors++; } if (o.border) border++; comps.push(o); }
}
console.log('tiles', list.length, 'ms per tile', (tot.ms / list.length).toFixed(1), tot, 'classes', cls, 'bridge areas', bridgeAreas);
console.log('deck pieces', decks, 'other ways over water', k2, 'mean len', (k2len / k2).toFixed(1), 'components', comps.length, 'touching tile border', border);
const hist = (arr, edges) => { const h = new Array(edges.length + 1).fill(0); for (const v of arr) { let i = 0; while (i < edges.length && v >= edges[i]) i++; h[i]++; } return edges.map((e, i) => '<' + e + ':' + h[i]).join(' ') + ' more:' + h[edges.length]; };
console.log('component length', hist(comps.map(c => c.len), [10, 20, 40, 80, 150, 300, 600, 1200, 3000]));
console.log('   with water   ', hist(comps.filter(c => c.wet > 0).map(c => c.len), [10, 20, 40, 80, 150, 300, 600, 1200, 3000]));
console.log('pieces per comp ', hist(comps.map(c => c.n), [2, 3, 5, 9, 17, 33]));
console.log('anchors per comp', hist(comps.map(c => c.anchors), [1, 2, 3, 5, 9, 17]));
console.log('no anchor at all', comps.filter(c => !c.anchors).length, 'of which on the border', comps.filter(c => !c.anchors && c.border).length);
console.log(comps.sort((a, b) => b.len - a.len).slice(0, 18).map(c => `${c.tile} len ${c.len.toFixed(0)} pieces ${c.n} wet ${c.wet.toFixed(0)} anchors ${c.anchors} border ${c.border} ${[...c.cls].join(',')}`).join('\n'));
