// top.js "name:x:z:height[:yaw:back]",…: pictures from above. ROOT, --q
const L = require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js'), G = L.G;
(async () => { const { worldToLonLat } = await import(process.env.ROOT + '/js/geo.js'); let H = null; for (const e of process.argv[2].split(',')) { const [n, x, z, h, yaw, back] = e.split(':').map((v, i) => i ? +v : v), ll = worldToLonLat(x, z);
  H = await G.start({ viewport: { width: 960, height: 640 } }); await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=${ll.lat}&lon=${ll.lon}`, 230000); await H.settle(200000, 4);
  await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill, #minimap, #stick { display: none !important }' });
  await H.page.evaluate(([x, z, h, yaw, back]) => { const G = window.__tw, c = G.camera, y = G.world.terrainY(x, z); G.followCam.update = () => {}; const a = (yaw || 0) * Math.PI / 180, b = back || 0.01; c.position.set(x - Math.sin(a) * b, y + h, z + Math.cos(a) * b); c.up.set(0, 1, 0); c.lookAt(x, y, z); c.updateMatrixWorld(); }, [x, z, h, yaw, back]); await H.page.waitForTimeout(1500);
  await H.shot(`/tmp/claude-0/s/543019230490/scratchpad/sd/shots/view/top_${n}.png`); console.log(n, 'err', H.errs().length); await H.close(); } process.exit(0); })();
