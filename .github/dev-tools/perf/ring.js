// Does the skyline look the same in two checkouts, all round? The clouds stand still, 36 views in steps of 10 degrees, each with and without the skyline.
//   node ring.js <root dir under perfab> <place> <low|mid|high> <out dir> [models: 0|1]   → <out>/<place>_<q>_<models>_<yaw>[_no].png
//   node ring.js cmp <dir a> <dir b>         → per place the largest share of pixels that differ, and how much of it is the skyline (it differs with it and not without it)
const A = process.argv.slice(2), fs = require('fs'), path = require('path');
if (A[0] === 'cmp') { console.log(require('child_process').execFileSync('python3', ['-c', `
import sys,os,collections
from PIL import Image,ImageChops
a,b=sys.argv[1:3]
def diff(f):
    A=Image.open(os.path.join(a,f)).convert('RGB');B=Image.open(os.path.join(b,f)).convert('RGB');r,g,bl=ImageChops.difference(A,B).split();return ImageChops.lighter(ImageChops.lighter(r,g),bl)
R=collections.defaultdict(list)
for f in sorted(os.listdir(a)):
    if f.endswith('_no.png') or not f.endswith('.png') or f.startswith('diff') or not os.path.exists(os.path.join(b,f)): continue
    D=diff(f);N=diff(f[:-4]+'_no.png');n=D.size[0]*D.size[1];h=D.histogram()
    S=ImageChops.multiply(D.point(lambda v:255 if v else 0),N.point(lambda v:0 if v else 255));own=ImageChops.multiply(D,S);k=own.histogram()
    R[f.rsplit('_',1)[0]].append((sum(k[1:]),sum(k[4:]),max(i for i in range(256) if k[i]),sum(h[1:]),sum(h[9:]),n,f,S.getbbox()))
    if sum(k[1:]): own.point(lambda v:min(255,v*8)).save(os.path.join(b,'diff_'+f))
for p,l in R.items():
    w=max(l); print('%-22s views %d | skyline alone: views with a difference %d, worst %d px (%.3f%%), of them more than 3/255: %d, max %d, %s %s | all: worst %.3f%% of pixels >0, %.3f%% >8'%(p,len(l),sum(x[0]>0 for x in l),w[0],100*w[0]/w[5],w[1],max(x[2] for x in l),w[6],w[7],max(100*x[3]/x[5] for x in l),max(100*x[4]/x[5] for x in l)))
`, A[1], A[2]], { maxBuffer: 1e8 }).toString()); process.exit(0); }
const { open, sleep, settle, PL } = require('./lib.js'), [root, place, q, out, models = '0'] = A;
(async () => {
  fs.mkdirSync(out, { recursive: true }); const { pg, errs, end } = await open(root, PL[place], q, models === '1' ? {} : { extra: '&plateau=0' });
  await pg.evaluate(() => { const G = window.__tw; for (const k of ['traffic', 'player', 'followCam', 'props']) G[k].update = () => {}; G.scene.traverse((m) => { if (m.isInstancedMesh && G.traffic && [G.traffic.pedBox, G.traffic.pedHead, G.traffic.trainMesh, G.traffic.cabMesh, G.traffic.beamMesh, G.traffic.wayMesh, ...(G.traffic.carMeshes || [])].includes(m)) m.visible = false; }); if (G.player.object3D) G.player.object3D.visible = false; const c = G.camera, P = G.player.pos; c.position.set(P.x, G.world.terrainY(P.x, P.z) + 2.6, P.z); c.rotation.order = 'YXZ'; });
  await sleep(2500); await settle(pg, 15000, 2500);
  for (let i = 0; i < 36; i++) {
    const two = await pg.evaluate((i) => {
      const G = window.__tw, c = G.camera, R = G.renderer, S = G.skyline, U = S.U; G.sky._uniforms.uTime.value = 100; if (i === 0) window.__sk = [G.world.terrainY(G.player.pos.x, G.player.pos.z), S._want]; U.uGround.value = window.__sk[0]; U.uCity.value = window.__sk[1]; G.scene.fog.color.r = U.uCity.value; G.scene.fog.color.g = U.uGround.value;
      c.rotation.set(0.12, -i * Math.PI / 18, 0); c.updateMatrixWorld(); if (G.player.object3D) G.player.object3D.visible = false; const v = S.mesh.visible, r = []; for (const on of [v, false]) { S.mesh.visible = on; R.render(G.scene, c); r.push(R.domElement.toDataURL('image/png')); } S.mesh.visible = v; return [r, S.count, v]; }, i);
    const nm = `${place}_${q}_${models}_${String(i * 10).padStart(3, '0')}`; two[0].forEach((d, k) => fs.writeFileSync(path.join(out, nm + (k ? '_no' : '') + '.png'), Buffer.from(d.split(',')[1], 'base64'))); if (!i) console.log(root, place, q, 'triangles of the ring', two[1], 'shown', two[2]);
  }
  console.log(root, place, q, 'errors', errs.length, errs.slice(0, 2)); await end();
})().catch((e) => { console.error(e); process.exit(1); });
