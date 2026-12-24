export const meta = {
  name: 'tokyo-walk-structures',
  description: 'Roadmap 5: viaducts, expressways and bridges at measured heights with real shapes; footbridges, pedestrian decks, stairs, underpasses and tunnels to walk on several levels; retaining walls; one review, fix, verify',
  phases: [
    { title: 'Data', detail: 'measured heights, shapes and walls baked into small files' },
    { title: 'Heights', detail: 'railways, expressways and bridges at their measured height' },
    { title: 'Shapes', detail: 'piers, girders, arches, side walls, landmark bridges, elevated platforms' },
    { title: 'Levels', detail: 'footbridges, pedestrian decks, stairs, underpasses, tunnels' },
    { title: 'Walls', detail: 'retaining walls and terraces' },
    { title: 'Dependents', detail: 'vehicles, trains, people, props, map, arrivals on the new structures' },
    { title: 'Review', detail: 'four independent reviewers' },
    { title: 'Fix', detail: 'fix review findings' },
    { title: 'Verify', detail: 'release gate' },
  ],
}
const SCR = '/tmp/claude-0/s/543019230490/scratchpad'
const BR = 'claude/dazzling-albattani-mkq9ta'
const V0 = 'v=5', V1 = 'v=6'
const CTX = `
PROJECT: /home/user/tokyocity — "Tokyo Walk", a static no-build browser game (three.js r160 vendored in lib/, ES modules in js/, entry index.html) deployed from the main branch to https://laxiel.com/tokyo-walk/ . Phone-first (the owner checks it on a smartphone), so it must stay light. UI language Japanese. Read README.md first (概要, 構成, 地形, 川・堀・橋と線路, 実在建物, ロードマップ). Development notes live in .github/dev-notes/ (not deployed): decisions.md (what the owner decided), structures-data.md (REQUIRED for this work: measured heights, inventories, design numbers for roadmap item 5), progress/terrain-water.md (REQUIRED: decks, tracks, beds, openings, walking rules, hooks, scratch tools), progress/terrain-ground.md, progress/terrain-buildings.md, progress/terrain-dependents.md, terrain-data.md, data-survey.md. Test tools: .github/dev-tools/ (copies also in ${SCR}/tools).
GO-AHEAD: CLAUDE.md asks for an explicit start signal before any work. The owner gave it for the whole roadmap; it is on record in .github/dev-notes/decisions.md together with the way to verify it in the coordinator's transcript. (A workflow agent is handed only the owner's latest chat message, which may be a question or an unrelated remark. That is not a stop signal: do your task.)
DIRECTION (from the owner): the final goal is to digitise the real Tokyo and to walk freely inside it, as freely as if one could walk through street-level imagery without limits. Wherever real data exists, follow the real data; avoid anything that looks reused or stand-in; work in fine detail; be honest about what is not real.
KEY FACTS: true scale (CONFIG.WORLD_SCALE = 1). World frame = metres, +x east, −z north, y up = elevation T.P., origin Tokyo Station (js/geo.js). A z14 map tile is split into CONFIG.CELLS = 8 × 8 cells (≈248 m). Shared game object window.__tw (G): scene, camera, renderer, config, world, props, traffic, player, input, followCam, sky, ui, rail, places, save, plateau. Ground/roads/water/OSM footprints come from OpenFreeMap z14 vector tiles: js/tileworker.js (classic worker, packed per-cell data), js/world.js (streaming, collision, queries), js/meshers.js (main-thread time-sliced geometry builders), js/textures.js (procedural materials), js/water.js (water levels, banks, DECK HEIGHTS), js/tracks.js (level of railway tracks), js/beds.js (ground opened beside tracks), js/opening.js (mask that opens the ground), js/lattice.js + js/drape.js (the one ground surface per cell and every flat layer on it), js/step.js (step clock: loops longer than 3 ms are generators that yield on due()), js/terrain.js (elevation tiles). Real buildings: js/plateau.js, js/plateauworker.js (MLIT PLATEAU 3D Tiles). Everything that moves: js/player.js, js/camera.js, js/traffic.js, js/trainride.js; standing things: js/props.js. All relative module imports / Worker URLs / data fetches / injected tags carry the cache-busting query "?${V0}": anything NEW you add must carry the same query (the final verifier bumps everything in one go; mixed versions of one module are a critical bug).
RULES: Do NOT push to main (it deploys to the public site; only the coordinator does that after the release gate). Do NOT touch .github/workflows or CLAUDE.md. Static files only, no build step, no CDN at runtime. No TODO / 準備中 / placeholder text in shipped files. Never include personal data in outbound requests; use a generic User-Agent; be polite to public servers (low concurrency, cache downloads under ${SCR}). Scratch files go under ${SCR}/ (never in the repo). Keep the game bootable with zero console/page errors whenever you stop.
HAND-OVER LOG AND RESUME: before anything else check whether .github/dev-notes/progress/<your label>.md exists. If it does, an earlier run of this very task was interrupted (usage limit or restart): read it, inspect git log / git status / git diff to see the partial work, review it critically, and continue from there instead of starting over. Otherwise create it. Keep it current after every milestone (what is done, decisions and why, measured numbers, what remains, scratch tools and where).
COMMITS (agents that change files; reviewers never commit): at every milestone where the game boots with zero errors, and at the end of your work, commit everything with git add -A and a message whose subject starts with "WIP: " and whose last lines are exactly
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UoCaNNR8v9dCNNF7xufmcL
and push with: git push -u origin ${BR} (this work branch ONLY; never main; never force-push, amend or rebase; on a network error retry up to 4 times with a short back-off; if the push is rejected because the remote has commits you lack: git fetch origin ${BR} && git merge --no-edit FETCH_HEAD, push again, and say so in your report). Do not write any model name anywhere else in commits or files.
TEST HARNESS: ${SCR}/tools/shot.js (same as .github/dev-tools/shot.js): NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) node shot.js ../shots/<name> "<query>" <waitMs> [--mobile] [--eval "<js>"]; URL params: autostart=1 nosave=1 lat= lon= q=low|mid|high plateau=0|1 lite=0|1. Chromium + Playwright are preinstalled (never install Playwright). Many measurement scripts exist: ${SCR}/tw/tools (water stage: list in terrain-water.md section 9; Node harness hy.mjs runs decks, tracks and collision without a browser), tg/tools, tb/tools, td/ (terrain-dependents), gate/tools (release gate: boot matrix, controls, collision, passability, travel, train ride, save, failure injection, memory), terrain/tools, st/ (data of this stage). The scratch area can be lost on a container restart: then rebuild what you need. Headless uses a software GPU: frame times are not representative; draw calls, triangles, memory, bytes and main-thread task durations are. The machine has 4 cores: at most 2 browsers at a time; split long checks into parts that run side by side and end within about a minute each. LOOK at your screenshots critically (Read the PNG files): a numeric pass with a wrong-looking picture is a fail.
RETURN: "finished" = true only if your whole task is done and committed; otherwise say in "open" exactly what is left and why. "report" = your full report in plain text (what you built, measured tables, files touched, interfaces the next agents need, known limits, honestly).`

