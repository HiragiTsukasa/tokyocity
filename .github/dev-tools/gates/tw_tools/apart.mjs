// places where a track and a way meet and neither is mapped as a bridge: difference of height
import { makeWorld, WT, K } from './wn.mjs';
for (const nm of process.argv.slice(2)) {
  const p = nm.includes(',') ? { name: nm, lat: +nm.split(',')[0], lon: +nm.split(',')[1] } : WT.list.find((q) => q.name === nm);
  const { W, at } = await makeWorld(), tile = await at(p.lat, p.lon, 1), tw = W.hydro.of(tile);
  let plain = 0, bridge = 0; const bad = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const R = W._records(tile, tile.tx * K + cx, tile.ty * K + cy), X = R.railCrossings;
    for (let i = 0; i < X.length; i += 8) {
      const c = X[i + 7], q = tw.crossing(c, X[i], X[i + 1]), g = W.hydro.groundAt(X[i], X[i + 1]);
      if (c >= 0) bridge++; else { plain++; if (q.apart) bad.push([X[i].toFixed(0), X[i + 1].toFixed(0), 'way ' + g.toFixed(1), 'track ' + q.y.toFixed(1), X[i + 6] ? 'path' : 'street', 'hw ' + X[i + 4].toFixed(1)].join(' ')); }
    }
  }
  console.log(nm, 'plain', plain, 'with bridge', bridge, 'plain apart', bad.length, bad.slice(0, 12).join(' | '));
}
process.exit(0);
