const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const H = await G.start({ mobile: true, dpr: 1 }), pg = H.page;
  await H.boot('autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=35.70010&lon=139.76420', 240000); await H.settle(240000, 4);
  const r = await pg.evaluate(() => {
    const G = window.__tw, W = G.world, P = G.plateau, t = P.tiles.get('13101:407'), i = 0, B = t.bld, o = 0, out = [];
    out.push('has take rule ' + P._shift.toString().includes('waterAt'), 'waterAt ' + typeof W.waterAt, 'seat ' + t.seat[i], 'true ' + P._trueY(t, i), 'how ' + t.how[i], 'glo ' + t.glo[i]);
    const base = P._trueY(t, i);
    for (let k = B[o + 8]; k < B[o + 8] + B[o + 9]; k++) { const x = t.segs[k * 4] + t.ox, z = t.segs[k * 4 + 1] + t.oz, c = W.cellAt(x, z); out.push([x.toFixed(1), z.toFixed(1), 'lat ' + c.lat.heightAt(x, z).toFixed(2), 'wet ' + W._wetAt(x, z), 'ring ' + !!W._waterRingAt(c, x, z), 'at ' + W.waterAt(c, x, z), 'cov ' + c.covered.length, 'lo/hi ' + t.runLo[k].toFixed(2) + ' ' + t.runHi[k].toFixed(2), 'dem ' + G.terrain.heightAt(x, z).toFixed(2), 'foot ' + t.segb[k]].join(' | ')); }
    return out;
  });
  console.log(r.join('\n')); await H.close(); process.exit(0);
})();
