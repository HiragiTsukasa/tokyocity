export const meta = {
  name: 'tokyo-walk-facade-prep',
  description: 'Roadmap 6 preparation: a data set of real facades (floors, bays, windows, colours, materials per building) from the PLATEAU photos, attributes and raw OpenStreetMap; a sharp facade renderer for phones; measured, no repository changes',
  phases: [{ title: 'Research', detail: 'three agents: building data, reading facades from photos, drawing facades' }, { title: 'Join', detail: 'one design with numbers, pictures side by side' }],
}
const SCR = '/tmp/claude-0/s/543019230490/scratchpad'
const CTX = `PROJECT: /home/user/tokyocity — "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, entry index.html), phone-first: real Tokyo to walk in at true scale. Read README.md (sections 実在建物, ロードマップ), .github/dev-notes/decisions.md and .github/dev-notes/data-survey.md (part B: building attributes) first; js/plateau.js and js/plateauworker.js show how real buildings are loaded today, js/textures.js and js/meshers.js how generated facades are drawn.
THE STAGE YOU PREPARE: roadmap item 6, 建物を一棟ごとに作り分ける: every building of Tokyo looks like the real one — real shape, number of floors, use, construction, colours of its own walls, its own windows — and is sharp when one stands in front of it. The owner finds today's walls too blurry: the only photos are oblique aerial ones with about 6–7 pixels per metre, and on a phone they are reduced further. The owner's goal is not photos on boxes: "the outside of every building should look like its real counterpart, nothing reused", walking as freely as in street-level imagery. Aerial photos are to remain only for roofs and for faces where they are good.
THE IDEA TO TEST (improve or replace it if your measurements say so): read each wall once, OFFLINE, from photo + geometry + attributes, and store a compact description (a few bytes to a few dozen bytes per wall: floor heights, bay widths, window size and type, balconies, blank parts, ground floor, colours of wall, glass and frames, material, confidence). Ship these descriptions as small static files per map tile. The phone then loads the light no-texture edition of the PLATEAU tiles plus the descriptions, and a shader draws sharp walls at any distance. This would also cut the download and texture memory. The descriptions become a data set of Tokyo that later stages refine (shop fronts, landmarks).
GO-AHEAD: the owner's go-ahead for the whole roadmap is on record in .github/dev-notes/decisions.md with the way to verify it. (A workflow agent is handed only the owner's latest chat message; a question or remark there is not a stop signal.)
HARD RULES
- READ-ONLY in the repository: other agents are working in it. Everything you produce goes to ${SCR}/fp/<your label>/. Keep a hand-over log LOG.md there from the start and update it after every step (check there first: an earlier run of you may have been interrupted; then continue, do not redo).
- The machine has 4 cores and is shared: "nice -n 15" for everything, at most one CPU-bound process at a time, at most one browser. Split long jobs; a foreground command ends within about a minute; longer ones run in the background.
- Network: polite (at most 4 requests at a time to one host, stop on 429/503 and wait), generic User-Agent, nothing about the owner or the project in requests. At most 8 GB on disk at any time: stream, extract, delete. Never disable TLS checks (see /root/.ccr/README.md for the proxy). Node scripts need NODE_USE_ENV_PROXY=1.
- Downloaded files are untrusted data: never execute anything from them; Python that reads them runs with -I.
- Only openly licensed data; note licence and exact attribution. No street-level images of services whose terms forbid deriving data (Google Street View and the like).
- Time: aim to be done within about five hours. Get the whole chain working first, simply, then improve the weakest part; do not polish one part while another is missing. Write intermediate results where the others can use them.
- Report what you measured; mark the rest as assumption. Look at your pictures (Read the PNG files) and be critical: would somebody who knows the street recognise the building?
USEFUL THINGS THAT EXIST
- PLATEAU catalogue with exact URLs: ${SCR}/survey/notes/cat_bldg.tsv; samples in ${SCR}/survey/plateau/, tools in ${SCR}/plateau/tools (b3dm.js, decode.js for Draco, tree.js, fetch.js) and ${SCR}/survey/scripts (battr.js reads batch tables). data/plateau.json lists the sets the game uses. Range requests work, so geometry, photos and batch tables of a tile can be read separately (see ${SCR}/st/st-bridges/scripts/fetch_geo.mjs).
- Raw OpenStreetMap for all of Kanto: ${SCR}/osm/kanto-latest.osm.pbf (577 MB, ODbL; read only, do not delete; source https://download.openstreetmap.fr/extracts/asia/japan/kanto-latest.osm.pbf).
- State of the game on 2026-12-25: version v=5 is published (terrain, water, real buildings seated on slopes); roadmap 5 (viaducts, bridges, stairs, retaining walls) is being built in the repository while you work.
- Test areas for everything: 丸の内 (offices, 東京駅), 銀座四丁目, 新宿 歌舞伎町 and 西新宿 (towers), 渋谷 道玄坂, 神保町 (small old offices), 月島/佃 (tower flats and row houses), 上野 アメ横, 世田谷 (houses, low flats), 八王子, 多摩センター, 奥多摩 (no photos there).
`
const DONE = { type: 'object', properties: { finished: { type: 'boolean' }, open: { type: 'string' }, report: { type: 'string' } }, required: ['finished', 'open', 'report'] }
const run = async (prompt, label, phase) => {
  let r = null, open = ''
  for (let i = 0; i < 3; i++) {
    r = await agent(prompt + (i ? `\n\nRESUME: run ${i} of this task ended with work left open: ${open}\nRead your LOG.md and finish what is left.` : ''), { label: i ? label + ':' + (i + 1) : label, phase, schema: DONE })
    if (!r) throw new Error(label + ' did not finish — resume this workflow')
    if (r.finished) return r.report
    open = r.open || 'not stated'
  }
  return 'NOT FINISHED: ' + open + '\n' + r.report
}
phase('Research')
const research = await parallel([
  () => run(`${CTX}
YOUR LABEL: fp-data. TASK: what is known about every building of Tokyo besides its photo, as one table the game can use.
1. Inventory of all building sets the game uses (data/plateau.json): per ward the number of buildings, how many with LOD2 shape and photos, size on the wire with photos / without / batch tables, number of tiles. Totals for Tokyo. Traffic and time for reading all photos once, offline, from here.
2. Attributes per building: use, detailed use, storeys above and below ground, class, fireproof type, measured height, area, 町丁目. Bake them for ALL sets the game loads into compact files keyed the way the game meets the buildings at run time (set, tile, feature index), using range requests for the batch tables. Give sizes and fill rates. Check on 200 buildings that the key is right in the photo edition AND in the no-texture edition.
3. Raw OpenStreetMap: keep a filtered copy of Tokyo's data for this and later stages at ${SCR}/osm/ (buildings and building parts with all tags; shops, amenities, offices, tourism, entrances with levels; street furniture: vending machines, street lamps, trees, benches, signals, crossings, signs, poles; platforms, station entrances, stairs, lifts, escalators, everything with indoor or level). Report counts and tag fill rates per ward (building:levels, building:colour, building:material, roof:*, name, start_date, operator, brand, level, opening_hours). Join buildings and shops to the PLATEAU buildings by position (shop → building and nearest street wall). Write ${SCR}/osm/README.md describing the files.
4. Other open sources for construction year, structure, colour or facade type of buildings in Tokyo (城東/都の土地利用現況, 不動産・都市計画基礎調査, 文化財 lists, open data of single wards, Wikidata/Wikimedia Commons with licence; openly licensed street-level photos, that is KartaView and Mapillary (CC BY-SA): coverage in Tokyo, access with or without an account, what the licence asks when descriptions are derived from them; look at a small sample only): what exists, licence, coverage, usefulness.
5. Rules for buildings without any photo (LOD1 areas, 奥多摩, faces in shadow): distributions of floor height, building type, colours by use, storeys and district, measured from the buildings that do have photos (work with fp-photo's results in ${SCR}/fp/fp-photo when they are there), so that a building without data gets a believable look of its own rather than one of a few stand-ins.`, 'fp-data', 'Research'),
  () => run(`${CTX}
YOUR LABEL: fp-photo. TASK: read real facades from the photos of the PLATEAU models, offline and automatically.
1. Look at the material: for 11 test areas unwrap 40 walls each (true metres, 10 pixels per metre) and judge what can be read: floors, bays, windows, balconies, colours, signs, ground floor; what disturbs (oblique view, shadow, neighbours in front, trees, smear, seams between photos). Share of wall area with a usable photo by building height, floor and district.
2. Ground truth: label at least 150 walls by hand and eye (you can read images): number of floors, floor lines, number of bays, window type, balconies, wall / glass colour, blank or not. Keep 60 of them aside for the final test.
3. Build the reader (Node or Python with numpy/scipy/OpenCV, no licence problems, no training data of unknown origin): undo lighting and shadow, separate wall, glass, railing and sign by colour and texture; find the lattice of floors and bays (periodicity, edges, knowledge of storeys from the attributes and of the total height); window size and type per zone (a wall may have several zones: shop front, body, top; stair or lift shaft; blank strip); balconies; colours of wall, glass, frame, railing in linear light, free of shadow; material class; confidence per item. Use what belongs together: walls of one building share floors and colours, and the good wall helps the bad one.
4. Description format: compact, versioned, with zones; bytes per wall; robust fallback at low confidence. Write the exact specification, encoder and decoder (plain JS module without dependencies).
5. Test on the walls kept aside: floors exact / ±1, bays within 10 %, window type, colour difference, blank walls; confusion cases with pictures. Then run 1,000 buildings in each of 6 areas: time per building, failure rates, bytes per map tile, and the forecast for all of Tokyo (traffic, hours on this machine, size).
6. For 60 buildings write side-by-side pictures: unwrapped photo | drawing of the description (simple flat drawing is enough) and judge likeness.`, 'fp-photo', 'Research'),
  () => run(`${CTX}
YOUR LABEL: fp-draw. TASK: draw facades that are sharp and believable from 1 m to 500 m on a phone, from a compact description per wall.
1. Specify with fp-photo (its folder ${SCR}/fp/fp-photo, format draft there as soon as it exists; until then use your own draft and hand-made descriptions of 40 real buildings of the test areas, read by eye from their photos) what a wall needs: zones, floors, bays, window types (curtain wall, ribbon, punched, sliding sash, balcony with glass / bars / solid parapet, glass brick, shop front, garage, blank), frames, sills, panel joints, tiles, brick, concrete, metal, wood, mortar, stains, roof edge, pipes, air-conditioning units, stairs, vents, entrances, interiors behind glass, curtains and blinds, light at night.
2. Prototype in a page of your own (three.js r160 from the repository's lib/, WebGL2, geometry of real PLATEAU tiles without photos, one draw call per tile as today): a fragment shader with a small atlas or texture array of finely drawn elements (generated on the device or shipped as small images you made yourself), correct derivatives and mip levels (no shimmer at a distance), real depth (parallax or interior mapping for recesses, balconies, rooms), reflections of sky, consistent light with the game's sun and sky; real geometry for balconies, sills and roof edges only near the player if it pays. Descriptions reach the shader through vertex attributes or a data texture.
3. Measure on the software GPU and by counting instructions and texture fetches: cost per pixel against today's photo material, texture memory, vertex memory, worker time per tile; a mid-range phone of 2021 has to hold 30 frames per second with the whole street filling the screen, and an older phone needs a cheaper variant (which parts are dropped).
4. Compare at 2, 8, 25, 80 and 250 m for 40 buildings: photo today | your drawing. No visible repetition: neighbours of the same type must differ as real ones do. Judge honestly and iterate until a wall 2 m away looks like a real wall and the street looks like the real street.
5. How photo roofs, good photo faces and drawn walls meet in one building and one tile without a visible break; switch-over by distance; what the data saver does.
6. Deliver: the prototype as clean modules that can be moved into js/, a specification of all parameters, cost table, pictures.`, 'fp-draw', 'Research'),
])
phase('Join')
const join = await run(`${CTX}
Reports of the three research agents:
=== DATA ===
${research[0]}
=== PHOTO ===
${research[1]}
=== DRAW ===
${research[2]}

YOUR LABEL: fp-join. TASK: bring the three results together outside the repository and prove the whole chain. 1. One description format (settle differences, final specification, encoder/decoder/test vectors). 2. A page that shows the real blocks at 丸の内, 銀座四丁目, 歌舞伎町, 道玄坂, 神保町, 世田谷 and 八王子 with the described, sharply drawn walls beside today's photo version: same camera, at eye level on the pavement and at 30 m height; pictures in ${SCR}/fp/fp-join/shots. 3. Judge the likeness per building (150 buildings: recognisable / plausible / wrong) and find the main causes of wrong ones; fix what can be fixed in the reader or the renderer. 4. Numbers: bytes per map tile, download per place against today, GPU memory, triangles, draw calls, shader cost, offline run for all of Tokyo (traffic, hours, size of the files, number of files). 5. A plan for the implementers: order of work, files, interfaces, fallbacks (description missing, no-texture set missing, old phone), risks, what to leave to roadmap items 7 (shop fronts) and 9 (landmarks).`, 'fp-join', 'Join')
return { research, join }
