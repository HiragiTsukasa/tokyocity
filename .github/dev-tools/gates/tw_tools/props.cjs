// Which properties do the real water layers carry? node props.cjs
const O = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/ofm.cjs'), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const P = { '御茶ノ水': [35.7003, 139.765], '千鳥ヶ淵': [35.69, 139.7458], '桜田濠': [35.679, 139.7505], '日比谷濠': [35.6765, 139.7595], '市ヶ谷': [35.692, 139.7355], '吾妻橋': [35.71, 139.7985], '中目黒': [35.644, 139.699], '渋谷川': [35.6545, 139.7065], '不忍池': [35.712, 139.7705], 'お台場': [35.6298, 139.7745], '二子玉川': [35.6085, 139.626], '奥多摩湖': [35.7895, 139.047], '多摩湖': [35.763, 139.42], '井の頭池': [35.7, 139.575], '洗足池': [35.6005, 139.6915], '奥多摩渓流': [35.83, 139.08], '葛西': [35.637, 139.858], '江東': [35.6845, 139.827] };
(async () => {
  for (const [n, [la, lo]] of Object.entries(P)) {
    const tx = Math.floor(L.lonToX(lo, 14)), ty = Math.floor(L.latToY(la, 14));
    const t = await O.ofmTile(tx, ty);
    console.log('\n==', n, tx, ty, Object.keys(t).join(','));
    for (const ly of ['water', 'water_name', 'waterway']) {
      const c = {}; for (const f of (t[ly] || { features: [] }).features) {
        const p = Object.assign({}, f.props); for (const k of Object.keys(p)) if (/^name[:_]/.test(k) && k !== 'name:ja') delete p[k];
        const k = 't' + f.type + ' ' + JSON.stringify(p); c[k] = (c[k] || 0) + 1;
      }
      const a = Object.entries(c).sort((x, y) => y[1] - x[1]).slice(0, 14);
      console.log(' ', ly, a.length ? '' : '-'); for (const [k, v] of a) console.log('     ', v, k);
    }
  }
})();
