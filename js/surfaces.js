// Colours of everything the map cells are drawn with, shared by the builders (js/cellmesh.js, in the cell worker) and the
// materials (js/meshers.js, on the main thread), and the layers of the generated textures (painted in js/textures.js). No
// three.js, no DOM.

export const GROUND = { ASPHALT: 0, CONCRETE: 1, PAVER: 2, STONE: 3, SOIL: 4, GRASS: 5, TRACK: 6, STRIP: 7, PAINT: 8, REVET: 9, MASONRY: 10, BRICK: 11, STEEL: 12, FORM: 13, KENCHI: 14, OYA: 15, RUBBLE: 16, BLOCK: 17, FRAME: 18, COUNT: 19 };
// metres covered by one repeat (world-anchored layers must divide 64 m; TRACK and STRIP are laid along the way)
export const GROUND_PERIOD = [8, 8, 3.2, 4, 8, 8, 2.4, 2.4, 4, 6, 6, 3.2, 4, 4, 2.75, 2.4, 3, 1.6, 4];
export const TRACK_ACROSS = 3.2;                       // metres covered across the track by the TRACK layer
export const BAND = { KERB: 0, STEPS: 1, TACTILE: 2, PLANKS: 3 }; // quarter-height bands of the STRIP layer
export const TACTILE_PERIOD = 1.2;                     // metres per repeat of the tactile band (4 blocks of 30 cm)

export const STYLE = { STUCCO: 0, SIDING: 1, MANSION: 2, PUNCHED: 3, GLASS: 4, STRIP: 5, ZAKKYO: 6, BRICK: 7, CONCRETE: 8, INDUSTRIAL: 9, APARTMENT: 10, RETAIL: 11, COUNT: 12 };
// [bay width m, floor height m] in game metres
export const STYLE_DIM = [[3.6, 2.7], [3.6, 2.7], [5.6, 2.9], [3.2, 3.3], [6.0, 3.5], [4.8, 3.3], [4.2, 3.0], [3.6, 3.0], [4.0, 3.3], [6.0, 4.0], [3.2, 2.7], [5.0, 3.9]];
// per style: [glass panes per bay (for per-pane variation), share of windows with blinds / curtains, 1 = curtain covers the whole window, 1 = glass takes the building colour]
export const STYLE_FX = [[1, 0.5, 1, 0], [1, 0.5, 1, 0], [1, 0.45, 1, 0], [1, 0.3, 0, 0], [4, 0.14, 0, 1], [4, 0.38, 0, 0], [3, 0.35, 0, 0], [1, 0.4, 1, 0], [3, 0.25, 0, 0], [1, 0, 0, 0], [1, 0.3, 1, 0], [1, 0.08, 0, 0]];
export const FACADE = { PLAIN: 24, ROOF_FLAT: 25, ROOF_TILE: 26, COUNT: 27 };
export const PLAIN_PERIOD = 4, ROOF_FLAT_PERIOD = 8, ROOF_TILE_PERIOD = 2;
// average colour (linear) of the ground layers and of the four bands of the STRIP layer. Written down here, because the cells are
// coloured while the textures are still being painted; js/meshers.js compares them with the painted ones and says so if they differ.
export const GROUND_AVG = [[0.139729, 0.145539, 0.154376], [0.46693, 0.444351, 0.39591], [0.504001, 0.475605, 0.422922], [0.540141, 0.511676, 0.459851], [0.569905, 0.466715, 0.317537], [0.288574, 0.51187, 0.145348], [0.234277, 0.202074, 0.168571], [0.492488, 0.397816, 0.245797], [0.875861, 0.875861, 0.835145], [0.398444, 0.383169, 0.34014], [0.301491, 0.2784, 0.232238],
  [0.244265, 0.101124, 0.071495], [0.697039, 0.709838, 0.688823], [0.547063, 0.534135, 0.491603],      // (BRICK, STEEL, FORM: js/spans.js; walls: js/walltextures.js)
  [0.443033, 0.432152, 0.405332], [0.476964, 0.466498, 0.352187], [0.360152, 0.342138, 0.315412], [0.471098, 0.460296, 0.43608], [0.312888, 0.349426, 0.199956]];
