// The cell worker: runs the builder of the map cells (js/cellbuilder.js) beside the main thread. Started by js/celllink.js, which also
// connects it with the two workers its data comes from (js/tileworker.js, js/terrainworker.js).
// In:  { type: 'init', tiles, dem } (the lines to those two, or null), 'ping', and what CellBuilder.hear() takes.
// Out: 'hello' (it runs), 'pong', 'broken' (it cannot go on), and what the builder says (a cell packed by js/cellpack.js).
import { startBuilder } from './cellbuilder.js?v=11';
import { packCell } from './cellpack.js?v=11';
// (what those two import, and what that imports: named here, too, it is all asked for at once and not one layer after the other)
import './cellmesh.js?v=11';
import './spans.js?v=11';
import './platforms.js?v=11';
import './railhouses.js?v=11';
import './clearhouses.js?v=11';
import './leads.js?v=11';
import './onward.js?v=11';
import './housedata.js?v=11';
import './housetops.js?v=11';
import './signals.js?v=11';
import './entrances.js?v=11';
import './stairs.js?v=11';
import './waysteps.js?v=11';
import './footways.js?v=11';
import './lowways.js?v=11';
import './plates.js?v=11';
import './terraces.js?v=11';
import './skirts.js?v=11';
import './wallways.js?v=11';
import './terracedata.js?v=11';
import './water.js?v=11';
import './tracks.js?v=11';
import './beds.js?v=11';
import './streets.js?v=11';
import './terrain.js?v=11';
import './drape.js?v=11';
import './opening.js?v=11';
import './meshwriter.js?v=11';
import './surfaces.js?v=11';
import './levels.js?v=11';
import './lattice.js?v=11';
import './grid.js?v=11';
import './structdata.js?v=11';
import './structlevels.js?v=11';
import './structshapes.js?v=11';
import './walldata.js?v=11';
import './wallground.js?v=11';
import './wallsquares.js?v=11';
import './cellwalls.js?v=11';
import './wallfaces.js?v=11';
import './greenedge.js?v=11';
import './fill.js?v=11';
import './stationdata.js?v=11';

const SLICE = 12;        // ms of work between two looks at the messages
const REST = 2500;       // ms without work until it gives back what only a build needs
const LATER = 100;       // ms until it looks again whether something is due while something is on its way
let builder = null, timer = 0, resting = 0, asked = false, bad = 0;

// (a message to itself: unlike a timer it is not held back)
const line = new MessageChannel();
line.port1.onmessage = () => { asked = false; work(); };
const soon = () => { if (!asked) { asked = true; clearTimeout(timer); line.port2.postMessage(0); } };

function work() {
  if (!builder) return;
  let more = false;
  try { more = builder.run(SLICE); bad = 0; } catch (e) {
    console.error('[world] cell worker', e);
    if (++bad > 3) { builder = null; self.postMessage({ type: 'broken', error: String((e && e.message) || e) }); return; }
  }
  if (more) { soon(); if (resting) { clearTimeout(resting); resting = 0; } return; }
  if (bad || builder.waiting) timer = setTimeout(soon, LATER);
  if (!resting) resting = setTimeout(() => { resting = 0; if (builder) builder.rest(); }, REST);
}
function send(m) {
  if (m.type !== 'cell') { self.postMessage(m); return; }
  const p = packCell(m.cell);
  self.postMessage({ type: 'cell', step: m.step, data: p.data, lats: p.lats }, p.transfer);
}
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'ping') { self.postMessage({ type: 'pong' }); return; }
  if (m.type === 'init') { builder = startBuilder({ send, wake: soon, tiles: m.tiles, dem: m.dem }); self.postMessage({ type: 'hello' }); }
  else if (builder) builder.hear(m);
  soon();
};
