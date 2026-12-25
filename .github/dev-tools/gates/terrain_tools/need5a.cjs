// Per tile: does dem5a add LAND that dem1a lacks?  (pixels 1a nodata & 5a valid; core = whole 3x3 neighbourhood is such)
const fs = require('fs'), L = require('./lib.cjs');
const T = JSON.parse(fs.readFileSync(L.ROOT + '/out/tokyo_z15.json', 'utf8')), R = JSON.parse(fs.readFileSync(L.ROOT + '/out/survey_ring.json', 'utf8'));
(async () => {
  const out = {}; const all = T.tiles.map(t => [t[0], t[1], 0]).concat(R.tiles.map(t => [t[0], t[1], 1]));
  for (const [x, y, ring] of all) {
    const [a1, a5, b5] = await Promise.all([L.demTile('dem1a_png', 15, x, y), L.demTile('dem5a_png', 15, x, y), L.demTile('dem5b_png', 15, x, y)]);
    const r = { ring, has1: a1 ? 1 : 0, has5: a5 ? 1 : 0, hasB: b5 ? 1 : 0, only5: 0, core5: 0, only1: 0, core1: 0, nod1: 0, nod5: 0, onlyB: 0, coreB: 0, nodAll: 0 };
    if (a1 || a5 || b5) {
      const m = new Uint8Array(65536), mb = new Uint8Array(65536), m1 = new Uint8Array(65536);
      for (let i = 0; i < 65536; i++) {
        const ok1 = a1 && !Number.isNaN(a1[i]), ok5 = a5 && !Number.isNaN(a5[i]), okB = b5 && !Number.isNaN(b5[i]);
        if (!ok1) r.nod1++; if (!ok5) r.nod5++;
        if (!ok1 && ok5) { r.only5++; m[i] = 1; }
        if (ok1 && !ok5) { r.only1++; m1[i] = 1; }
        if (!ok1 && !ok5 && okB) { r.onlyB++; mb[i] = 1; }
        if (!ok1 && !ok5 && !okB) r.nodAll++;
      }
      const core = (mm) => { let c = 0; for (let j = 1; j < 255; j++) for (let i = 1; i < 255; i++) { const k = j * 256 + i; if (mm[k] && mm[k - 1] && mm[k + 1] && mm[k - 256] && mm[k + 256] && mm[k - 257] && mm[k - 255] && mm[k + 255] && mm[k + 257]) c++; } return c; };
      r.core5 = core(m); r.coreB = core(mb); r.core1 = core(m1);
    } else r.nodAll = 65536;
    out[x + '/' + y] = r;
  }
  fs.writeFileSync(L.ROOT + '/out/need5a.json', JSON.stringify(out));
  const both = Object.values(out).filter(r => r.has1 && r.has5);
  const bins = [0, 1, 5, 10, 20, 50, 100, 500, 2000, 1e9];
  const hist = (key) => bins.slice(0, -1).map((b, i) => `${b}..${bins[i + 1] === 1e9 ? '' : bins[i + 1] - 1}: ${both.filter(r => r[key] >= b && r[key] < bins[i + 1]).length}`).join(' | ');
  console.log('tiles with both 1a & 5a:', both.length);
  console.log('only5 (1a nodata, 5a valid) px/tile  :', hist('only5'));
  console.log('core5 (3x3 block all only-5a) px/tile:', hist('core5'));
  console.log('only1 px/tile                        :', hist('only1'));
  console.log('core1 px/tile                        :', hist('core1'));
  const tot5 = both.reduce((s, r) => s + r.only5, 0), totc = both.reduce((s, r) => s + r.core5, 0);
  console.log('sum only5', tot5, 'sum core5', totc);
  for (const th of [1, 4, 9, 16, 25, 50]) { const sel = both.filter(r => r.core5 >= th); console.log(`core5 >= ${th}: ${sel.length} tiles (${(100 * sel.length / both.length).toFixed(1)}%), they hold ${(100 * sel.reduce((s, r) => s + r.core5, 0) / totc).toFixed(1)}% of core px`); }
  const b = Object.entries(out).filter(([k, r]) => r.hasB); console.log('5b tiles', b.map(([k, r]) => k + ' onlyB ' + r.onlyB + ' coreB ' + r.coreB + ' ring ' + r.ring).join(' ; '));
})();
