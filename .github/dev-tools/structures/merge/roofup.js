// roofup.js name:lat:lon … [--shots]: what has been opened over and beside raised tracks: per model kind, posts, where they stand, what they touch
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const L = process.argv.slice(2).filter((a) => a[0] !== '-').map((a) => a.split(':')), H = await G.start({ mobile: true, dpr: 1 }); let first = true;
  for (const [n, lat, lon] of L) {
    if (first) { await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 400000); first = false; }
    else await H.page.evaluate(async (p) => { const g = await window.__gate_geo(), w = g.lonLatToWorld(p[1], p[0]), G = window.__tw, m = G.world.nearestWalkable(w.x, w.z) || w; G.player.teleport(m.x, m.z, 0, G.world.floorY(m.x, m.z) + 0.1); }, [+lat, +lon]);
    await H.page.waitForTimeout(3000); await H.settle(240000, 6);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, W = G.world, P = G.plateau, T = { models: 0, k1: 0, k2: 0, k3: 0, k4: 0, up: 0, upRoof: 0, posts: 0, upPosts: 0, onDeck: 0, pierce: 0, nan: 0, late: 0, look: 0 }, out = [];
      for (const t of P._shown) {
        if (t.late && t.late.length) T.late++; if (t.look) T.look++;
        if (t.liner) { const A = t.liner.geometry.attributes.position.array; for (let k = 0; k < A.length; k++) if (!Number.isFinite(A[k])) { T.nan++; break; } }
        if (t.cut) for (const [i, C] of t.cut) {
          T.models++; T['k' + C.kind]++;
          const o = i * 12, B = t.bld, R = C.roof, seat = t.seat[i], top = seat + B[o + 4]; let deck = -Infinity, use = C.bed ? P._railY(t, C.bed, i) : NaN;
          for (let u = 0.1; u < 1; u += 0.1) for (let v = 0.1; v < 1; v += 0.1) { const D = W._decksAt(B[o] + (B[o + 2] - B[o]) * u, B[o + 1] + (B[o + 3] - B[o + 1]) * v, undefined, 0, true); if (D.deck && D.deck.rail && D.top > deck) deck = D.top; }
          let on = 0, pierce = 0, np = R ? R.posts.length / 2 : 0;
          if (R && R.geo) for (let k = 0; k < np; k++) {
            const x = R.posts[k * 2] + t.ox, z = R.posts[k * 2 + 1] + t.oz; let lo = Infinity, hi = -Infinity; for (let j = k * 72; j < k * 72 + 72; j += 3) { lo = Math.min(lo, R.geo.pos[j + 1]); hi = Math.max(hi, R.geo.pos[j + 1]); }
            const D = W._decksAt(x, z, hi, 0, true); if (D.deck && Math.abs(D.top - lo) < 0.1) on++; else if (D.deck && D.top > lo + 0.5) pierce++;
          }
          T.posts += np; T.pierce += pierce; T.onDeck += on; if (C.up) { T.up++; T.upPosts += np; if (np) T.upRoof++; }
          if (deck > seat + 4) out.push([t.key.slice(-14) + '#' + i, 'kind ' + C.kind, C.up ? 'up' : '', 'at', ((B[o] + B[o + 2]) / 2).toFixed(0), ((B[o + 1] + B[o + 3]) / 2).toFixed(0), 'floor', seat.toFixed(1), 'highest rail', deck.toFixed(1), 'counts', use.toFixed(1), 'is', (C.y0 || 0).toFixed(1), 'top', top.toFixed(1), 'posts', np, 'on deck', on, 'through one', pierce, 'bands', C.bands ? C.bands.length : 0].join(' '));
        }
      }
      return [T, out.slice(0, 40)];
    });
    console.log(n, JSON.stringify(r[0]), 'errors', H.errs().length, H.errs().slice(0,2).join(' | ')); for (const l of r[1]) console.log('   ' + l);
  }
  await H.close(); process.exit(0);
})();
