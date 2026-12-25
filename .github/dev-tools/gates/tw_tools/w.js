// The game's tile worker in Node, with its water / deck records exposed as .dbg
const TW = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tw.js');
exports.load = (root) => TW.load({ root: root || '/home/user/tokyocity', patch: (s) => {
  const a = "kinds: KINDS.length, nums: packed.nums";
  if (!s.includes(a)) throw new Error('patch');
  return s.replace(a, "dbg: { bodies: bodies, shore: shore, decks: decks, dnodes: dnodes, roads: roads, waterAt: waterAt, TX0: TX0, TX1: TX1, TZ0: TZ0, TZ1: TZ1, seamRing: seamRing, areas: areas }, " + a);
} });
