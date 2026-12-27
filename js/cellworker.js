// The cell worker: runs the builder of the map cells (js/cellbuilder.js) beside the main thread. Started by js/celllink.js, which also
// connects it with the two workers its data comes from (js/tileworker.js, js/terrainworker.js).
// In:  { type: 'init', tiles, dem } (the lines to those two, or null), 'ping', and what CellBuilder.hear() takes.
// Out: 'hello' (it runs), 'pong', 'broken' (it cannot go on), and what the builder says (a cell packed by js/cellpack.js).
import { startBuilder } from './cellbuilder.js?v=7';
import { packCell } from './cellpack.js?v=7';
// (what those two import, and what that imports: named here, too, it is all asked for at once and not one layer after the other)
import './cellmesh.js?v=7';
import './spans.js?v=7';
import './platforms.js?v=7';
import './railhouses.js?v=7';
import './clearhouses.js?v=7';
import './leads.js?v=7';
import './housedata.js?v=7';
import './housetops.js?v=7';
import './signals.js?v=7';
import './entrances.js?v=7';
import './stairs.js?v=7';
import './waysteps.js?v=7';
import './footways.js?v=7';
import './lowways.js?v=7';
import './plates.js?v=7';
import './terraces.js?v=7';
import './skirts.js?v=7';
import './wallways.js?v=7';
import './terracedata.js?v=7';
import './water.js?v=7';
import './tracks.js?v=7';
import './beds.js?v=7';
import './streets.js?v=7';
import './terrain.js?v=7';
import './drape.js?v=7';
import './opening.js?v=7';
import './meshwriter.js?v=7';
import './surfaces.js?v=7';
import './levels.js?v=7';
import './lattice.js?v=7';
import './grid.js?v=7';
import './structdata.js?v=7';
import './structlevels.js?v=7';
import './structshapes.js?v=7';
import './walldata.js?v=7';
import './wallground.js?v=7';
import './wallsquares.js?v=7';
import './cellwalls.js?v=7';
import './wallfaces.js?v=7';
import './greenedge.js?v=7';
import './fill.js?v=7';
import './stationdata.js?v=7';

const SLICE = 12;        // ms of work between two looks at the messages
const LATER = 100;       // ms until it looks again whether something is due while something is on its way
let builder = null, timer = 0, asked = false, bad = 0;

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
  if (more) soon(); else if (bad || builder.waiting) timer = setTimeout(soon, LATER);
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
