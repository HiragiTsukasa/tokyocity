// batch-table attributes of the buildings of a b3dm nearest to given lat,lon points (offline check of single buildings)
// usage: node bt.cjs <file.b3dm> <lat,lon> [<lat,lon> …]
const path = require('path');
const { decode, ecef2lla, toEcef } = require('/tmp/claude-0/s/543019230490/scratchpad/plateau/tools/decode.js');
(async () => {
  const f = process.argv[2], pts = process.argv.slice(3).map((s) => s.split(',').map(Number));
  const d = await decode(f), bt = d.r.bt;
  let n = d.r.ft.BATCH_LENGTH;
  const per = [];
  for (const p of d.prims) {
    const P = p.attrs.POSITION.a, B = (p.attrs._BATCHID || p.attrs._FEATURE_ID_0).a;
    for (let i = 0; i < p.nv; i++) {
      const e = toEcef(d.rtc, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), l = ecef2lla(...e), b = B[i] | 0;
      const s = per[b] || (per[b] = { hmin: 1e9, hmax: -1e9, lo: 0, la: 0, c: 0 });
      s.hmin = Math.min(s.hmin, l[2]); s.hmax = Math.max(s.hmax, l[2]); s.lo += l[0]; s.la += l[1]; s.c++;
    }
  }
  const keys = Object.keys(bt);
  console.log(path.basename(f), 'batch', n, 'attributes:', keys.join(' '));
  for (const [la, lo] of pts) {
    let best = -1, bd = 1e9;
    per.forEach((s, b) => { if (!s) return; const dd = Math.hypot((s.la / s.c - la) * 111000, (s.lo / s.c - lo) * 91000); if (dd < bd) { bd = dd; best = b; } });
    const s = per[best], row = {};
    for (const k of keys) { const v = bt[k]; if (Array.isArray(v)) row[k] = v[best]; }
    const pick = Object.fromEntries(Object.entries(row).filter(([k, v]) => v != null && v !== '' && /height|Height|zmin|zmax|storeys|usage|Usage|name|gml_id|class|lod|_x|_y|detailedUsage|buildingID|note|Note/.test(k)));
    console.log(` nearest to ${la},${lo}: batch ${best} (${bd.toFixed(1)} m away) ellipsoidal ${s.hmin.toFixed(2)}..${s.hmax.toFixed(2)} (model height ${(s.hmax - s.hmin).toFixed(2)})`, JSON.stringify(pick));
  }
})();
