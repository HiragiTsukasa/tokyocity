// What the scene holds and what one frame draws, per object name. usage: ROOT=<checkout> node scenecmp.js <out.json>
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const H = await G.start({ mobile: false });
  try {
    await H.boot('autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=35.68140&lon=139.76555', 240000);
    console.log('booted'); const settle = await H.settle(420000, 8); await H.page.waitForTimeout(15000);
    await H.page.evaluate(() => {
      const G = window.__tw, S = G.scene, path = (o) => { const p = []; for (let q = o; q && q !== S; q = q.parent) p.unshift((q.name || q.type).replace(/[-\d.,:#/]+/g, '#')); return p.join('/') + (o.material ? ' <' + [].concat(o.material).map((m) => m.name || m.type).join('+') + '>' : ''); };
      const out = {}, seen = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
      S.traverse((o) => { if (!o.isMesh && !o.isLine && !o.isPoints) return; const k = path(o), e = out[k] || (out[k] = { n: 0, vis: 0, drawn: 0, tris: 0 }), g = o.geometry, c = g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0; e.n++; if (seen(o)) { e.vis++; e.tris += Math.round(Math.min(c, g.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1); }
        if (!o.__h) { o.__h = 1; const f = o.onBeforeRender; o.onBeforeRender = function () { e.drawn++; e.dt = (e.dt || 0) + Math.round(Math.min(c, g.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1); return f.apply(this, arguments); }; } });
      window.__sc = { out, f0: G.renderer.info.render.frame };
    });
    console.log('hooked after', settle); await H.page.waitForTimeout(4000);
    const r = await H.page.evaluate(() => { const G = window.__tw, i = G.renderer.info.render; return { frames: i.frame - window.__sc.f0, calls: i.calls, tris: i.triangles, out: window.__sc.out, pos: [G.player.pos.x, G.player.pos.y, G.player.pos.z], yaw: G.followCam.yaw, props: [G.props.queue.length, !!G.props._job] }; });
    r.settle = settle; r.errors = H.log.errors; fs.writeFileSync(process.argv[2], JSON.stringify(r)); await H.shot(process.argv[2] + '.png'); console.log(settle, r.frames, r.calls, r.tris, r.errors.length, r.props, r.yaw, r.pos.map((v) => +v.toFixed(2)).join());
  } catch (e) { console.log('ERR', e.message); }
  await H.close(); process.exit(0);
})();
