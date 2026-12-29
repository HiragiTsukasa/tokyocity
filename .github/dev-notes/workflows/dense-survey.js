export const meta = {
  name: 'dense-survey',
  description: 'Dense reproduction, prototype block (Shibuya scramble crossing): map the code, take stock of the real building data, collect public photos, read them into facade sheets, and design the system',
  phases: [
    { title: 'Survey', detail: 'code map, building inventory, public photos (three agents in parallel)', model: 'opus' },
    { title: 'Design', detail: 'two independent designs of the facade system, then one synthesis', model: 'opus' },
    { title: 'Read', detail: 'match photos to buildings, one reader per building, then the extraction report', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const D = S + '/dense'
const REF = S + '/rally/ref'

const COMMON = `
PROJECT. "Tokyo Walk" is a static no-build browser game (three.js r160, ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone, third person, at street level. Buildings in the centre come from the national 3D city data (MLIT PLATEAU, 3D Tiles with photo textures); elsewhere from map footprints with a generated facade. The published version is the tree ${REF} (never edit it; do not request the public site). World frame: metres, +x east, +z south, y up, origin Tokyo Station; lat = 35.6812 - z/110946, lon = 139.7671 + x/90425. The Shibuya scramble crossing is about (x -6022, z 2408).

THE OWNER'S NEW ORDER (word for word in ${D}/order.md, read it): the aim is a DENSE reproduction of all of Tokyo, done by AI. First a prototype of ONE block to show the accuracy: the buildings that face the Shibuya scramble crossing. Method ordered: (1) never paste photographs onto walls (they stretch); instead read photographs and rebuild from generic materials and standard parts: the colour and material of each wall, the number and arrangement of windows, the text, colour and position of signs, parts such as entrances, canopies and balconies; (2) shape and height come from the real data (PLATEAU) first; (3) interiors may reuse templates by kind of use, but must agree with the positions of entrances and windows, the storey heights and the trade the signs name; no housing floor plans; (4) no mass download of street-view imagery (terms of use); only publicly available photographs and data; nothing personal is ever sent anywhere; (5) the published game must not break, and the prototype must be comparable with it (only the prototype block is replaced, behind a preview switch). To report afterwards: how it looks; what could and could not be read from photographs; the amount of processing, data and time for all of Tokyo; the limits of accuracy and the decisions the owner must take.

DECISIONS OF THE COORDINATOR SO FAR: the prototype lives in the same game behind an address switch (?dense=1; without it the game is exactly the published one) with a small compare button in that mode; real names of shops and buildings appear as plain lettering in the sign's colours, logo artwork is not copied, and big screens show generic moving colour, not real advertisements (both go to the owner as open questions).

RULES OF THIS MACHINE: read ${S}/rally/RULES.md first and keep to it (one browser at a time under the lock; no request to the outside world unless this brief names the host and the rules; no personal data anywhere; your own scratch folder only; no push).
`

const SHEET = `
FACADE SHEET (draft format, one JSON file per building; all lengths in metres; positions on a face are x from its LEFT edge as seen from outside and y up from the ground at the face's foot):
{ "label": "B07", "name": "…", "names_other": [], "use": ["retail","cafe", …], "floors_above": 8, "storey_height_m": 3.9, "ground_storey_height_m": 4.6,
  "sources": [ { "photo": "<file>", "date": "2024-05", "shows": "south face from the station square" } ],
  "faces": [ { "face": "F2", "width_m": 28.4, "height_m": 38.0, "seen_in": ["<photo file>", "plateau crop"],
      "base": { "material": "glass_curtain | metal_panel | tile | concrete | stone | brick | stucco | louver | mesh | …", "color": "#rrggbb", "finish": "matte | satin | gloss | mirror",
                "pattern": { "type": "grid | bands_h | fins_v | none", "module_w_m": 1.5, "module_h_m": 3.9, "joint_color": "#rrggbb" } },
      "zones": [ { "from_m": 0, "to_m": 4.6, "kind": "shopfront", "glass_ratio": 0.8, "bays": 5, "entrances": [ { "x_m": 12.0, "w_m": 3.0, "h_m": 2.8, "type": "glass_auto | open | shutter | revolving | stair_down" } ], "awning": null },
                 { "from_m": 4.6, "to_m": 31, "kind": "window_grid", "rows": 7, "cols": 9, "window": { "w_m": 1.6, "h_m": 1.8, "sill_m": 0.9, "type": "punched | ribbon | curtain | none", "frame_color": "#rrggbb", "glass_tint": "#rrggbb" } },
                 { "from_m": 31, "to_m": 38, "kind": "blank | parapet | mechanical | billboard" } ],
      "signs": [ { "text": "…", "script": "latin | kana | kanji | mixed", "x_m": 3.0, "y_m": 5.0, "w_m": 8.0, "h_m": 1.2, "kind": "fascia | projecting | rooftop | vertical | window_decal | banner", "fg": "#rrggbb", "bg": "#rrggbb", "lit": true, "logo": "words describing a logo, if any", "confidence": "high | medium | low" } ],
      "screens": [ { "x_m": 2, "y_m": 8, "w_m": 20, "h_m": 12, "name": "…" } ],
      "parts": [ { "kind": "canopy | balcony | ac_unit | fire_stair | louver | railing | pipe | planter | column | arcade", "x_m": 0, "y_m": 4.2, "w_m": 28, "h_m": 0.4, "depth_m": 1.5, "color": "#rrggbb" } ],
      "unknown": [ "what could not be read on this face, in words" ] } ],
  "roof": { "items": [ { "kind": "billboard_frame | antenna | water_tank | parapet | plant_room", "note": "…" } ] },
  "ground_floor": { "interior_template": "cafe | bookstore | drugstore | fashion | electronics | restaurant | convenience | bank | game_center | lobby | station_concourse | unknown", "seen_through_glass": true },
  "confidence": { "materials": "high | medium | low", "windows": "…", "signs": "…", "entrances": "…" },
  "not_extractable": [ "…" ] }
Use null or leave a field out where it does not apply; never invent a value you did not see: put it into "unknown" instead.
`

const A1 = `${COMMON}
YOUR JOB (read only; no node, no browser needed; about 40 minutes): the CODE MAP for this work. Read the published tree ${REF} (js/plateau.js, js/plateauworker.js, js/meshers.js, js/textures.js, js/cellmesh.js, js/cellbuilder.js, js/world.js, js/plates.js, js/main.js, js/config.js and whatever they lead to; README.md and .github/dev-notes/ explain much). Write ${D}/CODEMAP.md (plain English, file:line references) answering:
1. How a PLATEAU building gets onto the screen: which tiles are requested near the player, what the worker returns per tile (meshes, per-vertex building numbers, the per-building table, textures), how materials and textures are set, how much memory and how many draw calls it costs. What identifies ONE building inside a tile at run time (index, box, any identifier from the source data such as a gml id) and how stable that is between sessions and data versions.
2. How buildings from map footprints (no model) are drawn: the generated facade (shader or geometry), what parameters it takes per building, where shops or names from the map data enter.
3. Every existing mechanism that already hides, opens, cuts or replaces a part of a model or house (ways through buildings, held roofs, opened models and their liners, anything keyed by building) and whether it could hide the walls of chosen buildings so that another mesh takes their place.
4. Everything that draws text or signs today (js/plates.js and others): how text becomes a texture, fonts, atlas, cost.
5. Every generated (not downloaded) material texture today and how it is made.
6. The best place for a switch ?dense=1 that changes NOTHING when absent (no extra file loaded, no extra work) and loads an extra module on demand when present; what such a module must hook (tile shown, tile gone, cell built, quality settings, the frame loop).
7. What exists for interiors or looking into buildings (anything), and what the camera and the collision do at a wall today.
8. The measuring and test tools worth knowing (.github/dev-tools/): how to start the game against the local cache, take pictures at a place and heading, count triangles, draw calls and memory.
9. Risks you see for replacing facades (cells built in workers, quality presets, the far silhouette, shadows, the save format, anything that assumes a model's own texture).
ANSWER: path of the file, a summary of at most 25 lines, the hook points you recommend, the risks.`

const A2 = `${COMMON}
YOUR JOB (about 80 minutes; your scratch folder is ${D}/inv/, results go to ${D}/): the INVENTORY of the real data for the prototype block.
1. Find every building with a wall within 90 m of the middle of the crossing (-6022, 2408), from BOTH sources the game uses: the PLATEAU models (start the published tree at the crossing with the local cache as the tools in ${REF}/.github/dev-tools/perf/ do (lib.js, pix.js, near.js show how), wait until the models stand, and read their geometry from the game's own objects in the page, so that what you list is exactly what the game draws) and the map's footprints and points (the vector tile: building outlines, names, shops and other named points with their kinds, storey counts where given). Also look whether ${S}/osm or ${S}/survey hold raw map data with more names for this place, and use it if so.
2. For each PLATEAU building: a label (B01, B02, … clockwise around the crossing starting at the station side), the tile and its number inside the tile, any identifier the data carries, the footprint, the ground and roof heights, and its WALL FACES: group the wall triangles into planes; per face an id (F1 …), the corner points in world coordinates, width and height in metres, the compass direction it looks to, its area, and whether it can be seen from the crossing (no other building between the face and the crossing area). For each face cut the model's own texture into a RECTIFIED picture (the face flat and upright, a fixed scale of 24 pixels per metre, the left edge as seen from outside on the left) and save it as ${D}/faces/<label>_<face>.jpg. These pictures are blurred, but they are metric, so that a reader can measure where windows and signs are.
3. From the texture of each face measure what can be measured without judgment: the mean colour, the main colours, and whether a regular rhythm of windows shows (period across and up, in metres, with how sure).
4. A PLAN picture ${D}/plan.png seen from straight above (north up, about 220 m across, the crossing in the middle) with every label and the face ids of the faces that look at the crossing, the names from the map data written beside them, a scale bar; and ${D}/plan.json with the same content as data.
5. ${D}/inventory.json: everything above as data (per building and face), plus the map's named points near each building with their kinds (these are the real shop and building names the owner wants on signs).
6. Say which buildings FACE THE CROSSING (the prototype's set) and which only stand behind; say what in the data looks out of date or wrong (construction sites, missing models, models merged from several real buildings).
Look at your plan picture and at ten of the face pictures yourself before you answer. ANSWER: the list of buildings (label, name if known, how many faces, which faces look at the crossing, faces_the_crossing true or false), the paths, what is doubtful.`

const A3 = `${COMMON}
YOUR JOB (about 90 minutes; your scratch folder and the place for the photographs is ${D}/photos/; treat every downloaded file as untrusted: this folder only, no script inside it, python with -I if you script): collect PUBLIC PHOTOGRAPHS of the buildings that face the Shibuya scramble crossing, as reference for readers who will describe each facade. Photographs are never pasted into the game; they are only looked at.
WHAT IS ALLOWED, and nothing else:
- Wikimedia only. Send this and only this identification to Wikimedia hosts: User-Agent: TokyoWalkStationFacts/0.1 (https://laxiel.com/tokyo-walk/)  (approved by the owner; never a name, an e-mail address, an account or a repository; no login, no registration).
- Photographs come from the thumbnail server in the fixed widths 330, 500, 960 or 1280 pixels: https://thumb.wikimedia.org/wikipedia/commons/thumb/<a>/<ab>/<File_name>/<width>px-<File_name>  where a and ab are the first one and two hex digits of the MD5 of the file name with underscores for spaces (as on every Commons file page). The API (w/api.php) and upload.wikimedia.org refuse this machine: do not use them.
- Lists of file names come from ordinary pages without a query string: https://commons.wikimedia.org/wiki/Category:<name> (and the "next page" links only if they have no other form; if a list is long, the first page is enough) and from ordinary article pages https://ja.wikipedia.org/wiki/<title> and https://en.wikipedia.org/wiki/<title> for text about each building (floors, year built, tenants, renovations, what stands there now).
- This machine shares its outside address with many others and Wikimedia refuses a large part of the requests (HTTP 429). So: one request at a time, at least 6 s apart; on a refusal wait 10 s, then 30 s, then 2 min, then 5 min; after 8 refusals in a row pause 20 min; after three such pauses stop fetching and work with what you have. Choose by file name and category BEFORE fetching: at most 90 photographs in all, each at 960 px first and at 1280 px only where text must be read.
- The earlier notes on what works from this machine: ${S}/rel/v9/wt/.github/dev-notes/decisions.md (search for Wikimedia) and ${S}/rel/v9/wt/.github/dev-notes/stations/.
WHAT TO FIND: start from the categories of the crossing itself (Shibuya Crossing, Shibuya scramble crossing and their sub-categories by year), of QFRONT / Shibuya Tsutaya, the Center-gai entrance, Hachiko square and the Hachiko exit of Shibuya Station, MAGNET by SHIBUYA109, the buildings between Dogenzaka and Center-gai (the bookshop building with the big screens, the fruit parlour building, the corner drugstore), the buildings on the east side towards the railway bridge, and whatever else the category pages show standing at the crossing. Prefer daylight photographs from 2023 to 2026 that show a whole facade from the front or at a moderate angle; add close ones where signs can be read; add one or two night photographs per building for lit signs; keep older ones only where nothing newer exists (the buildings change: QFRONT was rebuilt inside and re-signed in 2024, the department store beside the station was demolished from 2020).
WRITE: ${D}/photos.json with, per photograph: the saved file, the Commons file name and page address, the date taken (from the name, the page or the picture), author and licence where you could read them, the place the camera stood and the direction it looks, which buildings and which of their sides it shows IN WORDS (by position: "the building left of the Center-gai entrance", and by name where a sign names it), what can be read in it; a contact sheet ${D}/photos/sheet-1.jpg, sheet-2.jpg … (numbered small pictures, 20 per sheet) for people who must find a photograph quickly; and ${D}/buildings-text.md with what the articles say about each building. Look at every photograph yourself. ANSWER: how many photographs, per building how many and from which years, which building has none or only old ones, what was refused.`

const D1 = (angle, file) => `${COMMON}
${SHEET}
YOUR JOB (read and think; no node, no browser; about 45 minutes): a DESIGN for the dense facade system, written to ${D}/${file} in plain English. You are one of two independent designers; your angle: ${angle}. First read the code map ${D}/CODEMAP.md (it exists now) and what it points to in ${REF}.
The design must cover, concretely enough that a builder can start:
1. Data: the format that describes one building's outside (start from the facade sheet above; say what you would change), where it is stored (per map tile, like data/struct/ in the repository), how it names the building it belongs to so that it still fits when the city data is updated, and its size per building.
2. Offline pipeline: from the city data, public photographs and map data to that format; which steps are automatic (measuring the model's own texture, window rhythm, colours), which are done by an AI reader looking at photographs, which need a person; how errors are caught.
3. Run time in the browser: how the walls of a described building are drawn from generic materials and standard parts without any photograph (materials, windows with depth, shopfronts, entrances, canopies, balconies, signs with real text, big screens, roof items), how the original textured walls are hidden, level of detail by distance, what happens on the lowest quality preset, draw calls, triangles, texture memory, the work on the main thread and in workers. Target: a phone; start time, hitches, memory and network of the published game must not get worse outside the preview, and the preview itself should stay within about 10 % of them.
4. Interiors from templates by kind of use, seen through the glass first (rooms that fit the window positions and storey heights), walk-in later: how the same data serves both.
5. The switch ?dense=1 and the compare button; how the prototype block is replaced and nothing else.
6. Text: how sign text is drawn (fonts on phones, Japanese), limits.
7. All of Tokyo: how many buildings (PLATEAU has about 2.8 million in Tokyo, most without photographs of every side), which get a reader and which only automatic rules, the data volume, the processing time and the AI reading effort per building and in total, in ranges with your assumptions spelled out.
8. What cannot be done or stays inaccurate, and the decisions the owner must take.
9. A build order for the prototype (what first, what can wait) with rough hours.
ANSWER: the path, your design in at most 40 lines, the three points you are least sure about.`

const D3 = `${COMMON}
${SHEET}
YOUR JOB (read and decide; no node, no browser; about 40 minutes): two designers wrote independent designs for the dense facade system: ${D}/DESIGN-a.md (run-time first) and ${D}/DESIGN-b.md (offline baking first). Read both, the code map ${D}/CODEMAP.md, and check their claims against the code in ${REF} where they matter (hooks, costs). Write ONE design ${D}/DESIGN.md that a builder can follow: take the better choice on each point, say why in one line each, keep it buildable within about a day for the prototype block, and keep every choice valid for all of Tokyo later. It must contain: the final data format (a JSON example and, if you bake, the baked form), the offline steps, the run-time module (files, functions, hooks into the existing code with file:line), the materials and parts list for the first version (name each part and its parameters), sign text, screens, level of detail, the quality presets, the interiors seen through glass, the preview switch and compare button, the test plan (pictures at fixed places and headings against the published game and against photographs; counts of triangles, draw calls, memory; the published game unchanged without the switch), the estimates for all of Tokyo (data, processing, AI reading; ranges with assumptions), the limits and the owner's decisions, and a build order in steps of two to three hours. ANSWER: the path, the design in at most 50 lines, the open questions.`

const MATCH = `${COMMON}
YOUR JOB (about 25 minutes; look at pictures, no browser): MATCH the photographs to the buildings. Read ${D}/inventory.json and look at ${D}/plan.png (labels B01 … and face ids), read ${D}/photos.json and look at the contact sheets ${D}/photos/sheet-*.jpg, then at single photographs where needed, and ${D}/buildings-text.md. Write ${D}/match.json: per building label its real name (and older names), its uses and tenants as far as the photographs and texts say, and the list of photographs that show it, each with the face id it shows, how well (whole facade / part / far / night), and the date; per photograph the labels it shows. Say which faces that look at the crossing have NO usable photograph, and which labels are not real separate buildings (one real building in several labels, or several in one). ANSWER: per label the name and the number of usable photographs per crossing-side face, the faces without photographs, the doubts.`

const READER = (b) => `${COMMON}
${SHEET}
YOUR JOB (about 30 minutes; look at pictures, no browser, no request to the outside): the FACADE SHEET of one building: label ${b.label}${b.name ? ' (' + b.name + ')' : ''}. Read its entry in ${D}/inventory.json (faces with sizes; the rectified but blurred face pictures ${D}/faces/${b.label}_<face>.jpg at 24 pixels per metre, on which you MEASURE positions) and in ${D}/match.json (its name and the photographs that show it, in ${D}/photos/), look at the plan ${D}/plan.png, read what ${D}/buildings-text.md says. Then look at every photograph of this building at full size and write ${D}/sheets/${b.label}.json in the format above:
- every face that looks at the crossing in full; the other faces of the building briefly (material and window rhythm from the face picture);
- colours as they are in overcast daylight (correct for sun, shade and night as well as you can; say how sure);
- count the windows and storeys, do not estimate where you can count; positions from the face picture, details and text from the photographs; where the photographs and the face picture disagree (the building changed), follow the NEWEST photograph and note it;
- every sign with its exact text as written (Japanese as Japanese), colours, size and position; big screens as screens; logos described in words only;
- entrances, canopies, balconies, outside stairs, roof items;
- under "unknown" and "not_extractable" everything you could not see or read, per face. Never fill a gap with a guess.
Check your file parses (python3 -c "import json,sys; json.load(open(sys.argv[1]))" <file>). ANSWER: the label and name, per crossing-side face what you extracted (counts: windows, signs with text, entrances, parts) and what you could not, your confidence per kind, the newest photograph's date.`

const SYNTH = `${COMMON}
${SHEET}
YOUR JOB (about 30 minutes; no browser): the EXTRACTION REPORT. Read every sheet in ${D}/sheets/, ${D}/match.json, ${D}/photos.json and ${D}/inventory.json; check each sheet against two or three of its photographs yourself (windows and storeys counted right, sign text right, colours plausible) and correct plain errors in the sheet files, noting each correction. Write ${D}/EXTRACTION.md in plain English: per building what could be read from photographs and what could not (materials, colours, window counts and positions, signs and their text, entrances, canopies and balconies, roof items, interiors seen through glass), how sure, and from which years the photographs are; then the summary across the block: what is reliably extractable, what only partly, what not at all and why (no photograph of that side, too far, night only, hidden by trees or screens, changed since the photograph), how much a reader needed per building (photographs looked at, minutes), and what this means for doing all of Tokyo (most buildings have no photograph of every side). List the questions for the owner. ANSWER: the path, the summary table in at most 40 lines, the corrections you made, the questions.`

const OUT = { type: 'object', properties: { path: { type: 'string' }, summary: { type: 'string' }, notes: { type: 'string' } }, required: ['summary'] }
const INV = { type: 'object', properties: {
  buildings: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, name: { type: 'string' }, faces: { type: 'number' }, crossing_faces: { type: 'array', items: { type: 'string' } }, faces_the_crossing: { type: 'boolean' } }, required: ['label', 'faces_the_crossing'] } },
  paths: { type: 'string' }, doubtful: { type: 'string' } }, required: ['buildings'] }

