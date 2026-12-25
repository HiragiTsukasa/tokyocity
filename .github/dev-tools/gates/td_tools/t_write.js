// the walkers' instance matrices and colours against the former way of writing them
const { args, boot } = require('./lib.js'); const o = args(process.argv);
const src = require('fs').readFileSync('/tmp/claude-0/s/543019230490/scratchpad/td/edit/traffic_t8.js', 'utf8');
const wm = src.slice(src.indexOf('function wm('), src.indexOf('// the same for a body whose front')), a = src.indexOf('    // pedestrians\n    const ba'), b = src.indexOf('    this.pedBox.count = nb;');
let body = src.slice(a, b).replace('this.pedBox.instanceMatrix.array, bc = this.pedBox.instanceColor.array', 'BA, bc = BC').replace('this.pedHead.instanceMatrix.array, hc = this.pedHead.instanceColor.array', 'HA, hc = HC');
(async () => {
  const H = await boot(o.pos[0], o);
  console.log(await H.page.evaluate(([wm, body]) => {
    const G = window.__tw, T = G.traffic; G.noRender = true; const up = T.update.bind(T); T.update = () => {};
    const n1 = T.pedBox.instanceMatrix.array.length, n2 = T.pedHead.instanceMatrix.array.length, BA = new Float32Array(n1), BC = new Float32Array(T.pedBox.instanceColor.array.length), HA = new Float32Array(n2), HC = new Float32Array(T.pedHead.instanceColor.array.length);
    const old = new Function('BA', 'BC', 'HA', 'HC', 'S_OFF', wm + '\nconst bx = this._bx, bz = this._bz, time = this._time;\n' + body + '\nreturn [nb, nh];');
    let worst = 0, frames = 0, counts = 0, col = 0;
    for (let f = 0; f < 3000; f++) { up(1 / 60); if (f % 10) continue; const [nb, nh] = old.call(T, BA, BC, HA, HC, 0); frames++; if (nb !== T.pedBox.count || nh !== T.pedHead.count) counts++; const A = T.pedBox.instanceMatrix.array, B = T.pedHead.instanceMatrix.array; for (let i = 0; i < nb * 16; i++) worst = Math.max(worst, Math.abs(A[i] - BA[i])); for (let i = 0; i < nh * 16; i++) worst = Math.max(worst, Math.abs(B[i] - HA[i])); const C = T.pedBox.instanceColor.array, D = T.pedHead.instanceColor.array; for (let i = 0; i < nb * 3; i++) col = Math.max(col, Math.abs(C[i] - BC[i])); for (let i = 0; i < nh * 3; i++) col = Math.max(col, Math.abs(D[i] - HC[i])); }
    return JSON.stringify({ frames, boxes: T.pedBox.count, heads: T.pedHead.count, countsDiffer: counts, worstMatrixDifference: worst, worstColourDifference: col, phones: T.peds.filter((p) => p.phone).length });
  }, [wm, body]), 'errors', H.errs().length);
  await H.close();
})();
