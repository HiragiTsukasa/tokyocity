// The first program that runs (index.html). While three.js and the rest of the game are still being downloaded it starts the workers
// that build the map (js/celllink.js) and tells them where the game will begin (js/main.js goes by the same rules: the address, the saved
// position, 東京駅): their code, the map and the elevation data are on their way at once, and the first cells are being built. What they
// have to say is kept until the world is there (World.start).
import { CONFIG, QUALITY, defaultQuality } from './config.js?v=12';
import { lonLatToWorld } from './geo.js?v=12';
import { K, cellCoord, tilesInit } from './grid.js?v=12';
import { readSave } from './save.js?v=12';
import { CellLink } from './celllink.js?v=12';

/** The link to the builder of the map cells, already at work; null if something went wrong (js/world.js then makes its own). */
export let link = null;
try {
  const qs = new URLSearchParams(location.search), lat = parseFloat(qs.get('lat')), lon = parseFloat(qs.get('lon'));
  const save = (qs.get('nosave') !== '1' && readSave()) || {}, pos = save.pos && isFinite(save.pos.lat) && isFinite(save.pos.lon) ? save.pos : CONFIG.START;
  const at = isFinite(lat) && isFinite(lon) ? { lat, lon } : pos, p = lonLatToWorld(+at.lon, +at.lat);
  const R = (QUALITY[qs.get('q')] || QUALITY[save.quality] || QUALITY[defaultQuality()]).viewRadius;
  link = new CellLink();
  link.start();
  const g = cellCoord(p.x, p.z, {});
  link.ahead(tilesInit(), Math.floor(g.gx / K), Math.floor(g.gy / K));
  link.post({ type: 'want', n: 0, pts: [p.x, p.z, R], R, px: p.x, pz: p.z, here: true, waiting: true, round: 0,
    textured: typeof WebGL2RenderingContext !== 'undefined' });
} catch (e) { console.warn('[early]', e); }