export const BAND_AVG = [[0.525584, 0.514837, 0.480553], [0.407407, 0.3825, 0.33571], [0.738579, 0.480275, 0.039826], [0.298383, 0.213654, 0.1271]];
// the mask of what is open in the ground of a cell (js/opening.js): points along its side, and how far distances are kept (m)
export const CUT_SIZE = 513, CUT_RANGE = 1;

// ---------------------------------------------------------------------------------------------
// Surfaces and colours. Colours are linear-space bytes for normalised Uint8 vertex colours.
// A ground surface is an [r, g, b] tint with two extra fields: .mt = surface code for the shader, .av = layer average
// (only without textures). The tint is wanted colour ÷ texture average, so the textured result averages to the wanted
// colour; codes < 32 are world-anchored layers, 64 + layer are laid along the way, 40 = pavers with a tactile strip,
// 41 = the ground the map says nothing about: paved where it is level, grass where it is steep.
// ---------------------------------------------------------------------------------------------
/** An sRGB value 0 … 1 as linear light (as three.js converts it). */
export const linear = (v) => (v < 0.04045 ? v * 0.0773993808 : Math.pow(v * 0.9478672986 + 0.0521327014, 2.4));
const lin = (hex) => [linear((hex >> 16 & 255) / 255), linear((hex >> 8 & 255) / 255), linear((hex & 255) / 255)];
/** Linear bytes of an sRGB colour 0xRRGGBB, as the vertices carry them. */
export function col(hex) { const c = lin(hex); return [Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255)]; }
export let TEXTURED = false;          // the device has array textures (WebGL2)
export const ALIGNED = 64, MT_TACTILE = 40, MT_BASE = 41;
export const C = {};
export let LU_COL = [], GREEN_COL = {}, RAIL_COL = [];
/** Sets the colours up. textured: array textures are used (else the vertices carry the average colour of the layers as well). */
export function setupSurfaces(textured) {
  const avg = GROUND_AVG, bandAvg = BAND_AVG;
  TEXTURED = !!textured;
  const S = (mt, hex, av) => {
    const l = lin(hex), c = [Math.min(255, Math.round(l[0] / av[0] * 255)), Math.min(255, Math.round(l[1] / av[1] * 255)), Math.min(255, Math.round(l[2] / av[2] * 255))];
    c.mt = mt; c.av = TEXTURED ? null : av;
    return c;
  };
  const W = (layer, hex) => S(layer, hex, avg[layer]);                       // world-anchored
  const A = (layer, hex) => S(ALIGNED + layer, hex, avg[layer]);             // laid along the way
  const B = (band, hex) => S(ALIGNED + GROUND.STRIP, hex, bandAvg[band]);    // band of the strip layer
  const G = GROUND;
  Object.assign(C, {
    ground: W(G.CONCRETE, 0xb0aca2), base: S(MT_BASE, 0xb0aca2, avg[G.CONCRETE]), meadow: W(G.GRASS, 0x8fac68), lawn: W(G.GRASS, 0x8db764),
    asphalt: W(G.ASPHALT, 0x54565a), asphaltMinor: W(G.ASPHALT, 0x5d5f62), service: W(G.ASPHALT, 0x696a6c), cycle: W(G.ASPHALT, 0x74685f),
    white: W(G.PAINT, 0xe9e9e4), yellow: W(G.PAINT, 0xe3b72a),
    path: W(G.PAVER, 0xb9b4a9), pathSoil: W(G.SOIL, 0xb9a98b), pathGravel: W(G.SOIL, 0xc2b79f), pedestrian: W(G.STONE, 0xcbc4b5),
    steps: B(BAND.STEPS, 0xa9a297), pier: B(BAND.PLANKS, 0x9c8669), track: W(G.SOIL, 0xa89a80),
    sidewalk: A(G.PAVER, 0xbdbab3), sidewalkT: S(MT_TACTILE, 0xbdbab3, avg[G.PAVER]), patch: W(G.PAVER, 0xbdbab3),
    kerb: B(BAND.KERB, 0xd0cec8), kerbFace: W(G.CONCRETE, 0x9c9a94), portal: W(G.CONCRETE, 0x17181a),
    ballast: A(G.TRACK, 0x7f766b), rail: W(G.PAINT, 0x3c3e42), railTop: W(G.PAINT, 0x9a9da2),
    fence: W(G.CONCRETE, 0x8e9a94), fenceTop: W(G.CONCRETE, 0xa7b1ab), crossing: W(G.ASPHALT, 0x5a5c5f), crossingPath: W(G.PAVER, 0xb9b4a9),
    platform: W(G.CONCRETE, 0xb4b3ae), bridgeArea: W(G.CONCRETE, 0x8f9194), pierArea: W(G.CONCRETE, 0x9c8669), bank: W(G.CONCRETE, 0x8b8c8a),
    deck: W(G.CONCRETE, 0x9a9c9e), deckSide: W(G.CONCRETE, 0x8a8c8f), deckUnder: W(G.CONCRETE, 0x6f7174), pillar: W(G.CONCRETE, 0x9d9e9f), deckRoad: W(G.ASPHALT, 0x4c4e52),
    park: W(G.GRASS, 0x86b765), wood: W(G.GRASS, 0x4b603a), grass: W(G.GRASS, 0x97c070), farm: W(G.SOIL, 0xa9a56f), sand: W(G.SOIL, 0xd8cb9f),
    revet: A(G.REVET, 0x9a988f), masonry: A(G.MASONRY, 0x8d877a), poolWall: W(G.PAVER, 0xcfe0e4), coping: W(G.CONCRETE, 0xb7b5ac),
    kenchi: A(G.KENCHI, 0xa3a097), kenchiStone: A(G.KENCHI, 0x958d7f), oya: A(G.OYA, 0xaba88f), rubble: A(G.RUBBLE, 0x8e897d), hollow: A(G.BLOCK, 0xaaa79f), pattern: A(G.BLOCK, 0xb3aa98), frame: A(G.FRAME, 0x96997a),
    sprayed: W(G.CONCRETE, 0x8f8d86), rock: W(G.SOIL, 0x84765c), ivy: W(G.GRASS, 0x5a6b42), hedge: W(G.GRASS, 0x527238), railing: W(G.PAINT, 0xc9ccca), railingDark: W(G.PAINT, 0x5b5148), mesh: W(G.PAINT, 0x7f9a86),
    bankEarth: W(G.SOIL, 0x857d5c), bankGravel: W(G.SOIL, 0xada591), bankSand: W(G.SOIL, 0xd2c39a),
    luRail: W(G.SOIL, 0x8a8277), luSchool: W(G.SOIL, 0xd0c29c), luCemetery: W(G.STONE, 0xa3ab99), luPitch: W(G.GRASS, 0x7cb262), luPlay: W(G.SOIL, 0xcfc39d),
    // bodies of viaducts and bridges (js/spans.js): cast concrete, soffits, brick of the old viaducts, stone, the plain top of a slab
    spConc: W(G.FORM, 0xa9a7a0), spSoffit: W(G.FORM, 0x93948f), spBrick: W(G.BRICK, 0x8a4c3b), spStone: W(G.MASONRY, 0x9a948a), spTop: W(G.CONCRETE, 0x8f8e8b),
    spBallast: W(G.SOIL, 0x7f766b), spDark: W(G.PAINT, 0x2b2c2f), spWire: W(G.PAINT, 0x4f5357), spTactile: W(G.PAINT, 0xe0b62c), spZinc: W(G.PAINT, 0xa9aeb0), spPipe: W(G.PAINT, 0xb9b8b2), spGlass: W(G.PAINT, 0xb7c9cf),
    luCommercial: W(G.CONCRETE, 0xb9b4ab), luIndustrial: W(G.CONCRETE, 0xa9aaab), luHospital: W(G.CONCRETE, 0xbab6ad), luParking: W(G.ASPHALT, 0x7f8183), luDam: W(G.CONCRETE, 0x9a988f),
  });
  LU_COL = [null, C.luRail, C.luSchool, C.luCemetery, C.luPitch, C.luPlay, C.luCommercial, C.luIndustrial, C.luHospital, C.luParking, C.luDam];
  GREEN_COL = { park: C.park, wood: C.wood, grass: C.grass, farm: C.farm, sand: C.sand };
  RAIL_COL = [0x9fa8a4, 0xd9dbd6, 0x7e9186, 0x6d5c4b, 0x8c9498, 0xb9bdb6, 0x5e6f69].map((h) => W(G.CONCRETE, h));
}
/** A surface colour like those of C for any colour 0xRRGGBB: code = a layer (anchored to the world) or ALIGNED + layer (laid by tuv). */
export function surfaceTint(code, hex) {
  const av = GROUND_AVG[code >= ALIGNED ? code - ALIGNED : code], l = lin(hex), c = [Math.min(255, Math.round(l[0] / av[0] * 255)), Math.min(255, Math.round(l[1] / av[1] * 255)), Math.min(255, Math.round(l[2] / av[2] * 255))];
  c.mt = code; c.av = TEXTURED ? null : av;
  return c;
}
/** a painted or concrete surface of the colour hex (after setupSurfaces) */
export function paint(hex) {
  const l = lin(hex), v = GROUND_AVG[GROUND.CONCRETE], c = l.map((x, i) => Math.min(255, Math.round(x / v[i] * 255)));
  c.mt = GROUND.CONCRETE; c.av = TEXTURED ? null : v;
  return c;
}
export const ROOF_BOTTOM = col(0x8a8c8f);

