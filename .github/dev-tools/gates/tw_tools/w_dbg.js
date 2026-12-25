// The game's tile worker in Node, with its water / deck records exposed as .dbg
const TW = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tw.js');
exports.load = (root) => TW.load({ root: root || '/home/user/tokyocity', patch: (s) => {
  const a = "kinds: KINDS.length, nums: packed.nums";
  if (!s.includes(a)) throw new Error('patch');
  const b = "      var wet = wetRuns(R), iv = [];\n"; if (!s.includes(b)) throw new Error('b');
  s = s.replace(b, b + "      if ((Math.abs(R.pts[0]+17013.4)<0.3 && Math.abs(R.pts[1]-1316.1)<0.3) || (Math.abs(R.pts[R.n*2-2]+17013.4)<0.3 && Math.abs(R.pts[R.n*2-1]-1316.1)<0.3)) { (self.DBG = self.DBG || []).push(['DBG', R.bridge, R.pts[0], R.pts[1], R.pts[R.n*2-2], R.pts[R.n*2-1], 'L', L, 'wet', wet.join(' '), 'hw', R.hw, R.sw, 'ends', ends.has(key(R.pts[0], R.pts[1])), ends.has(key(R.pts[R.n * 2 - 2], R.pts[R.n * 2 - 1]))].join(' ')); }\n");
  return s.replace(a, "dbg: { DBG: self.DBG, bodies: bodies, shore: shore, decks: decks, dnodes: dnodes, roads: roads, waterAt: waterAt, TX0: TX0, TX1: TX1, TZ0: TZ0, TZ1: TZ1, seamRing: seamRing, areas: areas }, " + a);
} });