const DONE = { type: 'object', properties: { finished: { type: 'boolean' }, open: { type: 'string' }, report: { type: 'string' } }, required: ['finished', 'open', 'report'] }
// an implementer that returns unfinished work is sent on, at most twice, with what it left open
const build = async (prompt, label, phase) => {
  let r = null, open = ''
  for (let i = 0; i < 3; i++) {
    r = await agent(prompt + (i ? `\n\nRESUME: run ${i} of this task ended with work left open: ${open}\nThe go-ahead stands (see GO-AHEAD). Read your hand-over log and finish what is left.` : ''), { label: i ? label + ':' + (i + 1) : label, phase, schema: DONE })
    if (!r) throw new Error(label + ' did not finish (interrupted or failed) — resume this workflow')
    if (r.finished) return r.report
    open = r.open || 'not stated'
    log(label + ' left work open: ' + open.slice(0, 300))
  }
  return 'NOT FINISHED: ' + open + '\n' + r.report
}

// ================================================================ 1 Data
phase('Data')
const data = await build(`${CTX}
YOUR LABEL: struct-data.  YOUR TASK: turn the measurements of the preparation (.github/dev-notes/structures-data.md; files under ${SCR}/st/) into the files the game ships, plus the module that reads them. You do not change what the game shows; the next agents wire it in.
1. ONE LEVEL MODEL. For every way of the map that is above or below the ground — bridges, viaducts (also where the map does not mark them), ramps, footbridges, pedestrian decks, embankments, cuttings, underpasses, tunnels — a smooth line of heights (top of rail, road or deck, T.P. metres) with width, kind of structure, depth of the structure, height of parapet or noise barrier, piers (real positions where the models have them), source and confidence. Settle conflicts between the sources by their measured accuracy; join the pieces at the borders of data sets, wards and map tiles; stacked levels stay apart. Keep what physics demands and report every place where the data breaks it: gradient of railways at most 3.5 % (4 % on ramps to depots), no steps, headroom above streets, tracks and paths as measured, otherwise at least 4.5 m above a street, 5.0 m above a track, 2.5 m above a footway.
2. GAPS. Fill the gaps the reports name: with more sheets of the laser scan where the place matters (main lines, stations, the wards' centres), otherwise by interpolation between measured supports. State the share of length that is measured, interpolated, assumed, per class.
3. KEY TO THE MAP. The z14 tiles carry no usable way ids. The tile worker has to attach your data to its ways by position, direction and class. Prove it over all map tiles of Tokyo: share of length matched per class, false matches, stacked and parallel lines (二層高架, 複々線, 首都高 above a street).
4. STATIONS above the ground: platform edges, height above the rail, length, roofs as far as the data shows them.
5. SHAPES: landmark bridges and piers of the preparation in one compact format; true paint colours with the source of the knowledge.
6. FILES: small static files under data/ (one per map tile or per block of tiles; not more than about 800 files in all, because the site is deployed by FTP). Aim: at most 30 KB on the wire for a typical inner-city map tile, everything together below about 12 MB. Find out what the server of the public site compresses (HEAD requests with Accept-Encoding) and choose binary, JSON or gzip + DecompressionStream accordingly, with a fallback for browsers without it. Version field, checksum, bounds. Licence and attribution of every source in README and in the 出典 menu (js/ui.js) — the wording each source asks for.
7. READER: one module (js/structdata.js or a name that fits) that works in the tile worker, on the main thread and in Node: load, cache, evict, answer "what is here" for a way; a missing or broken file means "nothing known", never an error for the player.
8. BUILD SCRIPTS that made the files go to .github/dev-tools/structures/ with a short README (inputs, order, run time), so that the files can be made again when the data is updated.
VERIFY: heights against independent truth at 40 places from ${SCR}/st/st-levels/places.json and the lists of the reports; 200 random places looked at in section plots; no NaN, no step above 0.15 m along a line, tile borders equal on both sides; reader tested in Node and in the browser; sizes and number of files.
Return: format, API with examples, tables, known errors, what the next agents must know.`, 'struct-data', 'Data')