// wall tints per family (the facade textures are near-white where the wall takes the building's colour)
const TINT_HOUSE = [0xf1ece1, 0xe6dccb, 0xd9cdb8, 0xf5f3ee, 0xcfc8bd, 0xbfae98, 0xdfe3e2, 0xc9b9a6, 0xe9e1d1, 0xb8b2aa, 0xa58f7c, 0xd8d2c6, 0x8d8a86, 0x6b6660].map(col);
const TINT_MANSION = [0xeeeae2, 0xe0d8cc, 0xd3c2ad, 0xf2f0ec, 0xc8b8a4, 0xbfc5c7, 0xb49a84, 0xdcd6ca, 0xa9a39b].map(col);
export const TINT_OFFICE = [0xe6e4df, 0xd0cfcb, 0xbdbbb6, 0xcfc4b2, 0xa9aaab, 0xf0eee9, 0x9a958d, 0xb7a892, 0x8f9498, 0x6f7377].map(col);
const TINT_GLASS = [0xe4eef5, 0xc9dceb, 0xf3f6f7, 0xbfd3de, 0xd6e6e0, 0xb4c6dc, 0xe9e4d8].map(col);
const TINT_TILE = [0xb98f73, 0xa9785f, 0xc9b79f, 0x8e6f5c, 0xd6cbbb, 0x9f958a, 0xbda58d, 0x7d5446, 0xa4683f].map(col);
const TINT_CONCRETE = [0xc9c7c1, 0xb9b8b3, 0xd6d3cb, 0xa9a8a4, 0xcfc8b8, 0xdedcd6].map(col);
const TINT_METAL = [0xd9dcdd, 0xbfc7c9, 0xa9b9c4, 0xc8c2b4, 0x9aa7a0, 0xe6e4dd, 0x8d9aa8].map(col);
export const ROOF_FLAT = [0x9b9c98, 0x8c8e8b, 0xa8a8a2, 0x7f9484, 0xb3b1aa, 0x7e8286, 0x6f8f7c, 0xa39f94].map(col);
export const ROOF_TILE = [0x4d525a, 0x5f4b41, 0x435769, 0x6c7074, 0x7b4c3e, 0x3f4347, 0x58604f, 0x2f3338].map(col);
export const STYLE_TINTS = [TINT_HOUSE, TINT_HOUSE, TINT_MANSION, TINT_OFFICE, TINT_GLASS, TINT_OFFICE, TINT_OFFICE, TINT_TILE, TINT_CONCRETE, TINT_METAL, TINT_MANSION, TINT_OFFICE];
