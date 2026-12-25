module.exports = async (H, page, u, args) => {
  await require('./s_steps.js')(H, page, u, args);
  await u.cam('hole_a.png', -5950, 24, 2138, -5941, 15, 2130); await u.cam('hole_b.png', -5936, 19, 2140, -5943, 16, 2131);
  console.log(JSON.stringify(await page.evaluate(() => { const G = window.__tw, W = G.world, rw = window.__rw, o = []; for (let z = 2126; z <= 2137; z += 1) { const r = []; for (let x = -5950; x <= -5936; x += 1) { const t = W.terrainY(x, z), top = rw.top(x, z, t - 4, t + 0.6); r.push(t.toFixed(1) + (top === null || top === undefined ? '!' : Math.abs((top.y !== undefined ? top.y : top) - t) > 0.3 ? '*' : '')); } o.push(z + ': ' + r.join(' ')); } return o; }), null, 1));
};
