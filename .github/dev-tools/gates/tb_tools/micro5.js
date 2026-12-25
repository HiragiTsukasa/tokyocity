// are the vertices of a building contiguous within a mesh? span ratio = Σ(last − first + 1) / Σ(count), per place
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({});
  try {
    await H.boot(`autostart=1&nosave=1&q=${a[1] || 'mid'}&plateau=1&lat=${lat}&lon=${lon}` + (a[2] ? '&' + a[2] : ''), 300000);
    await H.settle(300000, 5);
    const r = await H.page.evaluate(() => {
      const pl = window.__tw.plateau; let span = 0, cnt = 0, meshes = 0, worst = 0, verts = 0, indexed = 0;
      for (const t of pl._shown) for (let k = 0; k < t.meshes.length; k++) {
        const bid = t.bids[k], nb = t.bld.length / 12, f = new Int32Array(nb).fill(-1), l = new Int32Array(nb), c = new Int32Array(nb);
        for (let v = 0; v < bid.length; v++) { const b = bid[v]; if (b >= nb) continue; if (f[b] < 0) f[b] = v; l[b] = v; c[b]++; }
        let s = 0, n = 0; for (let b = 0; b < nb; b++) if (c[b]) { s += l[b] - f[b] + 1; n += c[b]; }
        span += s; cnt += n; meshes++; verts += bid.length; if (t.meshes[k].geometry.index) indexed++; if (n && s / n > worst) worst = s / n;
      }
      return { meshes, indexed, verts, spanRatio: +(span / cnt).toFixed(3), worstMesh: +worst.toFixed(2) };
    });
    console.log(place, JSON.stringify(r));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
