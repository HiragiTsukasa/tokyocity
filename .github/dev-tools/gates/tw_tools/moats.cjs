const O = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/ofm.cjs'), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const area = (g) => { let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1]; return a / 2; };
const pir = (g, x, y) => { let c = false; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if ((g[i + 1] > y) !== (g[j + 1] > y) && x < (g[j] - g[i]) * (y - g[i + 1]) / (g[j + 1] - g[i + 1]) + g[i]) c = !c; return c; };
(async () => {
  const [x0, x1, y0, y1, min] = process.argv.slice(2).map(Number);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const t = await O.ofmTile(x, y); if (!t.water) continue;
    const names = (t.water_name || { features: [] }).features.filter(f => f.type === 1).map(f => [f.geom[0][0], f.geom[0][1], f.props.name]);
    for (const f of t.water.features) {
      if (f.props.class === 'swimming_pool') continue;
      for (const g of f.geom) {
        const a = area(g) * 0.485 * 0.485; if (a < (min || 2000)) continue;
        let cx = 0, cy = 0; for (let i = 0; i < g.length; i += 2) { cx += g[i]; cy += g[i + 1]; } cx /= g.length / 2; cy /= g.length / 2;
        const nm = names.filter(n => pir(g, n[0], n[1])).map(n => n[2]).join('|');
        console.log(x, y, String(f.props.class).padEnd(6), String(f.props.id || '-').padEnd(11), String(Math.round(a)).padStart(8), L.yToLat(y + cy / 4096, 14).toFixed(4), L.xToLon(x + cx / 4096, 14).toFixed(4), nm || '--', f.props.brunnel || '');
      }
    }
  }
})();
