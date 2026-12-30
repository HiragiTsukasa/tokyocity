// Walking into the dressed buildings (?dense=1): draws the rooms of js/denseplan.js and answers where the player and his camera may be in them.
// Made and called by js/dense.js only; js/player.js and js/camera.js ask through G.dense. Contract: .github/dev-notes/dense/INTERIORS.md
export class Rooms {
  constructor(G, holder) { this.G = G; this.holder = holder; this.at = null; this.eyes = undefined; this.stats = { rooms: 0, drawn: 0, tris: 0, shut: 0 }; }
  /** The rooms of a tile have come on screen / are taken away with it. */
  placed(t, D) {}
  cleared(t, D) {}
  /** The compare button: false puts the player in front of the nearest door first. */
  show(on) {}
  setQuality(name) {}
  /** Once per frame, before the camera: who is where, doors, what is drawn. */
  update(dt) {}
  /** One step of the player → undefined (not the business of a room), { x, z } or null (no way). */
  hop(x, z, sx, sz, r, y) { return undefined; }
  /** The floor under x, z for somebody who comes from height y → a number, or undefined. */
  floor(x, z, y) { return undefined; }
  /** The player is in a room and wedged: puts him on the nearest free place → true when it was the business of a room. */
  loose(p, r, y) { return false; }
  materials() { return []; }
}
