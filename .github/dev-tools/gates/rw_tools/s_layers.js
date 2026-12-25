// drawn layers and what the game thinks at places: args x,z[,y]
module.exports = async (H, page, u, args) => {
  const L = args.filter((v) => /^-?[\d.]+,-?[\d.]+/.test(v)).map((s) => s.split(',').map(Number));
  const r = await page.evaluate((L) => L.map(([x, z, y]) => { const W = window.__tw.world, t = W.terrainY(x, z), q = window.__rw.layers(x, z, t - 3, t + 40), D = W._decksAt(x, z, y === undefined ? t : y, 0), o = {}; for (const k of ['top', 'street', 'slab', 'roof', 'deck', 'over']) { const v = D[k]; o[k] = v && typeof v === 'object' ? 'obj' : v; } return { x, z, terrain: +t.toFixed(2), layers: q.map((l) => [l.name, +l.y.toFixed(2), l.up]), decksAt: o, roofY: W.roofY ? W.roofY(x, z, y === undefined ? t : y) : null }; }), L);
  for (const e of r) console.log(JSON.stringify(e));
};