// ================================================================ 2 Heights
phase('Heights')
const heights = await build(`${CTX}
The previous agent made the data files and their reader. Its report:
=== DATA ===
${data}

YOUR LABEL: struct-heights.  YOUR TASK: every railway, road and path that is off the ground runs at its REAL height in the game, everything that moves on it included. The look of the structures (piers, girders, walls) is the next agent's work; keep today's simple slabs, but at the right place.
1. Tile worker: the structure data of a map tile is loaded together with the tile (in parallel, with a time limit; without it the tile is built as today). Ways are cut into ground / embankment / viaduct / cutting / tunnel pieces by the data. A viaduct the map does not mark becomes a deck with everything that follows from it: the streets below go through, no ballast bed, fence, level crossing or cutting on the ground below it, the ground below is ordinary ground (the ground of railway land under viaducts is paved or gravel, not grass), buildings and shops under the tracks stay.
2. js/water.js: measured heights are the supports of the deck solver; the taut string only fills what is not measured. js/tracks.js and js/beds.js: a track goes without a kink from the ground over the embankment onto the viaduct. Real embankments (they are in the elevation data) keep their slopes and walls.
3. Expressways: the fixed deck height (ELEV_Y in js/tileworker.js, World._deckY, buildDeck in js/meshers.js, DECK_Y in js/traffic.js) goes; measured heights, ramps that really reach the street, stretches in cuttings below street level (築地川区間 of the C1 between 銀座 and 築地) and at grade. Prefer ONE system for all decks: one place that answers heights, one list that carries people, cars and trains and is a roof for those below. Double-deck stretches and stacked ramps stay apart.
4. Cars, trains, pedestrians, signals, lamps on and below the decks: right height, pitch and roll; nobody appears on a track or an expressway.
5. Real buildings (PLATEAU): some models stand below or around viaducts (shops under the tracks, station buildings) and some ARE decks. Measure where models and decks intersect (at least 有楽町, 秋葉原, 上野, 中目黒, 高円寺, 錦糸町, 渋谷, 蒲田) and settle it so that no track runs through a roof and no roof cuts a deck, without hiding real buildings that are visible.
6. Fallback without data: today's behaviour. Late data must not make the ground jump under the player.
VERIFY: drawn height against the data at 60 places (within 0.3 m) incl. 東京, 有楽町, 神田 (three levels), 秋葉原 (総武線 above 山手線), 御徒町, 上野, 両国, 錦糸町, 中目黒, 高円寺, 荻窪, 蒲田 (two levels), 品川, 日暮里, 王子, 西葛西, 渋谷 (銀座線, 首都高3号), 日本橋 (C1), 箱崎, 大橋JCT, レインボーブリッジ, 立川 (モノレール), 多摩センター, 八王子; gradients along 10 lines; every way across them still walkable (${SCR}/tw/tools/xpass_all.sh: at the water stage 239 of 14,812 crossings were blocked; now fewer); passability bot at the seven areas (baseline 0, 0, 0, 0, 3, 0, 0); trains and cars sampled for 60 s; boots desktop and phone at 8 places with 0 errors; cost before and after (draw calls, triangles, heap, build steps, worker time, bytes). Pictures at eye level at 12 places, looked at critically against what you know of the place.
Return: what changed, API of the deck system, tables, what the next agents must know, known limits.`, 'struct-heights', 'Heights')

