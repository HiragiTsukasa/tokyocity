// classes of land in the map tiles over a box: node classes.cjs lat0,lon0 lat1,lon1
const O = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/ofm.cjs');
(async () => { const [a, b] = process.argv.slice(2, 4).map((s) => s.split(',').map(Number)); const n = {};
  for (const L of ['landuse', 'landcover', 'park', 'poi']) for (const f of await O.layerFeatures(L, a[1], a[0], b[1], b[0])) { if (L === 'poi' && !/worship|castle|attraction|museum/.test(f.props.class)) continue; const k = L + ' ' + f.props.class + (f.props.subclass ? '/' + f.props.subclass : '') + ' t' + f.type; n[k] = (n[k] || 0) + 1; }
  for (const k of Object.keys(n).sort((p, q) => n[q] - n[p])) console.log(n[k], k); })();
