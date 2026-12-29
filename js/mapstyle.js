// Style and symbols of the fast-travel map (js/mapview.js). The map is drawn from the same OpenFreeMap vector tiles
// (OpenMapTiles schema, © OpenStreetMap contributors) as the 3D world, in the colours of the minimap.
// There is no sprite sheet and no glyph server: labels are rendered on the device from its own Japanese font
// (MapLibre draws every glyph locally when a style names no `glyphs` URL), symbols are drawn on a canvas on demand.
import { CONFIG } from './config.js?v=10';
import { lonLatToWorld, LON0, LAT0 } from './geo.js?v=10';

export const SRC = 'ofm';
const FONT = ['Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic UI', 'Meiryo'];
// the first name only sets the weight (MapLibre reads "Bold" out of it); the device font is one of the following
const BOLD = ['Tokyo Walk Bold', ...FONT];
const COL = {
  land: '#ece8de', green: '#cfe4bd', wood: '#bcd8a8', farm: '#e3e6c6', sand: '#efe6c4', water: '#a5cdea', bldg: '#d6cfc2', bldgLine: '#c3bbac',
  casing: '#b9b2a4', minor: '#ffffff', mid: '#fff6c9', major: '#ffd98a', motorway: '#f3a96c', path: '#fbf8f0', rail: '#6b7280', railDash: '#f2f2f2',
  outside: 'rgba(74, 84, 100, 0.36)', border: '#7b5ea7', text: '#28364a', textSub: '#566273', halo: 'rgba(255, 255, 255, 0.92)',
  station: '#123a73', landmark: '#8a2b12', lm: '#ff6a4a', ok: '#1f9d55',
};
const NAME = ['coalesce', ['get', 'name:ja'], ['get', 'name']];
const LINE = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const AREA = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
const ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'path', 'busway', 'raceway'];
const isRoad = ['match', ['get', 'class'], ROADS, true, false];
const brunnel = (v) => (v ? ['==', ['get', 'brunnel'], v] : ['match', ['get', 'brunnel'], ['bridge', 'tunnel'], false, true]);

// carriageway width on screen (px) by zoom and class; from zoom 16 the widths are true to scale
const W_STOPS = [8, 10, 12, 13, 14, 15, 16, 17, 18];
const W = {
  motorway: [1.0, 1.6, 2.6, 3.4, 4.6, 8.0, 14, 27, 54],
  major: [0.7, 1.2, 2.2, 3.0, 4.2, 7.5, 14, 27, 54],
  mid: [0, 0.7, 1.4, 2.2, 3.2, 5.5, 9.5, 18, 36],
  minor: [0, 0, 0.6, 1.0, 1.8, 3.2, 5.5, 11, 22],
  service: [0, 0, 0, 0.4, 0.9, 1.8, 3.6, 7, 14],
  path: [0, 0, 0, 0, 0.7, 1.1, 1.8, 3, 5.5],
};
function roadWidth(casing) {
  const out = ['interpolate', ['linear'], ['zoom']];
  W_STOPS.forEach((z, i) => {
    // outline: main roads at every zoom, back streets only at street level (a mesh of outlines would bury the overview)
    const big = casing ? (z < 12 ? 0.9 : z < 15 ? 1.6 : 2.2) : 0, small = casing ? (z < 14 ? 0 : z < 15 ? 1.2 : 2) : 0;
    const v = (k, add) => (W[k][i] > 0 ? W[k][i] + add : 0);
    out.push(z, ['*', ['match', ['get', 'ramp'], 1, 0.62, 1], ['match', ['get', 'class'],
      'motorway', v('motorway', big), ['trunk', 'primary'], v('major', big), ['secondary', 'tertiary', 'busway', 'raceway'], v('mid', big),
      'minor', v('minor', small), ['service', 'track'], v('service', small), v('path', 0)]]);
  });
  return out;
}
const roadColor = ['match', ['get', 'class'], 'motorway', COL.motorway, ['trunk', 'primary'], COL.major,
  ['secondary', 'tertiary', 'busway', 'raceway'], COL.mid, ['minor', 'service', 'track'], COL.minor, COL.path];
