// Is every house that the camera can show also "in sight" for js/plateau.js (_inSight: it follows new ground in the same picture)? Random houses and cameras,
// also when the camera turns by up to 15° and moves by up to 1 m before the picture:   node insight.mjs      (no browser)
import { V } from './ver.mjs';
const R = new URL('../../../', import.meta.url), T = await import(R + 'lib/three.module.min.js'), { Plateau } = await import(R + 'js/plateau.js?v=' + V(R.pathname.replace(/\/$/, '')));
const P = Object.create(Plateau.prototype), rnd = Math.random; let n = 0, seen = 0, ours = 0, missed = 0;
const cam = new T.PerspectiveCamera(60, 390 / 844, 0.3, 2000); cam.rotation.order = 'YXZ'; P.G = { camera: cam, scene: { fog: { far: 425 } } };
for (let k = 0; k < 400; k++) {
  cam.aspect = k & 1 ? 390 / 844 : 844 / 390; cam.position.set(rnd() * 1000, rnd() * 40, rnd() * 1000); cam.rotation.set((rnd() - 0.5) * 2, rnd() * 6.28, 0); P._px = cam.position.x + 3; P._pz = cam.position.z;
  const V = P._sight(), t = { bld: new Float32Array(12), seat: [0] }, B = t.bld;
  cam.rotation.y += (rnd() - 0.5) * 0.52; cam.position.x += rnd() * 1.4 - 0.7; cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const F = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (let i = 0; i < 500; i++) {
    const x = cam.position.x + (rnd() - 0.5) * 860, z = cam.position.z + (rnd() - 0.5) * 860, w = 4 + rnd() * 60, d = 4 + rnd() * 60, h = 3 + rnd() ** 3 * 150; B[0] = x; B[1] = z; B[2] = x + w; B[3] = z + d; B[4] = h; t.seat[0] = rnd() * 30;
    n++; const o = P._inSight(V, t, 0); if (o) ours++;
    const near = Math.hypot(Math.max(x - cam.position.x, 0, cam.position.x - x - w), Math.max(z - cam.position.z, 0, cam.position.z - z - d)) < 420;
    if (near && F.intersectsBox(new T.Box3(new T.Vector3(x, t.seat[0], z), new T.Vector3(x + w, t.seat[0] + h, z + d)))) { seen++; if (!o) missed++; }
  }
}
console.log(n, 'houses,', seen, 'in the picture,', ours, 'seated at once,', missed, 'missed'); process.exit(missed ? 1 : 0);
