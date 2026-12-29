// Dressed buildings: the walls of some real models drawn anew from materials and parts instead of their photographs, for looking at the
// difference. Only with ?dense=1 in the address; js/main.js loads this file then, and js/plateau.js and js/props.js ask it at the places where
// they hold G.dense or this.dense. Without the switch none of this is there.
// Whatever goes wrong here (no data, no worker, a building that is not the one described) leaves the published building as it is.
// So far it holds the places only: nothing is changed.

class Dense {
  constructor(G) { this.G = G; this.shown = true; }
  /** The meshes of a tile have been built (p.built), in memory only: note its buildings that are described, send their walls off. */
  take(t, p) {}
  /** May this tile go on? false: its answer is still to come, ask again in the next frame. true: its walls are out and the new ones made, or it stays as published. */
  ready(p) { return true; }
  /** The tile p has been put on screen: its new meshes go into t.group, at the heights of t.seat. */
  placed(t, p) {}
  /** The meshes of a tile on screen are being released. */
  cleared(t) {}
  /** A tile that was built is thrown away before it came on screen. */
  dropped(p) {}
  /** Once per frame, after js/plateau.js. */
  update(dt) {}
  /** Does a dressed building stand at this place of a wall (world)? Then it has its own signs. */
  owns(x, z) { return false; }
  /** Is this house of the map to be left out, because something else stands there? */
  hides(b) { return false; }
  /** What will be drawn with, for the programs made behind the title. */
  materials() { return []; }
}

/** Starts it: sends off the request for the data and does not wait for it. → what js/main.js keeps as G.dense, or null */
export function start(G) { return new Dense(G); }
