// Real railway network: loads data/rail.json, computes world coordinates, spatial station lookup.
import { lonLatToWorld } from './geo.js?v=12';

const GRID = 500; // m, spatial hash cell

// data/rail.json lists the stations inside Tokyo. Four lines leave the prefecture and come back (or end just
// outside it); their real stations in between are added here so every line is contiguous in its real order.
// Positions are the OpenStreetMap station nodes. [id, name, en, lon, lat]
const EXTRA_STATIONS = [
  ['futako-shinchi', '二子新地', 'Futako-shinchi', 139.622444, 35.607195],
  ['takatsu', '高津', 'Takatsu', 139.616961, 35.603178],
  ['mizonokuchi', '溝の口', 'Mizonokuchi', 139.610513, 35.599924],
  ['kajigaya', '梶が谷', 'Kajigaya', 139.605476, 35.593652],
  ['miyazakidai', '宮崎台', 'Miyazakidai', 139.591126, 35.587051],
  ['miyamaedaira', '宮前平', 'Miyamaedaira', 139.582039, 35.584962],
  ['saginuma', '鷺沼', 'Saginuma', 139.572855, 35.579443],
  ['tama-plaza', 'たまプラーザ', 'Tama-plaza', 139.558876, 35.577527],
  ['azamino', 'あざみ野', 'Azamino', 139.553431, 35.568679],
  ['eda', '江田', 'Eda', 139.551457, 35.558576],
  ['ichigao', '市が尾', 'Ichigao', 139.54128, 35.551349],
  ['fujigaoka', '藤が丘', 'Fujigaoka', 139.527977, 35.543497],
  ['aobadai', '青葉台', 'Aobadai', 139.517232, 35.542877],
  ['tana', '田奈', 'Tana', 139.50491, 35.536255],
  ['nagatsuta', '長津田', 'Nagatsuta', 139.493934, 35.531908],
  ['tsukimino', 'つきみ野', 'Tsukimino', 139.458271, 35.510391],
  ['chuo-rinkan', '中央林間', 'Chuo-rinkan', 139.444592, 35.507584],
  ['noborito', '登戸', 'Noborito', 139.570007, 35.620819],
  ['mukogaoka-yuen', '向ヶ丘遊園', 'Mukogaoka-yuen', 139.564546, 35.617208],
  ['ikuta', '生田', 'Ikuta', 139.541935, 35.614993],
  ['yomiuriland-mae', '読売ランド前', 'Yomiuriland-mae', 139.527891, 35.614779],
  ['yurigaoka', '百合ヶ丘', 'Yurigaoka', 139.516073, 35.609022],
  ['shin-yurigaoka', '新百合ヶ丘', 'Shin-yurigaoka', 139.507683, 35.603867],
  ['kakio', '柿生', 'Kakio', 139.497582, 35.589612],
  ['kobuchi', '古淵', 'Kobuchi', 139.419315, 35.555949],
  ['fuchinobe', '淵野辺', 'Fuchinobe', 139.394821, 35.568731],
  ['yabe', '矢部', 'Yabe', 139.386758, 35.573099],
  ['sagamihara', '相模原', 'Sagamihara', 139.37074, 35.581454],
  ['hashimoto', '橋本', 'Hashimoto', 139.34491, 35.594869],
  ['keio-inadazutsumi', '京王稲田堤', 'Keio-inadazutsumi', 139.530948, 35.633743],
  ['wakabadai', '若葉台', 'Wakabadai', 139.472723, 35.619336],
];
// Per-line corrections. `add`: [anchorStationId | null (= line start), [stationIds to insert after it]].
// `closure`: the last station of the list also connects to this station (大江戸線 is shaped like a "6").
const LINE_FIX = {
  'tokyu-denentoshi': { add: [
    ['futako-tamagawa', ['futako-shinchi', 'takatsu', 'mizonokuchi', 'kajigaya', 'miyazakidai', 'miyamaedaira', 'saginuma', 'tama-plaza', 'azamino', 'eda', 'ichigao', 'fujigaoka', 'aobadai', 'tana', 'nagatsuta']],
    ['minami-machida-grandberry-park', ['tsukimino', 'chuo-rinkan']]] },
  'odakyu-odawara': { add: [['izumi-tamagawa', ['noborito', 'mukogaoka-yuen', 'ikuta', 'yomiuriland-mae', 'yurigaoka', 'shin-yurigaoka', 'kakio']]] },
  'jr-yokohama': { add: [[null, ['nagatsuta']], ['machida', ['kobuchi', 'fuchinobe', 'yabe', 'sagamihara', 'hashimoto']]] },
  'keio-sagamihara': { add: [['keio-tamagawa', ['keio-inadazutsumi']], ['inagi', ['wakabadai']], ['tamasakai', ['hashimoto']]] },
  // signs: platform direction names on the ring, as [first station id past which the name no longer applies, name]
  'toei-oedo': { closure: 'tochomae', signs: {
    up: [['daimon', '六本木・大門'], ['iidabashi', '両国・飯田橋']],          // list order, ends at the junction
    down: [['ryogoku', '飯田橋・両国'], ['roppongi', '大門・六本木'], ['tochomae', '都庁前・光が丘']] } },
};
// Lines that continue beyond the stations carried here: the real direction names past the first / last station
// of the list ([before first, after last]). Used for 「◯◯ 方面」 and for labelling the list as a partial section.
const BEYOND = {
  'jr-keihin-tohoku': ['大宮', '大船'], 'jr-chuo-sobu': [null, '千葉'], 'jr-sobu-rapid': [null, '千葉'], 'jr-saikyo': [null, '大宮'],
  'jr-shonan-shinjuku': ['大宮', '大船'], 'jr-ueno-tokyo': ['大宮', '横浜'], 'jr-yokosuka': [null, '久里浜'],
  'jr-joban-rapid': [null, '取手'], 'jr-joban-local': [null, '取手'], 'jr-keiyo': [null, '蘇我'], 'jr-musashino': [null, '西船橋'],
  'jr-nambu': ['川崎', null], 'jr-yokohama': ['東神奈川', null], 'jr-hachiko': [null, '高麗川'],
  'metro-tozai': [null, '西船橋'], 'metro-yurakucho': ['和光市', null], 'metro-fukutoshin': ['和光市', null], 'toei-shinjuku': [null, '本八幡'],
  'odakyu-odawara': [null, '小田原'], 'odakyu-tama': ['新百合ヶ丘', null], 'tokyu-toyoko': [null, '横浜'], 'tokyu-meguro': [null, '日吉'],
  'tokyu-oimachi': [null, '溝の口'], 'seibu-ikebukuro': [null, '飯能'], 'seibu-shinjuku': [null, '本川越'],
  'tobu-skytree': [null, '東武動物公園'], 'tobu-tojo': [null, '川越'], 'keisei-main': [null, '成田空港'], 'keikyu-main': [null, '横浜'],
  'tsukuba-express': [null, 'つくば'], 'hokuso': [null, '印旛日本医大'],
};
const beyondStop = (name) => (name ? { id: '', name, en: '', beyond: true } : null);