// ================================================================ 3 Shapes
phase('Shapes')
const shapes = await build(`${CTX}
Railways, expressways and bridges now run at their measured heights as plain slabs. Reports so far:
=== DATA ===
${data}
=== HEIGHTS ===
${heights}

YOUR LABEL: struct-shapes.  YOUR TASK: the structures look like the real ones, from below, from beside, from above and from afar. Somebody who knows 有楽町, 中目黒 or 日本橋 must recognise the place. New module(s) of your own (for example js/spans.js); hook: buildSpan / buildDeck in js/meshers.js.
1. RAILWAY VIADUCTS by type, following the data (width, number of tracks, piers) and what you know of the line: brick arches (1910) between 新橋, 有楽町, 東京 and 神田 with the later concrete and Shinkansen viaducts beside them; reinforced-concrete rigid frames with rows of columns (most lines); steel girder bridges with their paint over streets and rivers, with abutments of brick, stone or concrete; monorail beams on T piers (東京モノレール, 多摩モノレール), guideways (ゆりかもめ, 日暮里・舎人ライナー). Side walls, noise barriers (concrete, clear, panels), slab edges with drain pipes, undersides with beams, catenary masts and wires, walkways, signals where they belong. The space below: open, fenced, parked or closed with fronts (the shops themselves are roadmap item 7: leave a clean interface for them).
2. EXPRESSWAYS: steel box and plate girders, concrete boxes, portal frames and single columns at the real piers (never in a carriageway, on a track or in a doorway), double decks, noise barriers, parapets, lamps, joints, sign gantries only where they stand, drain pipes; the C1 over 日本橋川 on its piers in the river.
3. ROAD AND FOOT BRIDGES: girder depth, abutments, piers and parapets from the data; forms by span and age; railings that differ from bridge to bridge as in reality (by name and known design where there is one: 日本橋 with its lamps and stone arches, 聖橋, 万世橋, 常盤橋, 二重橋, 吾妻橋 red, 駒形橋, 厩橋, 蔵前橋 yellow, 両国橋, 新大橋, 清洲橋, 永代橋, 佃大橋, 勝鬨橋, レインボーブリッジ, 東京ゲートブリッジ, かつしかハープ橋, 音無橋 …): the baked shapes in their true colours; those seen from far (レインボーブリッジ from お台場) are drawn beyond the loaded cells.
4. STATIONS above the ground: platforms with edges and tactile strips, roofs on columns, screens and walls, at the true height and length, so that a train stops at a real platform; the way up belongs to roadmap 12–13 (no open holes, no stairs that lead nowhere).
5. SURFACES that hold at 2 m distance: concrete with formwork joints, stains, patches; painted steel with rivets or welds and dust; brick; stone; asphalt joints. Generated materials as in js/textures.js (atlas layers), each structure with its own colour, age and wear. Nothing that looks like the same block repeated.
6. COLLISION with piers, columns, abutments and walls at every height; the camera stays out of them; nobody can be trapped between columns and buildings.
7. SHADOWS and light below decks (darker, no light leaks), night lights where the game has them.
8. COST: merge into the existing meshes per cell; simple forms in the distance. Limits at the worst places (東京駅, 秋葉原, 日本橋, 渋谷, 箱崎, preset mid): at most 8 more draw calls and 60,000 more triangles than before your work, no build step above 50 ms on the phone profile (4x throttle); report real numbers.
VERIFY: pictures at eye level, from below, from 60 m beside and from above at 20 places, each judged against the real place (name what differs); piers against the data (distance), none in a carriageway or on a track; ramming 30 piers and walls; passability bot; boots; cost table before and after.
Return: types and rules, tables, interfaces (ground floor below viaducts for item 7, stations for 12–13), known limits.`, 'struct-shapes', 'Shapes')

