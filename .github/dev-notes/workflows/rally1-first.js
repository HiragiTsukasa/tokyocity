export const meta = {
  name: 'rally1-first',
  description: 'Rally round 1, first part before the weekly allowance returns: one worker fixes where the player lands after fast travel and the camera inside buildings, one worker seats piers, stairs, boxes, trees and poles on the ground',
  phases: [
    { title: 'Fix', detail: 'two workers side by side in their own checkouts', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const REPO = '/home/user/tokyocity'
const BASE = 'ff75e45'

const common = (NAME) => `
You work on "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers, index.html) in which the player walks through real Tokyo on a phone: map data from OpenStreetMap vector tiles, real building models of the national 3D city data, measured terrain, and since roadmap item 5 viaducts, expressways, footbridges, stairs, underpasses and retaining walls at their real heights. The published version is commit 33ae870 (https://laxiel.com/tokyo-walk/).

THE ORDER. The owner has put a supervisor (ヴェロニカ) in charge of raising the field to a level "よりリアルに、ゲームとして成立できるレベル". She operates the published version on a phone and sends findings in rounds; we fix, publish, and report what was fixed, how, and how she can check it. This is round 1. The order is explicit (fix and publish), so the "wait for a start signal" rule of CLAUDE.md is satisfied for this task. Her full message: ${S}/rally/round1-order.md (read it). Excluded by her: stretched wall textures, controls and the design of the UI. Her check places: 東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵. Her condition: start time, hitches, memory and network must not get worse. You get one part of the round; a colleague works beside you on another part at the same time.

WORLD FRAME: metres, +x east, +z south, y up, origin 東京駅; lat = 35.6812 - z/110946, lon = 139.7671 + x/90425. スクランブル交差点 lies about at (x -6022, z 2408); 渋谷桜丘側 = south-west of 渋谷駅 around (x -5960, z 2690), with the JR viaduct, 国道246 under the expressway and the big footbridge with its stairs; 恵比寿駅 about (-5154, 3828); 祖師ヶ谷大蔵駅 about (-14260, 4205). The game's travel list knows every station by name.

RULES: ${S}/rally/RULES.md. Read it first and keep to it (one browser at a time under the lock, your own scratch folder ${S}/rally/${NAME}/, no push, no request to the outside world beyond the cache server, economy: the weekly allowance is almost used up).

YOUR CHECKOUT: git -C ${REPO} worktree add -b wt-rally-${NAME} ${S}/wt/rally-${NAME} ${BASE}   (if it exists, a run before you was cut off: read your log and git log first and go on). Work only there. Your log: .github/dev-notes/progress/rally1-${NAME}.md in your checkout, written AS YOU GO (what you found, with numbers; what you changed and why; what is checked; what is open): a cut-off run must be able to continue from it, and the coordinator writes the report for the supervisor from it. Commit after every step that works.

WHERE TO LOOK: README.md (how the game is built; sections on terrain, structures, load). .github/dev-notes/progress/perf-gate.md (the last release gate: its first lines name the tools for starts, arrivals, walks and pictures in .github/dev-tools/perf/: arrive.js, sess.js, still.js, pix.js, behave.js, near.js, lib.js, sweep.mjs, meshsame.mjs; near its end it names the game's own phone-size test suites). .github/dev-notes/progress/struct-verify.md (the gate of roadmap item 5 with its walk routes and its air sweep under .github/dev-tools/gates/). The handle for tools in the page is window.__tw (world, player, followCam, renderer, plateau ...).

WHAT IS EXPECTED OF A FIX: find the cause in the code and repair the rule for all of Tokyo, not for the one place (she will look at other places next). Prove it with a tool that counts the fault before and after over many places, not only hers, and look at pictures yourself (Read tool) at her places before and after. Nothing else the player sees or touches may change by accident: say exactly what changes. Keep the cost small and say what you added per frame, per arrival or per cell; the coordinator measures start time and memory against the published version after you (timing runs are not your job).

YOUR ANSWER: commit = your last commit (on your local branch wt-rally-${NAME}). report = for each finding: the cause (file, function), the repair, the counts before and after, the pictures (file names), and what else changes for the player. how_to_check = short plain steps by which the supervisor can see each repair in the published game on a phone (the place by its name in the travel list, where to walk, what to look at). open = what is not done or doubtful, exactly. finished = true only if every point of your part is repaired and checked. Aim at about three hours of work; if time runs short, stop at a committed state and say exactly what is missing.
`

const ARRIVE = `
YOUR PART (name: arrive): findings 3 and 4 of the order.

FINDING 3, 出現位置: 「恵比寿・祖師ヶ谷大蔵でファストトラベル到着時に車道中央に立ちます。歩道・駅前広場の点へ寄せてください。」
- Where an arrival puts the player: js/ui.js (around its two calls of world.nearestWalkable), js/world.js nearestWalkable(), js/main.js (first spawn), js/trainride.js (getting off a train). Reproduce at both stations through the travel list. Then measure today's rule over ALL stations of data/rail.json if you can do it without a browser (the cell data can be built in node: .github/dev-tools/perf/cells/ and lib.js), else over at least 80 stations of all operators in the browser: on what does the player stand after arriving (carriageway, pavement, station square or other pedestrian area, footway, track bed, platform, inside a building, on a deck ...) and how far from the station's point.
- The rule to reach: an arrival at a STATION (travel list, getting off a train, first spawn) puts the player where a person would stand: a station square or other pedestrian area first, else the pavement of the nearest street (well inside it, not on the kerb line), else a footway; never a carriageway, a track bed, a crossing, the inside of a building or wall, water, a stair, or a spot under a low deck; as near to the station's point as such a place exists (say within 80 m; if there is none, today's rule). The heading: the player looks along the street or towards the station, not into a wall a metre ahead (keep today's heading rule if it already does that; say what you do). An arrival by a tap on the map keeps the tapped point (the player chose it) and today's rule; so does the restore of a saved place.
- It must come out the same on every start and every device: it may depend only on map data the arrival gate has already waited for (the cell under the point and its neighbours: world._arrived / _ready), never on what happens to be loaded later, and the search runs when the city stands (see how js/ui.js waits before it searches). It runs once per arrival: bound its cost to a few milliseconds.

FINDING 4, カメラ衝突: 「東京駅へ戻った直後にカメラが建物にめり込みます。建物が間に入ったらカメラを手前に引く回避を入れてください。」
- js/camera.js (FollowCamera) already has an avoidance. Find out why it fails right after the return to 東京駅 (travel list: 東京駅, another station, 東京駅 again; also the first spawn, a map tap, getting off a train): is the first picture after an arrival taken before the avoidance has run (snap); are the real building models (js/plateau.js) or the structures of item 5 (walls and piers of viaducts, decks, retaining walls, station halls) missing from what it tests; is only the camera's point tested and not the way from the player to it; is the near plane inside a wall?
- The rule to reach: whenever a building (generated or real model), a wall, pier or deck of a structure, or the ground lies between the player and the camera, the camera comes forward to just in front of it, in the very first picture after any arrival too, at every pitch. It never shows the inside of a wall or a model, and never looks down through a deck when the player walks under it. It moves without jumping or trembling and eases back when the way is free; with the player's back against a wall it stays sensible (the player may fill the view; no picture from inside the wall). The cost per frame is small and fixed (a few tests against the look-up squares of js/world.js; no new objects per frame).
- Measure with a tool: scripted sessions at 12 places at least (東京駅 after returning, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵, under the viaduct at 有楽町, a narrow housing street in 世田谷, a footbridge at 渋谷, 新宿西口, 秋葉原 under the tracks, 日本橋 under the expressway, 奥多摩 on a slope), turning the camera all round at three pitches, right after arriving and while walking: the frames in which the camera's point lies inside a building footprint or model, or the way from the player to the camera crosses a wall, before and after (after: 0, or every rest explained).

YOUR FILES: js/ui.js (the arrival code only: nothing of the look of the UI), js/main.js, js/camera.js, js/player.js, js/trainride.js, and in js/world.js the walkable search and what the camera asks. Your colleague (name: seat) owns everything that builds meshes and places objects (js/spans.js, stairs.js, railhouses.js, structures.js, props.js, cellmesh.js, cellbuilder.js, tileworker.js ...): do not edit those; if you need something there, write it into your report.
ALSO RUN before you finish: every js file parses (node --check); node .github/dev-tools/perf/hints.mjs passes; the game's own phone-size suites (controls, travel list, map travel, train, save, failing data) pass, or differ only where the new landing rule intends it (adapt an expectation only with the reason in your log); behave.js at 東京駅 and 渋谷: the walking sums equal those of the reference tree, the camera sums differ only by the avoidance (say so).
`

const SEAT = `
YOUR PART (name: seat): finding 1 of the order, the first priority of the round.

FINDING 1, 接地の吸着: 「渋谷・桜丘側の高架柱の下端が浮き、階段が地面・高架とつながっておらず宙に浮いた箱に見えます。店舗箱やバス停のような構造物も地面から浮いています。配置時に地形高さへ底面を吸着させ、基礎を少し埋めてください。街路樹の植樹桝（根元の土の面）、電線のない電柱も対象です。」

1. Look with her eyes first: in the reference tree stand at 渋谷桜丘側 (coordinates above) at eye level and walk the 300 m around: the JR viaduct, the piers of the expressway over 国道246, the footbridge and every stair of it, the boxes under the viaduct, bus stops, trees, poles. Take pictures of everything that does not sit on the ground or does not meet what it belongs to. Then the same, shorter, at スクランブル交差点, 東京駅前, 恵比寿, 祖師ヶ谷大蔵.
2. Build the inspector: a tool that, for every placed thing in a set of cells, compares its lowest face with the ground it stands on (the same ground the game draws and walks on: terrain, cut and filled ground, pavement level: see js/terrain*.js, js/drape.js, js/wallground.js and how js/props.js asks for heights) at all corners of its footprint; and for stairs and ramps also the head: does the top landing meet the edge of the deck or bridge it leads to (gap in plan and in height), are the side walls and the deck's edge closed. Kinds at least: columns and piers of viaducts, expressways, footbridges and decks (js/spans.js); stairs and their side walls (js/stairs.js, js/waysteps.js); lift shafts; boxes under viaducts (js/railhouses.js); generated houses; bus stops and shelters, vending machines, signals, signs, lamps, utility poles, trees and their pits, fences and walls of plots (js/props.js, js/cellmesh.js). If it can run in node on the cell data (the cell builder runs in node: see .github/dev-tools/perf/sweep.mjs, cells/, lib.js), run it over at least 100 tiles of different kinds of town (flat, hills, river banks, big stations) besides her places, and cross-check ten of its findings in the browser.
3. Repair the rules kind by kind, the kinds with the most faults first:
   (a) everything placed takes the ground at ALL corners of its footprint, not at its centre only, and carries a base that reaches at least 0.4 m below the lowest of them (piers: a footing block; boxes and houses: a plinth; posts, poles, trunks: the shaft itself goes down), so that no slope and no later change of the ground (elevation arriving late replaces the ground: js/world.js, and js/plateau.js _seat for the models) shows a gap;
   (b) stairs: the foot lands on the ground or pavement with its lowest riser and its strings going into it; the head meets the deck edge exactly (same height, no gap in plan, side walls and deck edge closed); where the data leaves a gap of up to about 2 m between the end of a stair and what it obviously leads to, close it with a landing;
   (c) boxes under viaducts close up to the underside of the deck above them (no strip of sky between) unless the real thing is open there;
   (d) trees: the soil of the pit lies in the pavement (flush, with its edging) and the trunk starts in it; no pit on a carriageway;
   (e) poles: say what kinds of poles exist and seat all of them. "Poles without wires": find out why utility poles stand without wires where they do (a rule, or wires lost at cell borders or beyond a distance) and put it into your report with pictures; repair it if it is a fault; do not invent anything.
   If time is short, this order: the inspector, piers and stairs at her place, boxes, then trees and poles.
4. What must stay as it is: walking and collision on and under everything (the walk routes of the item-5 gate, the behave.js sums, the join test of stairs and decks 10,287 of 10,287; the count of stair walks that stop must not rise); cars and trains; the air sweep of the item-5 gate (its counts of plates nothing carries and of spots without ground should fall; none may rise); the work of the cell worker (CPU per cell and triangles in view: say the change, aim under +2 %).

YOUR FILES: everything that builds meshes and places objects (js/spans.js, stairs.js, waysteps.js, railhouses.js, structures.js, structlevels.js, lowways.js, props.js, cellmesh.js, cellbuilder.js, tileworker.js and what they use). Your colleague (name: arrive) owns js/ui.js, js/main.js, js/camera.js, js/player.js, js/trainride.js and, in js/world.js, the walkable search and what the camera asks: do not edit those; if you need something there, write it into your report.
ALSO RUN before you finish: every js file parses (node --check); node .github/dev-tools/perf/hints.mjs passes; the cell checksums against the reference tree (say which kinds of cells change and that nothing else does: sweep.mjs and meshsame.mjs show how to compare); the join test; behave.js at 東京駅 and 渋谷; near.js at 渋谷 (railings and treads there in every frame); pictures at her five places before and after.
`

const DONE = {
  type: 'object',
  properties: {
    commit: { type: 'string' },
    report: { type: 'string' },
    how_to_check: { type: 'string' },
    open: { type: 'string' },
    finished: { type: 'boolean' },
  },
  required: ['commit', 'report', 'finished'],
}

const [arrive, seat] = await parallel([
  () => agent(common('arrive') + ARRIVE, { label: 'arrive', phase: 'Fix', schema: DONE, model: 'opus' }),
  () => agent(common('seat') + SEAT, { label: 'seat', phase: 'Fix', schema: DONE, model: 'opus' }),
])
return { arrive, seat }