export class Rail {
  constructor(G) {
    this.G = G;
    this.stations = [];
    this.lines = [];
    this._st = new Map();
    this._ln = new Map();
    this._grid = new Map();
    this._ready = false;
  }

  async init() {
    if (this._ready) return;
    const r = await fetch('data/rail.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('data/rail.json (HTTP ' + r.status + ')');
    const d = await r.json();
    if (!d || !Array.isArray(d.stations) || !Array.isArray(d.lines)) throw new Error('data/rail.json');
    this._st.clear(); this._ln.clear(); this._grid.clear();
    this.stations = [];
    const have = new Set(d.stations.map((s) => s && String(s.id)));
    const extra = EXTRA_STATIONS.filter((e) => !have.has(e[0])).map((e) => ({ id: e[0], name: e[1], en: e[2], lon: e[3], lat: e[4] }));
    for (const s of d.stations.concat(extra)) {
      if (!s || s.id == null || !isFinite(s.lon) || !isFinite(s.lat)) continue;
      const p = lonLatToWorld(s.lon, s.lat);
      const st = { ...s, id: String(s.id), en: s.en || '', x: p.x, z: p.z, lines: [] };
      this.stations.push(st);
      this._st.set(st.id, st);
      const k = this._key(st.x, st.z);
      let cell = this._grid.get(k);
      if (!cell) this._grid.set(k, cell = []);
      cell.push(st);
    }
    this.lines = [];
    for (const l of d.lines) {
      if (!l || l.id == null || !Array.isArray(l.stations)) continue;
      const ids = l.stations.map(String).filter((id) => this._st.has(id));
      const fix = LINE_FIX[l.id];
      if (fix && fix.add) {
        for (const [anchor, add] of fix.add) {
          const ins = add.filter((id) => this._st.has(id) && !ids.includes(id));
          const at = anchor == null ? 0 : ids.indexOf(anchor) + 1;
          if (ins.length && (anchor == null || at > 0)) ids.splice(at, 0, ...ins);
        }
      }
      if (ids.length < 2) continue;
      const op = l.operator || '';
      const underground = typeof l.underground === 'boolean' ? l.underground : /メトロ|地下鉄|都営/.test(op) && !/舎人|都電|荒川線/.test(l.name || '');
      const line = { ...l, id: String(l.id), en: l.en || '', operator: op, color: /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : '#7a8799', loop: !!l.loop, underground, stations: ids };
      // closure: index of the station the end of the list connects back to (-1 = plain line)
      line.closure = !line.loop && fix && fix.closure ? ids.indexOf(fix.closure) : -1;
      if (line.closure >= ids.length - 2) line.closure = -1;
      line.signs = line.closure >= 0 && fix.signs ? {
        up: fix.signs.up.map(([id, name]) => [ids.indexOf(id), name]),
        down: fix.signs.down.map(([id, name]) => [ids.indexOf(id), name]) } : null;
      const by = BEYOND[line.id] || [null, null];
      line.beyond = [beyondStop(by[0]), beyondStop(by[1])];     // direction names past either end, or null
      line.partial = !!(by[0] || by[1]);
      this.lines.push(line);
      this._ln.set(line.id, line);
      for (const id of ids) { const st = this._st.get(id); if (!st.lines.includes(line.id)) st.lines.push(line.id); }
    }
    this._ready = true;
  }

  _key(x, z) { return Math.floor(x / GRID) + ',' + Math.floor(z / GRID); }

  byId(id) { return this._st.get(String(id)) || null; }
  lineById(id) { return this._ln.get(String(id)) || null; }
  /** Line objects serving a station. */
  linesAt(station) {
    const st = typeof station === 'string' ? this.byId(station) : station;
    if (!st) return [];
    const out = [];
    for (const id of st.lines) { const l = this._ln.get(id); if (l) out.push(l); }
    return out;
  }

  /** All stations within r metres, nearest first. Each call returns a fresh array of {station, dist}. */
  stationsNear(x, z, r) {
    const out = [];
    const r2 = r * r;
    const x0 = Math.floor((x - r) / GRID), x1 = Math.floor((x + r) / GRID);
    const z0 = Math.floor((z - r) / GRID), z1 = Math.floor((z + r) / GRID);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const cell = this._grid.get(gx + ',' + gz);
      if (!cell) continue;
      for (const s of cell) {
        const dx = s.x - x, dz = s.z - z, d2 = dx * dx + dz * dz;
        if (d2 <= r2) out.push({ station: s, dist: Math.sqrt(d2) });
      }
    }
    out.sort((a, b) => a.dist - b.dist);
    return out;
  }

