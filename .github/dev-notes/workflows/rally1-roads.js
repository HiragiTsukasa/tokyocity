export const meta = {
  name: 'rally1-roads',
  description: 'Rally round 1, finding 2 (road surface over pavement and crossing stripes; kerbs, corner cuts, kerb ramps, tactile paving, lane dashes) and the grass part of finding 7: build, the one independent review, fixes',
  phases: [
    { title: 'Build', detail: 'one worker: causes, rule, repair, counts and pictures', model: 'opus' },
    { title: 'Review', detail: 'one reader: code, log and pictures', model: 'opus' },
    { title: 'Fix', detail: 'the same checkout: findings repaired, all checks on the last commit', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const WT = S + '/wt/rally-roads'
const REF = S + '/rally/ref10'
const GIT = 'git -c user.name="Claude" -c user.email="noreply@anthropic.com"'

const CONTEXT = `
"Tokyo Walk" is a static no-build browser game (three.js r160, plain ES modules in js/, Web Workers: the ground, streets and houses of each map cell are built in a cell worker) in which the player walks through real Tokyo on a phone, third person. The published version is the tree ${REF} (commit b8c7422, address query ?v=10; never edit it; do not request the public site). World frame: metres, +x east, +z south, y up; js/geo.js converts latitude and longitude.

THE ORDER. A supervisor who plays the published game on a phone sends findings; we repair, publish and tell her what to check (all of round 1: ${S}/rally/round1-order.md, her answers: ${S}/rally/round1-answers.md). This job is her number 2 and the grass part of number 7, in her words:
「2. 道路の重なり: スクランブル交差点到着直後の足元で、道路面が歩道タイルと横断歩道の縞に重なっています。歩道優先の描画・切り抜き、縁石、交差点の隅切り、スロープ、点字ブロックを入れてください。車線の破線が交差点手前で唐突に終わる箇所も。」
「7. 芝生の蛍光色と直線境界（縁石）…を直してください。」 (the rest of 7, trees and walkers, belongs to another job)
Not wanted now (her words): stretched wall textures; controls and UI. Her places for checking: 東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵. Her condition for everything: start time, hitches, memory and network must not get worse than the published version. The aim she names: the field map "more real, on the level of a game that works".
Other jobs run at the same time in other checkouts and own these files, which you do not edit: js/ui.js (where he arrives), js/camera.js, js/props.js (trees, poles, street furniture, tree beds), js/dense*.js and the hooks for them. If your repair needs a change there, write it into your log as a request.

RULES OF THIS MACHINE: read ${S}/rally/RULES.md first; it holds, with these differences: (a) the address query in your checkout is ?v=10 and stays so; (b) the reference tree is ${REF}; (c) EVERY browser run is started as   ${S}/perffix/run.sh rally <command and its arguments>   (one run per call, at most 235 s; it waits for its turn by itself; other jobs go first, so a run may wait long: plan each run to answer several questions, start it in the background and poll, never have more than one waiting, and use tools without a browser wherever they can answer: the cell worker's output can be built and inspected in node, see .github/dev-tools/perf/sweep.mjs, cells/, seat.mjs).
`

const BUILD = `${CONTEXT}
YOUR JOB (about 6 hours). Checkout: git -C /home/user/tokyocity worktree add -b wt-rally-roads ${WT} b8c7422   (scratch folder ${S}/rally/roads/; log .github/dev-notes/progress/rally1-roads.md in plain English; commit as you go: ${GIT} commit -m "WIP: <plain words>"; never push).
1. SEE IT. Pictures of the published tree at phone size, looking down at the ground and along it: the scramble crossing where a traveller arrives (?lat=35.6595&lon=139.7005 and 20 m around), 東京駅前 (the first start), 渋谷桜丘側高架下, 恵比寿駅 and 祖師ヶ谷大蔵駅 (travel list), plus three junctions of other kinds (a wide avenue crossing, a T-junction of back streets, a crossing with an island). Name every fault you see of the kinds she lists: carriageway drawn over pavement tiles or squares, over crossing stripes, stripes over pavement, two surfaces flickering at the same height, lane dashes that stop in the open or run through a junction or a crossing, no kerb, sharp pavement corners at junctions, grass in a glaring green, grass ending in a raw straight line.
2. EXPLAIN IT. How the ground of a cell is made today: every kind of surface (carriageway by class, pavement, square and pedestrian area, footway, crossing, markings, grass and park, water edge, platform, bare ground), from which map data, in which order they are laid, what decides which one is seen where two overlap (height offsets, depth offsets, cutting, order), at cell borders and where a street ends in a junction. For each fault of point 1 the exact cause (file, function, the data at that spot).
3. THE RULE to build (change it only with a reason you write down):
   a. At every spot exactly one surface is seen, decided by cutting, not by height tricks: pavement, square and footway win over carriageway; crossing stripes lie only on carriageway and end at the kerb line; lane markings end at a stop line before a crossing or the junction mouth and never lie on a crossing or inside a junction; nothing flickers.
   b. Kerbs: between carriageway and pavement or square a kerb that one can see (a low step with its own stone colour and a face towards the road), following the cut edge; lowered to a ramp where a crossing meets it (スロープ) so that the stripes arrive at a ramp, not at a step; the walking height the game already uses (world.kerbAt and the like) and the collision stay consistent with what is drawn.
   c. Corner cuts (隅切り): at junction corners the pavement edge is rounded or cut the way Japanese junctions are (radius by street class), not a sharp point reaching into the junction, and the carriageway fills the junction mouth cleanly.
   d. Tactile paving (点字ブロック): yellow warning blocks across the pavement at each end of a crossing, and a guiding line along main pavements only where the map data says so or the street class makes it certain (say your rule); never on carriageway.
   e. Grass and park surfaces: a natural, slightly varied green instead of the glaring one (keep the game's noon light in mind), and an edge treatment where grass meets pavement or road (a low stone edging or kerb), so that no raw straight colour change remains.
   All of it built in the cell worker with the existing writers and materials: no new draw call if possible, no new texture download, no work on the main thread.
4. COST LIMITS against the published tree, at her five places and three more, on the mid and the low preset: triangles in view not above +2 %, draw calls +0, cell worker time not above +2 % over the 192 cells the tools use, memory after arrival not above +1 MB, no new request. If a part costs more, thin it out by distance or preset (low: kerb as a line of colour, no tactile blocks beyond 40 m) and say so.
5. PROVE on your LAST commit (numbers into the log; pictures before and after from the same spots, looked at by yourself):
   a. her five places and the three junctions: each fault of point 1 gone; list what remains and why;
   b. an inspector without a browser over the cells of at least 60 map tiles of different kinds (centre, residential, hills, riverside): area where two ground surfaces overlap at the same spot before and after (target: none beyond a 2 cm seam), crossings whose stripes leave the carriageway, lane dashes inside junctions or on crossings, pavement corners sharper than 60 degrees reaching into a junction, kerb length drawn, tactile blocks on carriageway (target 0);
   c. walking: .github/dev-tools/perf/behave.js at 東京駅 and 渋谷 (if a walking sum changes, show that it is only the kerb ramps and corners you changed and that no place became unreachable); the game's phone-size suites (controls 19, travel list 23, map travel 81 in two parts, train 24, save 24, failing data 41; .github/dev-notes/progress/perf-gate.md says how);
   d. sameness: .github/dev-tools/perf/sweep.mjs: only the ground meshes you mean to change differ;
   e. the cost table of point 4; every js file parses; node .github/dev-tools/perf/hints.mjs passes; README.md: the lines about roads, pavements and grass are true.
ANSWER: commit (full hash); report: causes found, the rule as built (files, functions), the numbers of 5a to 5e; how_to_check: short plain steps for the supervisor on a phone at her places (address ending or name in the travel list, where to look, what she must see); open: what is not done or doubtful, exactly; finished = true only if everything is done and checked on your last commit. If time runs short stop at a committed state and say exactly what is missing (order of importance: 3a, 3b, the lane markings, 3e, 3c, 3d).`

const REVIEW = `${CONTEXT}
You are the ONE independent reviewer of the repair of the ground (her number 2 and the grass of 7). You READ ONLY: the diff (git -C ${WT} diff b8c7422 HEAD -- js), the code around it as far as you need, the log ${WT}/.github/dev-notes/progress/rally1-roads.md, and the before/after pictures in ${S}/rally/roads/ (look at them: they are the evidence for what the player sees). No edits, no commits, no node, no browser.
THE BUILDER ANSWERED:
__BUILD__
WHAT I WANT: the faults that would let this change harm what a player sees or does on a phone, or leave her finding unrepaired, each with the place in the code and the concrete way it goes wrong. Look in particular at: (A) the cutting: can a surface vanish (a hole to the void, a pavement or square eaten by a wide road, a footway cut away, a crossing without stripes), at cell borders, at tunnels and bridges, under viaducts, on slopes, at dead ends and roundabouts; slivers and needles from cutting; work that grows badly with big squares (worker time); (B) kerbs and ramps: drawn height against walking height and collision (can he get stuck, hover or sink at a kerb, a ramp, a corner; do cars and walkers of the game still fit), kerbs across driveways and crossings, double kerbs where two cells meet; (C) corner cuts: junctions of odd shapes, very narrow pavements, corners that now cut into houses or leave bare ground; (D) tactile paving and lane markings: placed where they do not belong (on carriageway, in front of walls, on stairs; dashes on one-lane back streets), missing stop lines, the rule for guiding lines; (E) grass: colour under the game's light on the low preset, the edging where grass meets water, slopes and houses; (F) sameness and lateness: the same spot seen from two cells, ground replaced when the elevation arrives; (G) cost: triangles, worker time, memory, anything on the main thread; (H) the builder's own open list: what must be done before release.
RULES FOR FINDINGS: only what you can show from the code or the pictures (file and line or picture name, the concrete sequence, what the player would notice). No style remarks, no wishes for more tests, no guesses without a mechanism. Rank by harm. At most fourteen. For each: how sure (certain / likely / possible) and the smallest repair you see. Under "clean" say what you checked and found sound. Aim at 45 minutes.`

const FIX = `${CONTEXT}
You continue the repair of the ground (her number 2 and the grass of 7) after its one independent review. Work in ${WT} (go on from its last commit; scratch folder ${S}/rally/roads2/; continue the log .github/dev-notes/progress/rally1-roads.md with a part "After the review"; commit after every finding repaired: ${GIT} commit -m "WIP: <plain words>"; never push).
THE BUILDER ANSWERED:
__BUILD__
THE REVIEW'S FINDINGS (take each as valid unless you can show from the code that it is wrong; then say so with the reason instead of changing code):
__REVIEW__
THEN complete, on YOUR last commit, everything of the builder's proof list that was left open or that your changes touch: pictures before and after at her five places and the three junctions (looked at by yourself), the inspector counts over the map tiles, behave.js at 東京駅 and 渋谷, the six suites, sweep.mjs, the cost table against the published tree (triangles in view not above +2 %, draw calls +0, cell worker time not above +2 %, memory not above +1 MB, no new request), parse, hints, README.
ANSWER: commit (full hash); report: per finding repaired / shown wrong / left, with the change (file, function) and numbers before and after, then the proof list; how_to_check: short plain steps for the supervisor on a phone at her five places (address ending or name in the travel list, where to look, what she must see), replacing the builder's list; open: what is not done or doubtful, exactly; finished = true only if everything is done and checked on your last commit. Aim at about three hours; if time runs short stop at a committed state and say exactly what is missing (findings ranked high first).`

const DONE = { type: 'object', properties: { commit: { type: 'string' }, report: { type: 'string' }, how_to_check: { type: 'string' }, open: { type: 'string' }, finished: { type: 'boolean' } }, required: ['commit', 'report'] }
const FINDINGS = {
  type: 'object',
  properties: {
    findings: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, title: { type: 'string' }, where: { type: 'string' }, how_it_goes_wrong: { type: 'string' }, player_notices: { type: 'string' },
      sure: { type: 'string', enum: ['certain', 'likely', 'possible'] }, severity: { type: 'string', enum: ['high', 'medium', 'low'] }, smallest_repair: { type: 'string' } },
      required: ['id', 'title', 'where', 'how_it_goes_wrong', 'sure', 'severity'] } },
    clean: { type: 'string' },
  },
  required: ['findings'],
}

phase('Build')
const build = await agent(BUILD, { label: 'build-roads', phase: 'Build', schema: DONE, model: 'opus' })
if (!build) return { build: null }
log('roads built: ' + (build.finished ? 'finished' : 'not finished') + ' at ' + (build.commit || '').slice(0, 8))
const buildText = JSON.stringify(build, null, 1).slice(0, 9000)
phase('Review')
const rev = await agent(REVIEW.replace('__BUILD__', buildText), { label: 'review-roads', phase: 'Review', schema: FINDINGS, model: 'opus' })
if (!rev) return { build, rev: null }
log('review of roads: ' + rev.findings.length + ' findings (' + rev.findings.filter((f) => f.severity === 'high').length + ' high)')
phase('Fix')
const fix = await agent(FIX.replace('__BUILD__', buildText).replace('__REVIEW__', JSON.stringify(rev, null, 1)), { label: 'fix-roads', phase: 'Fix', schema: DONE, model: 'opus' })
return { build, rev, fix }