// ================================================================ 4 Levels
phase('Levels')
const levels = await build(`${CTX}
Viaducts, expressways and bridges stand at their real heights with their real shapes. Reports so far:
=== DATA ===
${data}
=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}

YOUR LABEL: struct-levels.  YOUR TASK: walking on several levels, everywhere the map and the data say that people walk there.
1. FOOTBRIDGES: decks at the measured height (typical values and rules in structures-data.md), stairs with real steps, landings and turns, ramps for bicycles and prams, railings, lifts as closed shafts; feet of the stairs on the pavement, never in a carriageway or a house front. The typical Tokyo form: steel box girder, painted, with the name plate of the crossing and the patrol number.
2. PEDESTRIAN DECKS (ペデストリアンデッキ) and plazas on an upper level: 上野, 立川, 八王子, 多摩センター, 北千住, 新宿サザンテラス, 汐留, 大崎, 品川港南口, 天王洲, 豊洲, 町田, 錦糸町, 蒲田 … as real surfaces with edges, railings, columns, stairs, planting where mapped, and the ground level below them walkable.
3. STAIRS in the streets and parks: steps in their real number (height difference / 15–18 cm), side walls or stringers, handrails in the middle of wide ones; 愛宕神社 出世の石段, 日暮里 夕やけだんだん, 神楽坂, 赤坂, 目黒, 湯島, 高尾山 …
4. UNDERPASSES AND TUNNELS: road underpasses with their ramps, walls, ceiling, lights and the narrow footway beside the road; passages below railways; pedestrian subways between their mapped mouths; road tunnels that can be walked or driven through; long expressway and railway tunnels get a real portal and darkness, and cars and trains vanish inside without popping. Which can be opened is told by the rule in structures-data.md. Stairs down to subway stations are closed neatly until roadmap 12–13.
5. WALKING: the player always stays on the level where the feet are; stairs are climbed smoothly (feet on the steps, no jitter, right speed), no falling through or off, no invisible walls at the joints, no level change by walking below or above something; the camera works below decks, in tunnels and on narrow stairs; the rescue of js/player.js still works. Arrivals by map: a tap on a deck or bridge puts the player there; otherwise on the ground. Pedestrians use stairs, bridges and decks; cars use underpasses and tunnels.
6. MINIMAP: ways above and below are told apart.
7. Cost as before: no more than 4 extra draw calls and 25,000 triangles at the worst place; cell build in short steps.
VERIFY: all test places of ${SCR}/st/st-levels/places.json with the real player (what should be possible there is possible, up and down, both directions, walking and running, touch input too); a bot over every mapped footbridge, deck, stair, underpass and pedestrian tunnel of 110 map tiles (tools of the water stage: xpass, roam, holes): share that can be walked from end to end, list of the rest with causes; pictures at 20 places; boots; costs.
Return: what was built, tables, share that works, known limits with coordinates.`, 'struct-levels', 'Levels')