  /** Nearest station within maxDist metres (default: unlimited), or null. */
  nearestStation(x, z, maxDist = Infinity) {
    let best = null, bd = maxDist * maxDist;
    if (isFinite(maxDist)) {
      const x0 = Math.floor((x - maxDist) / GRID), x1 = Math.floor((x + maxDist) / GRID);
      const z0 = Math.floor((z - maxDist) / GRID), z1 = Math.floor((z + maxDist) / GRID);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const cell = this._grid.get(gx + ',' + gz);
        if (!cell) continue;
        for (const s of cell) { const dx = s.x - x, dz = s.z - z, d2 = dx * dx + dz * dz; if (d2 <= bd) { bd = d2; best = s; } }
      }
    } else {
      for (const s of this.stations) { const dx = s.x - x, dz = s.z - z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = s; } }
    }
    return best;
  }

  /**
   * Ordered stops for a trip on `line` from station index `fromIdx` to `toIdx` (indices into line.stations).
   * Loop lines take the shorter way round; lines with a closure (大江戸線) take the shortest path through the
   * junction. Returns {stops:[station...], dir:+1|-1, terminal}: terminal is the station (or, where the line
   * continues beyond the stations carried here, a {name, beyond:true} direction) the train is heading for, or null.
   */
  route(line, fromIdx, toIdx) {
    const ids = line.stations, n = ids.length;
    const stops = [];
    let dir = toIdx >= fromIdx ? 1 : -1;
    if (line.loop) {
      const fwd = ((toIdx - fromIdx) % n + n) % n;
      dir = fwd <= n - fwd ? 1 : -1;
      const hops = dir === 1 ? fwd : n - fwd;
      for (let k = 0; k <= hops; k++) stops.push(this.byId(ids[((fromIdx + dir * k) % n + n) % n]));
      return { stops, dir, terminal: null };
    }
    if (line.closure >= 0 && fromIdx !== toIdx) {
      // breadth-first search over: neighbours in the list + the closing link (last station <-> junction)
      const k = line.closure, prev = new Int32Array(n).fill(-2), queue = [fromIdx];
      prev[fromIdx] = -1;
      for (let qi = 0; qi < queue.length && prev[toIdx] === -2; qi++) {
        const i = queue[qi];
        const nb = [i - 1, i + 1];
        if (i === n - 1) nb.push(k); else if (i === k) nb.push(n - 1);
        for (const j of nb) if (j >= 0 && j < n && prev[j] === -2) { prev[j] = i; queue.push(j); }
      }
      const path = [];
      for (let i = toIdx; i >= 0; i = prev[i]) path.push(i);
      path.reverse();
      for (const i of path) stops.push(this.byId(ids[i]));
      // trains run  start of list -> junction -> round the ring -> junction (terminates), and back the same way
      const a = path[path.length - 2], b = path[path.length - 1];
      dir = (a === n - 1 && b === k) || b === a + 1 ? 1 : -1;
      let terminal = this.byId(ids[dir === 1 ? k : 0]);
      if (line.signs && b > k) {
        // on the ring the platforms are signed by the next major stations rather than by the far terminus
        if (dir === 1) { for (const [i, name] of line.signs.up) if (b < i) { terminal = beyondStop(name); break; } }
        else for (const [i, name] of line.signs.down) if (b > i) { terminal = beyondStop(name); break; }
      }
      return { stops, dir, terminal };
    }
    for (let i = fromIdx; i !== toIdx + dir; i += dir) stops.push(this.byId(ids[i]));
    const end = dir === 1 ? 1 : 0;
    return { stops, dir, terminal: (line.beyond && line.beyond[end]) || this.byId(ids[dir === 1 ? n - 1 : 0]) };
  }
}
