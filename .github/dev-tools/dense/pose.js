// The game seen from where photographs were taken, several in one run of the browser. Only numbers here: place, direction and lens of each photograph.
//   node pose.js <checkout> <out dir> [name=value …]            (the checkout: an absolute path)
//     poses=<file>      default poses-shibuya.json beside this file: [{ n, size: [w, h], q: [x, y, z, heading, pitch, roll] (world, m and degrees), fov, px }, …]
//     only=39,06        these numbers alone;  part=1/2: the first half of them (a run has about 230 s)
//     look=dress,pub    which looks;  scale=1 (pixels of the picture);  q=mid, lite=0, extra=… as in shot.js
// px: how far, in thousandths of the height of the picture, the picked corners lie from where they should be (middle value); null: not measured.
// moved: metres the place was shifted along the line of sight, because in the game an entrance, a tree or a wall stands where he stood.
const S = require('./shot.js'), fs = require('fs'), path = require('path');
(async () => {
  const [root, out, ...r] = process.argv.slice(2);
  if (!out) { console.error(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(2); }
  const o = Object.fromEntries(r.map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
  let P = JSON.parse(fs.readFileSync(o.poses || path.join(__dirname, 'poses-shibuya.json'), 'utf8'));
  if (o.only) P = P.filter((p) => o.only.split(',').includes(p.n));
  if (o.part) { const [a, b] = o.part.split('/').map(Number); P = P.filter((p, i) => i % b === a - 1); }
  const scale = +o.scale || 1, H = await S.open(root, { size: '640x480', ...o, scale }); fs.mkdirSync(out, { recursive: true });
  console.log('settled', await H.settle(), H.time()); await H.hold();
  for (const l of (o.look || 'dress').split(',')) {
    await H.look(l === 'dress');
    for (const p of P) {
      if (H.time() > 215) { console.log('no time left for', p.n, l); continue; }
      await H.pg.setViewportSize({ width: p.size[0], height: p.size[1] }); await H.frames(2);
      await H.pg.evaluate(([p, scale]) => {
        const G = window.__tw, c = G.camera, [x, y, z, a, b, r] = p.q, k = Math.PI / 180;
        G.renderer.setPixelRatio(scale); c.position.set(x, y, z); c.rotation.order = 'YXZ'; c.rotation.set(b * k, -a * k, r * k);
        c.near = 0.3; c.fov = p.fov; c.aspect = p.size[0] / p.size[1]; c.updateProjectionMatrix(); c.updateMatrixWorld();
      }, [p, scale]);
      await H.frames(3); await new Promise((r) => setTimeout(r, 300)); await H.frames(1); await H.shot(path.join(out, p.n + '_' + l + '.png'));
    }
  }
  console.log(JSON.stringify(await H.info())); console.log('errors', H.errs.length, H.errs.slice(0, 3), H.time()); await H.end();
})().catch((e) => { console.error(e); process.exit(1); });