// drawing order inside one layer: footpaths below streets below main roads below expressways
const roadOrder = ['match', ['get', 'class'], 'motorway', 8, 'trunk', 7, 'primary', 6, 'secondary', 5, 'tertiary', 4, 'minor', 3, ['service', 'track'], 2, 1];
const zoomIn = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
// the same, every value multiplied by a per-feature factor (the zoom must stay the outermost expression)
const zoomBy = (k, ...stops) => ['interpolate', ['linear'], ['zoom'], ...stops.map((v, i) => (i % 2 ? ['*', k, v] : v))];

function roadLayers(prefix, filter, opt = {}) {
  const base = { type: 'line', source: SRC, 'source-layer': 'transportation' };
  const f = ['all', LINE, isRoad, filter];
  const out = [];
  if (!opt.noCasing) {
    out.push({ ...base, id: prefix + '-casing', filter: ['all', f, ['!=', ['get', 'class'], 'path']],
      layout: { 'line-cap': opt.butt ? 'butt' : 'round', 'line-join': 'round', 'line-sort-key': roadOrder },
      paint: { 'line-color': opt.casing || COL.casing, 'line-width': roadWidth(true), 'line-opacity': opt.opacity || 1 } });
  }
  out.push({ ...base, id: prefix, filter: f,
    layout: { 'line-cap': opt.butt ? 'butt' : 'round', 'line-join': 'round', 'line-sort-key': roadOrder },
    paint: { 'line-color': roadColor, 'line-width': roadWidth(false), 'line-opacity': opt.opacity || 1 } });
  return out;
}
function railLayers(prefix, filter, opt = {}) {
  const base = { type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 8 };
  const f = ['all', LINE, ['match', ['get', 'class'], ['rail', 'transit'], true, false], filter];
  // sidings and yard tracks only when zoomed in
  const main = ['any', ['!', ['has', 'service']], ['>=', ['zoom'], 14]];
  const w = zoomIn(8, 0.8, 12, 1.6, 14, 2.6, 16, 4.2, 18, 7);
  if (opt.tunnel) {
    return [{ ...base, id: prefix, minzoom: 11, filter: ['all', f, main], layout: { 'line-cap': 'butt' },
      paint: { 'line-color': COL.rail, 'line-opacity': 0.5, 'line-width': zoomIn(11, 0.9, 14, 1.6, 17, 3), 'line-dasharray': [3, 2] } }];
  }
  return [
    { ...base, id: prefix, filter: ['all', f, main], layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': COL.rail, 'line-width': w } },
    { ...base, id: prefix + '-dash', minzoom: 12, filter: ['all', f, main, ['==', ['get', 'class'], 'rail']], layout: { 'line-cap': 'butt' },
      paint: { 'line-color': COL.railDash, 'line-width': zoomIn(12, 0.7, 14, 1.3, 16, 2.2, 18, 4), 'line-dasharray': [4, 4] } },
  ];
}
const label = (size, color, extra = {}) => ({
  layout: { 'text-field': NAME, 'text-font': extra.bold ? BOLD : FONT, 'text-size': size, 'text-max-width': 9, 'text-padding': 3, ...(extra.layout || {}) },
  paint: { 'text-color': color, 'text-halo-color': COL.halo, 'text-halo-width': 1.5, ...(extra.paint || {}) },
});

/** The complete style. `data` = { outside, border, wardLines, stations, landmarks } GeoJSON collections. */
export function buildStyle(data) {
  const v = (id, type, sourceLayer, rest) => ({ id, type, source: SRC, 'source-layer': sourceLayer, ...rest });
  const layers = [
    { id: 'bg', type: 'background', paint: { 'background-color': COL.land } },
    v('park', 'fill', 'park', { filter: AREA, paint: { 'fill-color': '#b9d9a4', 'fill-opacity': 0.22 } }),
    v('landuse', 'fill', 'landuse', { filter: ['match', ['get', 'class'], ['cemetery', 'school', 'university', 'college', 'kindergarten', 'hospital', 'stadium', 'pitch', 'track', 'playground', 'railway', 'industrial', 'military', 'zoo', 'theme_park'], true, false],
      paint: { 'fill-color': ['match', ['get', 'class'], ['pitch', 'track', 'playground', 'stadium', 'zoo', 'theme_park'], '#d6e6bf', 'cemetery', '#d9e2cf',
        ['school', 'university', 'college', 'kindergarten'], '#efe6cf', 'hospital', '#f3e2dc', 'railway', '#dedad3', '#e3ded4'], 'fill-opacity': 0.8 } }),
    v('landcover', 'fill', 'landcover', { filter: ['match', ['get', 'class'], ['wood', 'grass', 'farmland', 'sand', 'wetland'], true, false],
      paint: { 'fill-color': ['match', ['get', 'class'], 'wood', COL.wood, 'farmland', COL.farm, 'sand', COL.sand, 'wetland', '#c5dfcf', COL.green], 'fill-opacity': zoomIn(8, 0.7, 13, 0.9) } }),
    v('water', 'fill', 'water', { filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': COL.water } }),
    v('waterway', 'line', 'waterway', { minzoom: 10, filter: ['all', LINE, ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round' },
      paint: { 'line-color': COL.water, 'line-width': zoomBy(['match', ['get', 'class'], ['river', 'canal'], 1, 0.55], 10, 0.8, 14, 2.2, 17, 6) } }),
    v('aeroway-area', 'fill', 'aeroway', { minzoom: 10, filter: AREA, paint: { 'fill-color': '#e2ded6' } }),
    v('aeroway-line', 'line', 'aeroway', { minzoom: 10, filter: ['all', LINE, ['match', ['get', 'class'], ['runway', 'taxiway'], true, false]],
      paint: { 'line-color': '#d2cdc3', 'line-width': zoomBy(['match', ['get', 'class'], 'runway', 1, 0.3], 10, 1.5, 13, 9, 15, 34, 17, 120) } }),
    v('building', 'fill', 'building', { minzoom: 14, paint: { 'fill-color': COL.bldg, 'fill-opacity': zoomIn(14, 0, 14.6, 1), 'fill-outline-color': COL.bldgLine } }),
    v('road-area', 'fill', 'transportation', { minzoom: 13, filter: ['all', AREA, ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'fill-color': COL.path, 'fill-outline-color': COL.casing } }),
    ...roadLayers('tunnel', brunnel('tunnel'), { noCasing: true, opacity: 0.45, butt: true }),
    ...railLayers('tunnel-rail', brunnel('tunnel'), { tunnel: true }),
    ...roadLayers('road', brunnel(null)),
    ...railLayers('rail', brunnel(null)),
    ...roadLayers('bridge', brunnel('bridge'), { butt: true, casing: '#a59d8e' }),
    ...railLayers('bridge-rail', brunnel('bridge')),
    // ---- where Tokyo ends
    { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': COL.outside, 'fill-antialias': false } },
    v('admin-7', 'line', 'boundary', { minzoom: 12, filter: ['all', ['>=', ['get', 'admin_level'], 5], ['<=', ['get', 'admin_level'], 7], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': COL.border, 'line-opacity': 0.55, 'line-width': zoomIn(12, 0.9, 16, 1.6), 'line-dasharray': [4, 2.5] } }),
    v('admin-4', 'line', 'boundary', { minzoom: 12, filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': COL.border, 'line-opacity': 0.85, 'line-width': zoomIn(12, 1.8, 16, 3) } }),
    { id: 'ward-lines', type: 'line', source: 'ward-lines', maxzoom: 12, paint: { 'line-color': COL.border, 'line-opacity': zoomIn(8, 0.22, 11, 0.45), 'line-width': zoomIn(8, 0.5, 12, 0.9) } },
    { id: 'tokyo-border', type: 'line', source: 'border', maxzoom: 12, layout: { 'line-join': 'round' }, paint: { 'line-color': COL.border, 'line-opacity': 0.85, 'line-width': zoomIn(8, 1.2, 12, 1.8) } },
    // ---- labels of the map itself
    v('water-name', 'symbol', 'water_name', { minzoom: 9, filter: ['!', LINE], ...label(zoomIn(9, 11, 14, 13), '#3a6f9c', { layout: { 'text-letter-spacing': 0.1 } }) }),
    v('water-name-line', 'symbol', 'water_name', { minzoom: 11, filter: LINE, ...label(zoomIn(11, 10.5, 14, 12.5), '#3a6f9c', { layout: { 'symbol-placement': 'line', 'symbol-spacing': 360, 'text-letter-spacing': 0.1 } }) }),
    v('waterway-name', 'symbol', 'waterway', { minzoom: 13, filter: ['all', LINE, ['has', 'name']], ...label(zoomIn(13, 10.5, 16, 12.5), '#3a6f9c', { layout: { 'symbol-placement': 'line', 'symbol-spacing': 360, 'text-letter-spacing': 0.1 } }) }),
    v('road-name', 'symbol', 'transportation_name', { minzoom: 14, filter: ['all', LINE, ['any', ['match', ['get', 'class'], ['trunk', 'primary', 'secondary', 'tertiary'], true, false], ['>=', ['zoom'], 16]]],
      ...label(zoomIn(14, 10.5, 17, 12.5), '#6f6453', { layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-letter-spacing': 0.06, 'text-max-angle': 30 }, paint: { 'text-halo-width': 1.3 } }) }),
    v('peak', 'symbol', 'mountain_peak', { minzoom: 10, filter: ['all', ['==', ['get', 'class'], 'peak'], ['has', 'name'], ['any', ['<=', ['get', 'rank'], 1], ['>=', ['zoom'], 12]]],
      ...label(11.5, '#7a5a34', { layout: { 'text-field': ['format', '▲ ', { 'font-scale': 0.72 }, NAME, {}, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], ''], { 'font-scale': 0.82 }], 'symbol-sort-key': ['get', 'rank'] } }) }),
    v('poi', 'symbol', 'poi', { minzoom: 15, filter: ['all', ['has', 'name'],
      ['match', ['get', 'class'], ['park', 'attraction', 'castle', 'stadium', 'museum', 'art_gallery', 'library', 'college', 'school', 'hospital', 'town_hall', 'place_of_worship', 'zoo', 'aquarium', 'theme_park', 'theatre', 'cinema', 'golf', 'cemetery', 'lodging', 'monument', 'harbor', 'swimming', 'shop'], true, false],
      ['any', ['match', ['get', 'class'], 'shop', ['match', ['get', 'subclass'], ['mall', 'department_store', 'supermarket'], true, false], true], false],
      ['<=', ['get', 'rank'], ['step', ['zoom'], 2, 16, 6, 17, 30]]],
      ...label(zoomIn(15, 10.5, 17, 12), ['match', ['get', 'class'], ['park', 'golf', 'cemetery', 'zoo'], '#3f7a3a', '#6b5a4a'], { layout: { 'symbol-sort-key': ['get', 'rank'], 'text-max-width': 8 }, paint: { 'text-halo-width': 1.3 } }) }),
    v('aerodrome', 'symbol', 'aerodrome_label', { minzoom: 9.5, maxzoom: 15, filter: ['has', 'name'], ...label(zoomIn(9.5, 11, 13, 13.5), '#5b4f8a', { bold: true }) }),
    v('place-block', 'symbol', 'place', { minzoom: 14.6, filter: ['==', ['get', 'class'], 'neighbourhood'], ...label(zoomIn(14.6, 10.5, 17, 12.5), COL.textSub, { layout: { 'symbol-sort-key': ['get', 'rank'] } }) }),
    v('place-town', 'symbol', 'place', { minzoom: 12.5, filter: ['match', ['get', 'class'], ['quarter', 'suburb', 'hamlet', 'isolated_dwelling', 'island'], true, false],
      ...label(zoomIn(12.5, 11, 16, 14), '#4a5667', { bold: true, layout: { 'symbol-sort-key': ['get', 'rank'], 'text-letter-spacing': 0.05 } }) }),
    // ---- destinations of the game: landmarks and stations
    // Their symbols may cover each other: 'icon-overlap', not the older 'icon-allow-overlap'. With the older one the
    // library also counts symbols as shown that it never places (the stations of a tile between zoom 11 and 11.5,
    // tiles kept for a fade after zooming out), every placement then differs from the one before, and on a slow
    // device the map redraws without end and never comes to rest.
    { id: 'lm', type: 'symbol', source: 'landmarks', minzoom: 9,
      layout: { 'icon-image': ['case', ['==', ['get', 'vis'], 1], 'lm:v', 'lm'], 'icon-size': zoomIn(9, 0.6, 13, 0.85, 16, 1), 'icon-overlap': 'always',
        'text-field': ['step', ['zoom'], '', 12, ['get', 'name']], 'text-font': BOLD, 'text-size': zoomIn(12, 11, 16, 13.5), 'text-max-width': 8,
        'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': 1, 'text-justify': 'auto', 'text-optional': true, 'symbol-sort-key': 30 },
      paint: { 'text-color': COL.landmark, 'text-halo-color': '#fff', 'text-halo-width': 1.7 } },
    { id: 'st-dot', type: 'circle', source: 'stations', minzoom: 8, maxzoom: 11.5,
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['case', ['>=', ['get', 'n'], 3], 2, 1.3], 11.5, ['case', ['>=', ['get', 'n'], 3], 4.6, 3.3]],
        'circle-color': ['get', 'c'], 'circle-stroke-color': ['case', ['==', ['get', 'vis'], 1], COL.ok, '#ffffff'], 'circle-stroke-width': zoomIn(8, 0.5, 11.5, 1.3) } },
    { id: 'st', type: 'symbol', source: 'stations', minzoom: 11.5,
      layout: { 'icon-image': ['get', 'icon'], 'icon-size': zoomIn(11.5, 0.66, 14, 0.86, 16, 1), 'icon-overlap': 'always',
        'text-field': ['get', 'name'], 'text-font': BOLD, 'text-size': zoomIn(11.5, 11, 14, 13, 16, 14.5), 'text-max-width': 9,
        'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': 0.95, 'text-justify': 'auto', 'text-optional': true, 'text-padding': 2,
        'symbol-sort-key': ['-', 20, ['get', 'n']] },
      paint: { 'text-color': COL.station, 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
    // ---- ward / city names on top: they are few, and the station names must not push them off the map
    v('place-city', 'symbol', 'place', { minzoom: 8, filter: ['all', ['match', ['get', 'class'], ['city', 'town', 'village'], true, false], ['any', ['!=', ['get', 'capital'], 2], ['<', ['zoom'], 10.5]]],
      ...label(['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'class'], 'city', 11.5, 10.5], 12, ['match', ['get', 'class'], 'city', 15, 13], 15, 18], COL.text,
        { bold: true, layout: { 'symbol-sort-key': ['get', 'rank'], 'text-letter-spacing': 0.08, 'text-padding': 6 }, paint: { 'text-halo-width': 1.8 } }) }),
  ];
  return {
    version: 8,
    name: 'Tokyo Walk',
    sources: {
      [SRC]: { type: 'vector', url: CONFIG.TILEJSON },
      outside: { type: 'geojson', data: data.outside, tolerance: 0.2 },
      border: { type: 'geojson', data: data.border, tolerance: 0.2 },
      'ward-lines': { type: 'geojson', data: data.wardLines, maxzoom: 12 },
      stations: { type: 'geojson', data: data.stations },
      landmarks: { type: 'geojson', data: data.landmarks },
    },
    layers,
  };
}
export const STATION_LAYERS = ['st'];
export const LANDMARK_LAYERS = ['lm'];
export const WATER_LAYERS = ['water'];
export const ROAD_LAYERS = ['road', 'bridge', 'road-area'];

// ---------------------------------------------------------------------------------------------- symbols
const ICON_PX = 2;     // device pixels per unit of the icons below
function okBadge(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fillStyle = COL.ok; ctx.fill();
  ctx.lineWidth = 1.3; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r * 0.48, y + r * 0.02); ctx.lineTo(x - r * 0.12, y + r * 0.4); ctx.lineTo(x + r * 0.5, y - r * 0.36);
  ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
/**
 * Image for a symbol id, or null for ids this module does not know:
 *   'st|#rrggbb|#rrggbb…'  station: a white disc ringed in the colours of its lines ('|v' appended = visited, with a ✓)
 *   'lm', 'lm:v'            landmark diamond
 * Returns { width, height, data (Uint8ClampedArray), pixelRatio }.
 */
export function drawSymbol(id) {
  const S = 30, cv = document.createElement('canvas');
  cv.width = cv.height = S * ICON_PX;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(ICON_PX, ICON_PX);
  const c = S / 2;
  if (id.startsWith('st|')) {
    const parts = id.split('|').slice(1), vis = parts[parts.length - 1] === 'v';
    const cols = (vis ? parts.slice(0, -1) : parts).filter((p) => /^#[0-9a-f]{6}$/i.test(p));
    if (!cols.length) cols.push('#7a8799');
    ctx.beginPath(); ctx.arc(c, c, 10, 0, 6.2832); ctx.fillStyle = 'rgba(20, 30, 45, .55)'; ctx.fill();
    ctx.beginPath(); ctx.arc(c, c, 9.2, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.fill();
    const n = cols.length, gap = n > 1 ? Math.min(0.16, 1.2 / n) : 0;
    ctx.lineWidth = 3.9; ctx.lineCap = 'butt';
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + i / n * 6.2832 + gap / 2, a1 = -Math.PI / 2 + (i + 1) / n * 6.2832 - gap / 2;
      ctx.beginPath(); ctx.arc(c, c, 6.6, a0, a1); ctx.strokeStyle = cols[i]; ctx.stroke();
    }
    if (vis) okBadge(ctx, c + 8.2, c - 8.2, 5.4);
  } else if (id === 'lm' || id === 'lm:v') {
    ctx.save(); ctx.translate(c, c); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(20, 30, 45, .5)'; ctx.fillRect(-7.4, -7.4, 14.8, 14.8);
    ctx.fillStyle = '#fff'; ctx.fillRect(-6.7, -6.7, 13.4, 13.4);
    ctx.fillStyle = COL.lm; ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
    if (id === 'lm:v') okBadge(ctx, c + 8.2, c - 8.2, 5.4);
  } else return null;
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  return { width: img.width, height: img.height, data: img.data, pixelRatio: ICON_PX };
}

// ---------------------------------------------------------------------------------------------- Tokyo's outline
// The 53 municipalities of data/wards.json were simplified one by one, so neighbours do not share their borders
// exactly and a plain union is not available. The outer border is rebuilt from the border pieces that have no other
// municipality behind them, joined end to end.
const PROBE = 90;      // m: a border piece with a municipality this far behind it lies inside Tokyo
const JOIN = 700;      // m: border pieces whose ends are this close belong to the same outline
/** Real metres per degree of longitude (kx) and latitude (ky) at the origin of the world, from js/geo.js (read when called). */
function perDegree() {
  const a = lonLatToWorld(LON0, LAT0), b = lonLatToWorld(LON0 + 0.01, LAT0 + 0.01), s = 100 / (CONFIG.WORLD_SCALE || 1);
  return { kx: (b.x - a.x) * s, ky: (a.z - b.z) * s };
}
function ringIn(r, lon, lat) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const yi = r[i + 1], yj = r[j + 1];
    if ((yi > lat) !== (yj > lat) && lon < (r[j] - r[i]) * (lat - yi) / (yj - yi) + r[i]) inside = !inside;
  }
  return inside;
}
function inWards(wards, lon, lat) {
  for (const w of wards) {
    const b = w.bbox;
    if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
    for (const p of w.polys) {
      const pb = p.bbox;
      if (lon < pb[0] || lon > pb[2] || lat < pb[1] || lat > pb[3] || !ringIn(p.rings[0], lon, lat)) continue;
      let hole = false;
      for (let i = 1; i < p.rings.length; i++) if (ringIn(p.rings[i], lon, lat)) { hole = true; break; }
      if (!hole) return true;
    }
  }
  return false;
}
/**
 * Outer border of the area covered by `wards` (Places.wards: [{bbox, polys: [{bbox, rings: [Float64Array lon,lat,…]}]}]).
 * Returns closed rings [[lon, lat], …] (first point not repeated); the mainland comes first.
 */
export function tokyoOutline(wards) {
  const { kx, ky } = perDegree();
  const chains = [];
  for (const w of wards) for (const p of w.polys) p.rings.forEach((r, ri) => {
    const n = r.length >> 1;
    if (n < 3) return;
    let area = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) area += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
    // outward = to the right of travel on a counter-clockwise outer ring; a hole is the other way round
    const out = (area > 0 ? 1 : -1) * (ri === 0 ? 1 : -1);
    const outer = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[i * 2], ay = r[i * 2 + 1], bx = r[j * 2], by = r[j * 2 + 1];
      const ex = (bx - ax) * kx, ey = (by - ay) * ky, len = Math.hypot(ex, ey);
      if (len < 0.5) { outer[i] = 2; continue; }      // degenerate: decided by its neighbours below
      const nx = ey / len * out, ny = -ex / len * out;
      // a long piece is probed at several places: it counts as outer border only where nothing lies behind it
      const m = Math.max(1, Math.min(6, Math.round(len / 400)));
      let open = 0;
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m, qx = ax + (bx - ax) * t + nx * PROBE / kx, qy = ay + (by - ay) * t + ny * PROBE / ky;
        if (!inWards(wards, qx, qy)) open++;
      }
      outer[i] = open * 2 > m ? 1 : 0;
    }
    for (let i = 0; i < n; i++) if (outer[i] === 2) outer[i] = outer[(i + n - 1) % n] === 1 ? 1 : 0;
    // runs of consecutive outer pieces, kept in a consistent direction (interior on the left)
    let start = -1;
    for (let i = 0; i < n; i++) if (!outer[i]) { start = i; break; }
    const pt = (i) => [r[(i % n) * 2], r[(i % n) * 2 + 1]];
    const push = (pts) => { if (out < 0) pts.reverse(); chains.push(pts); };
    if (start < 0) { const pts = []; for (let i = 0; i < n; i++) pts.push(pt(i)); pts.closed = true; push(pts); return; }
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (!outer[i]) continue;
      const pts = [pt(i)];
      let j = i;
      while (outer[j % n] && j - i < n) { pts.push(pt(j + 1)); j++; }
      k += j - i;
      push(pts);
    }
  });
  const d2 = (a, b) => { const dx = (a[0] - b[0]) * kx, dy = (a[1] - b[1]) * ky; return dx * dx + dy * dy; };
  const rings = [];
  for (const c of chains) if (c.closed) { rings.push(c); c.used = true; }
  for (const first of chains) {
    if (first.used) continue;
    first.used = true;
    const ring = first.slice();
    for (;;) {
      const end = ring[ring.length - 1];
      let best = null, bd = JOIN * JOIN;
      for (const c of chains) { if (c.used) continue; const d = d2(end, c[0]); if (d < bd) { bd = d; best = c; } }
      // back at the start (nearer than any open piece): the outline is complete
      if (ring.length > 2 && d2(end, ring[0]) <= bd) { rings.push(ring); break; }
      if (!best) break;        // a stray piece that leads nowhere: dropped
      best.used = true;
      for (const q of best) ring.push(q);
    }
  }
  const areaOf = (ring) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]); return Math.abs(s) * kx * ky / 2; };
  return rings.map((r) => ({ r, a: areaOf(r) })).filter((e) => e.a > 2e4).sort((a, b) => b.a - a.a).map((e) => e.r);
}

/** GeoJSON for the style: the dimmed area outside Tokyo, its border line, and the municipal borders. */
export function boundaryData(wards) {
  const empty = { type: 'FeatureCollection', features: [] };
  const out = { outside: empty, border: empty, wardLines: empty };
  if (!wards || !wards.length) return out;
  const lines = [];
  for (const w of wards) for (const p of w.polys) for (const r of p.rings) {
    const pts = [];
    for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]);
    if (pts.length > 2) { pts.push(pts[0]); lines.push(pts); }
  }
  out.wardLines = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } };
  let rings = [];
  try { rings = tokyoOutline(wards); } catch (e) { rings = []; }
  // only a plausible outline is drawn: the mainland ring must hold Tokyo Station and be about as large as Tokyo
  const main = rings[0];
  if (!main || main.length < 100) return out;
  let area = 0;
  const { kx, ky } = perDegree();
  for (let i = 0, j = main.length - 1; i < main.length; j = i++) area += main[j][0] * main[i][1] - main[i][0] * main[j][1];
  area = Math.abs(area) * kx * ky / 2e6;       // km²
  const flat = new Float64Array(main.length * 2);
  main.forEach((q, i) => { flat[i * 2] = q[0]; flat[i * 2 + 1] = q[1]; });
  if (area < 1500 || area > 3200 || !ringIn(flat, LON0, LAT0)) return out;
  const closed = rings.map((r) => r.concat([r[0]]));
  out.border = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: closed } };
  out.outside = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[100, 10], [170, 10], [170, 60], [100, 60], [100, 10]], ...closed] } };
  return out;
}