const mapP = agent(A1, { label: 'code-map', phase: 'Survey', schema: OUT, model: 'opus' })
const invP = agent(A2, { label: 'inventory', phase: 'Survey', schema: INV, model: 'opus' })
const phP = agent(A3, { label: 'photos', phase: 'Survey', schema: OUT, model: 'opus' })

const designP = mapP.then(async (map) => {
  const ds = await parallel([
    () => agent(D1('RUN-TIME FIRST: the walls are drawn by a shader and instanced parts from a small description per face, built in the browser when the tile arrives; as little baked data as possible', 'DESIGN-a.md'), { label: 'design-runtime', phase: 'Design', schema: OUT, model: 'opus' }),
    () => agent(D1('OFFLINE BAKING FIRST: a tool turns the city model plus the facade sheets into ready meshes and atlases per map tile, and the browser only loads and shows them', 'DESIGN-b.md'), { label: 'design-baked', phase: 'Design', schema: OUT, model: 'opus' }),
  ])
  const design = await agent(D3, { label: 'design', phase: 'Design', schema: OUT, model: 'opus' })
  return { map, ds, design }
})

const sheetsP = Promise.all([invP, phP]).then(async ([inv, ph]) => {
  if (!inv || !inv.buildings) return { inv, ph, error: 'no inventory' }
  const match = await agent(MATCH, { label: 'match', phase: 'Read', schema: OUT, model: 'opus' })
  const set = inv.buildings.filter((b) => b.faces_the_crossing)
  log('buildings that face the crossing: ' + set.map((b) => b.label + (b.name ? ' ' + b.name : '')).join(', '))
  const sheets = await parallel(set.map((b) => () => agent(READER(b), { label: 'read:' + b.label, phase: 'Read', schema: OUT, model: 'opus' })))
  const report = await agent(SYNTH, { label: 'extraction-report', phase: 'Read', schema: OUT, model: 'opus' })
  return { inv, ph, match, sheets, report }
})

const [design, sheets] = await Promise.all([designP, sheetsP])
return { design, sheets }