// ================================================================ 5 Walls
phase('Walls')
const walls = await build(`${CTX}
Reports so far:
=== DATA ===
${data}
=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}
=== LEVELS ===
${levels}

YOUR LABEL: struct-walls.  YOUR TASK: retaining walls (擁壁). Tokyo's hills are terraces held by walls; in the game they are still smooth slopes, because the ground is levelled 8 m beside streets and blended over 8 m more on a grid of 7.75 m. Houses therefore sink into slopes or stand on foundations.
1. Use the way recommended and measured in structures-data.md (walls from the 0.5 m ground grid, from the 1 m elevation tiles near the player, or derived from streets, lots and building footprints), with its data files.
2. The ground gets real steps: level lots, a wall between lot and street or between two lots, the right height on both sides; opening and faces as js/opening.js / js/beds.js do it for tracks and water. Walls follow lot lines and building sides, have copings, corners and gaps at entrances, garages, stairs and gates.
3. Looks by place and height: 間知石 in cement (diagonal pattern), stacked concrete blocks, cast concrete with drain pipes, 大谷石, tiles, rubble in the hills, dry stone at temples, plants hanging over; every wall with its own size, colour and age.
4. Buildings (PLATEAU and generated), street furniture, trees, stairs and arrivals follow the new ground: sills at the real height; compare the distribution of the base of buildings against ground and pavement before and after at 道玄坂, 宮益坂, 神楽坂, 九段坂, 目白台, 本郷, 麻布, 田園調布, 多摩センター, 八王子.
5. Walking: walls stop the player from both sides; nobody is caught on a lot without a way out: lots that are closed in reality (houses) stay reachable only where a mapped way or an open entrance leads. The camera does not look through walls.
6. Cost: within 3 draw calls and 20,000 triangles at the worst place, build steps short, bytes per km² stated.
VERIFY: walls against the 0.5 m grid of the sample sheets (position within 1 m, height within 0.3 m, share found, false ones); pictures at 14 places against the real ones; passability bot; stairs still join; boots; costs before and after.
Return: what was built, tables, known limits.`, 'struct-walls', 'Walls')

// ================================================================ 6 Dependents
phase('Dependents')
const deps = await build(`${CTX}
Reports so far:
=== DATA ===
${data}
=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}
=== LEVELS ===
${levels}
=== WALLS ===
${walls}

YOUR LABEL: struct-dependents.  YOUR TASK: everything else that must fit the new structures; go through the game as a player would.
- TRAINS: on viaducts and through elevated stations at the right height, stopping at the platforms; the ride scene (js/trainride.js) shows the city from the real height of the line, passes over streets and rivers and into tunnels where the line does; boarding from the street below a viaduct station still works.
- CARS: expressway traffic with ramps, underpasses, tunnels; no car on a pedestrian deck; signals and stop lines where streets pass below a viaduct; no lamp, tree, pole, wire, vending machine or sign inside a pier, stair, deck or wall; wires do not cross viaducts.
- PEOPLE on stairs, bridges, decks and in passages, in the right numbers.
- ARRIVALS (list, map, train, saved places) at stations below viaducts and beside decks: on the right level, free, with room for the camera. Old saves whose place is now inside a structure are put beside it.
- MINIMAP and the full map: levels readable, the player marker right.
- SOUND, light at night, shadows below decks if the game has them.
- README: sections on the structures, limits, sources; ロードマップ item 5 stays ◐ until the release gate.
VERIFY: a walk of 1.5 km each at 東京駅→有楽町→新橋, 秋葉原→上野, 中目黒, 渋谷, 新宿 (大ガード, 南口, サザンテラス), 日本橋→箱崎, 立川, 多摩センター, お台場 with pictures every 150 m, looked at one by one: list and fix what is wrong, whichever part it belongs to; four train rides; boots at 10 places; costs against the state before this stage.
Return: findings and fixes, tables, known limits.`, 'struct-dependents', 'Dependents')

