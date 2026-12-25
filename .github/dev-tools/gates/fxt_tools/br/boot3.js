// boot3.js [name:lat:lon …] [--root DIR]: boots at three places, plays 3 s each (walks forward), zero errors wanted; a picture of each in fxt/shots/boot_*.png
const S = '/tmp/claude-0/s/543019230490/scratchpad', { start } = require(S + '/gate/tools/g.js');
const a = process.argv.slice(2), i0 = a.indexOf('--root'), root = i0 >= 0 ? a[i0 + 1] : S + '/wt/fix-tracks';
let P = a.filter((v) => v.split(':').length === 3); if (!P.length) P = ['tokyo:35.68140:139.76555', 'ogado:35.6938:139.7000', 'okutama:35.8094:139.0966'];
(async () => {
  const H = await start({ root, mobile: true }); let bad = 0;
  for (const p of P) {
    const [n, lat, lon] = p.split(':'), e0 = H.errs().length, t0 = Date.now();
    try {
      await H.boot(`autostart=1&nosave=1&lat=${lat}&lon=${lon}`, 300000);
      const s = await H.settle(150000, 3); await H.page.keyboard.down('w'); await H.page.waitForTimeout(3000); await H.page.keyboard.up('w');
      const st = await H.stat(); await H.shot(S + '/fxt/shots/boot_' + n + '.png');
      console.log(n, 'settled', s, 's', 'cells', st.cells, 'calls', st.calls, 'tris', st.tris, st.ward, st.town, 'pos', st.pos, 'errors', H.errs().length - e0, Math.round((Date.now() - t0) / 1000) + 's');
    } catch (e) { bad = 1; console.log(n, 'EXC', e.message.slice(0, 300)); }
  }
  console.log('errors', H.errs().length, H.errs().slice(0, 5).join(' | ')); await H.close(); process.exit(bad || H.errs().length ? 1 : 0);
})();
