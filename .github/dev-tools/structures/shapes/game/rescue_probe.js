// node dbg6.js lat lon X Z [R] : the rescue of a wedged walker (js/player.js _free) around closed rooms: the walker is put on every metre
// of a square around (X, Z); where he cannot get 0.8 m away, the rescue is called: it must not leave him inside a closed room.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, X, Z, R = 14] = process.argv.slice(2), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    const r = await pg.evaluate(([X, Z, R]) => {
      const G = window.__tw, w = G.world, P = G.player, o = { points: 0, inRoom: 0, wedged: 0, wedgedInRoom: 0, freedOut: 0, freedIntoRoom: 0, stayed: 0, list: [] };
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const x = X + dx, z = Z + dz, y = w.groundY(x, z), room = w._inShut(x, z, y);
        o.points++; if (room) o.inRoom++;
        if (P._canLeave(x, z, y, 0.8, 0)) continue;
        o.wedged++; if (room) o.wedgedInRoom++;
        P.pos.x = x; P.pos.z = z; P.terrainY = y; P._free(0);
        const nx = P.pos.x, nz = P.pos.z, moved = Math.hypot(nx - x, nz - z), into = w._inShut(nx, nz, w.groundY(nx, nz));
        if (moved < 0.01) o.stayed++; else if (into) { o.freedIntoRoom++; if (o.list.length < 8) o.list.push([x, z, +nx.toFixed(1), +nz.toFixed(1), room]); } else o.freedOut++;
      }
      return o;
    }, [+X, +Z, +R]);
    console.log(JSON.stringify(r)); console.log('errors', H.errs().length);
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