// ================================================================ Review (one round, by the owner's decision)
const FIND = { type: 'object', properties: { findings: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, severity: { type: 'string', enum: ['critical', 'major', 'minor'] }, evidence: { type: 'string' }, suggestion: { type: 'string' } }, required: ['title', 'severity', 'evidence'] } }, checked_ok: { type: 'array', items: { type: 'string' } } }, required: ['findings'] }
const BUILT = `=== DATA ===
${data}
=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}
=== LEVELS ===
${levels}
=== WALLS ===
${walls}
=== DEPENDENTS ===
${deps}`
const LENSES = [
  ['fidelity', `Does it match the REAL Tokyo? Take the independent truth of ${SCR}/st (laser scan, bridge models, 0.5 m ground grid, raw OpenStreetMap) and your knowledge of the places. Check numerically: heights of 60 viaduct, bridge, footbridge and deck places, widths, piers, walls; then with pictures at eye level, from below and from above at 30 places: 東京駅〜有楽町〜新橋 (煉瓦アーチ), 神田, 秋葉原, 御茶ノ水 (聖橋, 松住町架道橋), 上野 (デッキ, パンダ橋), 両国, 錦糸町, 日本橋 and 江戸橋 (C1), 箱崎, 渋谷 (銀座線, 3号線, 歩道橋), 新宿 (大ガード, 甲州街道, サザンテラス), 中目黒, 目黒川 (大橋JCT), 高円寺, 蒲田, 品川, お台場 (ゆりかもめ, レインボーブリッジ), 勝鬨橋, 永代橋, 清洲橋, 隅田川 bridges, 王子, 赤羽, 立川, 多摩センター, 八王子, 愛宕神社, 日暮里, 目白台, 神楽坂, 田園調布. Look for wrong forms, colours and heights, floating or cut structures, holes, light leaks, flicker, repeated or stand-in looking parts where real data exists.`],
  ['walk', `Walking and motion on several levels. With keyboard and real CDP touch events (iPhone 13 emulation): up and down 40 stairs, footbridges, decks, underpasses and tunnels in both directions, walking and running; below viaducts between columns; along retaining walls; ram piers, walls, railings; try to fall off, to get below the ground, onto tracks or an expressway, to be trapped; the camera below decks, in tunnels, on stairs, between columns; cars, people and trains on and below every kind of structure (height, pitch, no mid-air, no popping); arrivals by list, map and train at 15 places with structures. Street-passability bot (tools under ${SCR}/gate/tools, ${SCR}/tb/tools/pass_all.sh) at 丸の内, 銀座, 西新宿, 歌舞伎町, 渋谷, 世田谷, 八王子, 奥多摩 against the last release. Report every place where the player gets stuck, jitters, floats, sinks or the camera misbehaves, with coordinates and a picture.`],
  ['perf', `Performance, memory and data on phones. Per preset (low/mid/high; iPhone emulation and desktop): draw calls, triangles, geometries, textures, JS heap at 東京駅, 有楽町, 秋葉原, 日本橋, 渋谷, 新宿, 中目黒, 立川, 世田谷, 奥多摩 against the state before this stage (git worktree of origin/main in a scratch folder); longest main-thread steps while streaming at 4x CPU throttle; tile-worker time; bytes per place and per km by host incl. the new files; leaks over a long session (1 km walk + 10 travels + 2 train rides); 1.5 Mbit/s network. Read the new code for dispose paths, unbounded caches, allocations per frame and accidental O(n²).`],
  ['robust', `Correctness and robustness. Read the new and changed code closely (git diff origin/main -- js data index.html css) and hunt for bugs. Then test: every new data file missing, truncated, slow, arriving late, from an older version; elevation, map and PLATEAU hosts down, slow, recovering; quality change at runtime; data saver; travel back and forth between far places; old saves; tile and cell borders through viaducts, bridges, decks, tunnels, walls; places without any structure data; the 2D map picker; cache-busting query consistent everywhere; licences and attribution of every new source with the wording it asks for; no TODO/placeholder text; README true; number and size of the deployed files.`],
]
phase('Review')
const findings1 = (await parallel(LENSES.map(([k, p]) => () => agent(`${CTX}
Roadmap item 5 (structures) was just built. Reports of the implementing agents:
${BUILT}

YOUR LABEL: review-${k}.  You are an INDEPENDENT REVIEWER. Do NOT edit repo files and do not commit (keep your hand-over log at ${SCR}/progress/c-review-${k}.md instead of the repo, and check there first whether an earlier run of you was interrupted). Do not trust the reports: reproduce. Your lens — ${p}
Report only real, reproduced problems with evidence (numbers, coordinates, screenshot paths, file:line), ranked critical / major / minor, each with a concrete suggestion. Also list briefly what you checked and found fine (checked_ok).`, { label: 'review:' + k, phase: 'Review', schema: FIND })))).filter(Boolean).flatMap(r => r.findings)
log(findings1.length + ' review findings')

phase('Fix')
const fix1 = await build(`${CTX}
Roadmap item 5 (structures) was built; reports:
${BUILT}

Independent reviewers found these problems:
${JSON.stringify(findings1, null, 1)}

YOUR LABEL: struct-fix1.  YOUR TASK: fix every critical and major finding and every minor one that is cheap, at the root cause (no hiding, no special-casing a test location). Re-test each fix with evidence and make sure the fixes do not undo each other. If a finding is wrong, show why. You may touch any game file. Return in the report: finding → fixed (how, evidence) / not a bug (why) / deferred (why), files changed, anything new you noticed.`, 'struct-fix1', 'Fix')

phase('Verify')
const verify = await build(`${CTX}
Roadmap item 5 is implemented; one independent review round and its fixes are done (by the owner's decision there is no second review round, so this gate is the last check). Fixer's report:
=== FIX ===
${fix1}
All review findings (severity: title): ${JSON.stringify(findings1.map(f => f.severity + ': ' + f.title))}

YOUR LABEL: struct-verify.  YOUR TASK — release gate. Be skeptical; do not trust the reports.
1. Bump the cache-busting query from ?${V0} to ?${V1} everywhere consistently (index.html script + css, every relative import in js/, dynamic imports, Worker URLs, importScripts, lazily injected script/css tags, data fetches that carry it) and prove no mixed versions remain.
2. Re-check on the final code EVERY critical and major finding above, and a sample of the minor ones; look for regressions the fixes may have introduced.
3. Full regression: node --check all js; boot desktop + iPhone emulation at low/mid/high with 0 console/page errors at 東京駅, 渋谷, 秋葉原, 日本橋, 世田谷, 立川, 奥多摩; keyboard and CDP-touch walking incl. stairs, footbridges, decks, underpasses; collision (10 buildings, 10 piers, 10 retaining walls, water); passability bot at 丸の内, 銀座, 西新宿, 歌舞伎町, 渋谷, 世田谷, 八王子, 奥多摩 against the last release; fast travel by list and by map (8 varied points incl. a deck and refused ones); train ride surface + subway + elevated through the 乗車 UI; save/restore incl. an old-format save; failures of every host and of the new data files; memory steady over 8 travels and 10 map open/close cycles; load numbers per preset at 東京駅, 渋谷, 秋葉原, 世田谷, 奥多摩; heights at 20 known structures; attribution line, 出典 menu, help text; README accuracy (ロードマップ item 5 to ☑ only if this gate passes).
4. Fix defects you find (small and medium); report anything larger precisely.
5. Final screenshots (iPhone viewport, mid) into ${SCR}/shots/final-c/: 有楽町 高架下, 秋葉原, 日本橋と首都高, 渋谷 歩道橋, 新宿 大ガード, 中目黒, 立川 デッキ, 愛宕神社の石段, 勝鬨橋, レインボーブリッジ from お台場, a retaining wall at 目白台, an underpass — list the paths.
Return a clear PASS/FAIL report: what you verified with numbers, what you changed, remaining known issues (honest), the commit id you pushed to the work branch, and anything that must not be shipped.`, 'struct-verify', 'Verify')
return { data, heights, shapes, levels, walls, deps, findings1, fix1, verify }
