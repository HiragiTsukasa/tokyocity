export const meta = {
  name: 'rally1-props',
  description: 'Rally round 1, finding 6 (benches, lamps, guide boards on station squares; garden walls, hedges, parked bicycles in residential streets) and the rest of finding 7 (street trees that repeat, walkers that lean and look alike): build, the one independent review, fixes',
  phases: [
    { title: 'Build', detail: 'one worker: what is there, rules, parts, counts and pictures', model: 'opus' },
    { title: 'Review', detail: 'one reader: code, log and pictures', model: 'opus' },
    { title: 'Fix', detail: 'the same checkout: findings repaired, all checks on the last commit', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const WT = S + '/wt/rally-props'
const REF = S + '/rally/ref10'
const BASE = S + '/wt/rally-one'
const GIT = 'git -c user.name="Claude" -c user.email="noreply@anthropic.com"'

const CONTEXT = `
"Tokyo Walk" is a static no-build browser game (three.js r160, plain ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone, third person. The published version is the tree ${REF} (commit b8c7422, address query ?v=10; never edit it; do not request the public site). World frame: metres, +x east, +z south, y up; js/geo.js converts latitude and longitude.

THE ORDER. A supervisor who plays the published game on a phone sends findings; we repair, publish and tell her what to check (all of round 1: ${S}/rally/round1-order.md, her answers: ${S}/rally/round1-answers.md). This job is her number 6 and the rest of number 7, in her words:
「6. 小物配置: 駅前広場のベンチ・街灯・案内サイン、住宅街の塀・生垣・駐輪などを定型部品で配置してください。」
「7. …街路樹の繰り返し感（大きさ・傾き・色のばらつき）、NPCの傾きと単調さを直してください。」 (the grass of 7 belongs to another job)
Her rule for anything with letters (answer to number 5): only what exists in reality (real shop and building names from the map data, real station names at real places); invented station name signs were removed on the owner's wish and must NOT come back; no invented words anywhere. Lettering itself is another job (number 5, later): your guide boards are made so that real text can be put on them then, and until then they carry no words (a plan drawn from the real streets around them, pictograms, arrows).
Not wanted now (her words): stretched wall textures; controls and UI. Her places for checking: 東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵. Her condition for everything: start time, hitches, memory and network must not get worse than the published version. The aim she names: the field map "more real, on the level of a game that works".

YOUR BASE is the tree ${BASE} (branch wt-rally-one: the published version plus the finished repair of her number 1: things stand on the ground; utility poles stand only along the smaller streets and always with wires; street trees stand in beds; log .github/dev-notes/progress/rally1-seat.md, inspectors .github/dev-tools/perf/seat.mjs, seatprops.mjs). Other jobs run at the same time in other checkouts and own these files, which you do not edit: js/ui.js, js/camera.js, js/dense*.js; the ground surfaces in js/cellmesh.js and the files it builds roads from (kerbs, corner cuts, tactile paving, lane markings, grass colour and grass edges are being rebuilt there: kerb lines will move a little, so keep your things at least 0.3 m away from kerb lines and never rely on the present colour of grass). If you need a change there, write it into your log as a request.

RULES OF THIS MACHINE: read ${S}/rally/RULES.md first; it holds, with these differences: (a) the address query in your checkout is ?v=10 and stays so; (b) the reference tree (published) is ${REF}; (c) EVERY browser run is started as   ${S}/perffix/run.sh rally <command and its arguments>   (one run per call, at most 235 s; it waits for its turn by itself; other jobs go first, so a run may wait long: plan each run to answer several questions, start it in the background and poll, never have more than one waiting, and use tools without a browser wherever they can answer: the cells and the things at the side of the street can be built and inspected in node, see .github/dev-tools/perf/seatprops.mjs, seatprops_rig.mjs, sweep.mjs, cells/).
`

const BUILD = `${CONTEXT}
YOUR JOB (about 6 hours). Checkout: git -C /home/user/tokyocity worktree add -b wt-rally-props ${WT} wt-rally-one   (scratch folder ${S}/rally/props/; log .github/dev-notes/progress/rally1-props.md in plain English; commit as you go: ${GIT} commit -m "WIP: <plain words>"; never push).
1. SEE IT. Pictures of YOUR BASE at phone size: the station squares at 東京駅前 (the first start), 恵比寿駅, 吉祥寺駅 and 祖師ヶ谷大蔵駅 (travel list), the scramble crossing (?lat=35.6595&lon=139.7005), 渋谷桜丘側, two residential streets (side streets 150 m from 祖師ヶ谷大蔵駅 and from 恵比寿駅) and a shopping street. Write down what stands there today, kind by kind, and what makes it look empty or wrong; for the street trees what repeats (size, shape, colour, spacing, lean); for the walkers what "lean" and "monotony" are in fact (watch them on flat ground, on a slope and on stairs; look for bodies tilted with the ground or the direction of travel, identical builds, clothes, speeds and steps).
2. EXPLAIN IT. How things at the side of the street and walkers are made today (files, functions, data): every kind, where its place comes from (which map objects the vector tiles really carry: benches, lamps, bicycle parking, walls, hedges, fences, information boards, trees; or rules), how instancing and draw calls are organised, how collision is given, and the causes of what you saw in point 1.
3. BUILD, with standard parts and by rule, real map objects first where the tiles carry them:
   a. Station squares and other paved places for walkers: benches (in small groups along edges and around trees, facing the open space, never in the walking lines between entrances, stairs and crossings), street lamps (along the edges and at regular distances, not doubling the lamps that streets already have), guide boards (a board on two posts with a plan of the real streets around it drawn from the cell's own data, north marked; no words), bollards where a square meets a carriageway.
   b. Residential streets: along the street side of the houses garden walls (block wall with a cap, plastered wall, wooden or metal fence) and hedges, 0.9 to 1.5 m high, on the houses' side of the street edge only, with a gap in front of each house (gate or car port, 1 to 3 m), the kind and height varied by house and steady along one plot; parked bicycles (one to three at house walls, more in front of shops and near stations; racks where the map has bicycle parking). Never across or inside a carriageway, pavement, footway, square, stair, crossing, driveway, track or water; never within 1.5 m of a mapped entrance or path; nothing new where the real building models show the ground floor as a shop front.
   c. Walking: walls, hedges and racks block as thin rectangles; a bicycle and a bench block lightly (he slides past); nothing may close a way that can be walked today: prove it by a reachability comparison (see 5c).
   d. Street trees: by seed per tree and per street: height and crown size (about plus or minus 25 %), a lean of up to 3 degrees in a random direction, turned at random, three or four crown shapes and natural tints, one kind per street as in real avenues, no two neighbours alike; young trees with a stake now and then. Same number of trees, no extra draw call.
   e. Walkers: upright against gravity wherever they walk (slopes, stairs, kerbs), turning smoothly; different heights and builds, clothes in the colours seen on a Tokyo street (many dark and muted, few bright), speeds from slow to brisk with step length to match, arms out of phase, now and then one who stands and waits or two walking side by side. Same number of walkers and no extra draw call unless you show why it is needed.
   Everything stands in the ground like the other things (the base's inspector must count your new kinds too). Made in steps that never hold the page longer than 8 ms; no texture download; no new request.
4. COST LIMITS against the PUBLISHED tree, at her five places and three more, on the mid and the low preset: triangles in view not above +3 %, draw calls +0 (at most +1 if you show that it cannot be avoided), time to make the things of a cell not above +10 % and no page step above 8 ms, memory after arrival not above +1 MB, no new request. Thin out by distance and by preset (low: fewer small things far away, never fewer near him) and say how.
5. PROVE on your LAST commit (numbers into the log; pictures before and after from the same spots, looked at by yourself):
   a. the places of point 1: what was empty or wrong is repaired; list what remains and why;
   b. the inspector over the cells of at least 60 map tiles of different kinds (centre, residential, hills, riverside): per new kind how many, how many stand in the ground, and how many stand on a carriageway, pavement walking line, footway, stair, crossing, track, water, inside a house or across a mapped way (target 0);
   c. walking: .github/dev-tools/perf/behave.js at 東京駅 and 渋谷; a reachability comparison base against yours over at least 40 cells (every spot he could reach before can still be reached; list the exceptions, target none); the game's phone-size suites (controls 19, travel list 23, map travel 81 in two parts, train 24, save 24, failing data 41; .github/dev-notes/progress/perf-gate.md says how);
   d. sameness: .github/dev-tools/perf/sweep.mjs: the ground, the streets and the houses are unchanged; only the things you mean to change differ;
   e. the cost table of point 4; every js file parses; node .github/dev-tools/perf/hints.mjs passes; README.md: the lines about things at the side of the street, trees and walkers are true.
ANSWER: commit (full hash); report: what was found, the rules as built (files, functions), the numbers of 5a to 5e; how_to_check: short plain steps for the supervisor on a phone at her places (address ending or name in the travel list, where to look, what she must see); open: what is not done or doubtful, exactly; finished = true only if everything is done and checked on your last commit. If time runs short stop at a committed state and say exactly what is missing (order of importance: 3e the walkers, 3d the trees, 3a the squares, 3b walls and hedges, bicycles).`

const REVIEW = `${CONTEXT}
You are the ONE independent reviewer of this job (her number 6 and the rest of 7). You READ ONLY: the diff (git -C ${WT} diff wt-rally-one HEAD -- js), the code around it as far as you need, the log ${WT}/.github/dev-notes/progress/rally1-props.md, and the before/after pictures in ${S}/rally/props/ (look at them: they are the evidence for what the player sees). No edits, no commits, no node, no browser.
THE BUILDER ANSWERED:
__BUILD__
WHAT I WANT: the faults that would let this change harm what a player sees or does on a phone, or leave her finding unrepaired, each with the place in the code and the concrete way it goes wrong. Look in particular at: (A) places: a bench, lamp, board, bollard, wall, hedge, rack or bicycle that can stand on a carriageway, in a walking line, across a footway, stair, crossing, driveway or track, in water, inside a house, in front of a door, on a bridge deck or under one, on a platform; at cell borders (doubled or cut things), on slopes (hanging or sunk), where the elevation arrives late; (B) walking: a wall or hedge that closes a way (alleys between houses, paths the map does not carry, the gaps before houses), things he gets stuck on, things other walkers and cars pass through; (C) truth: anything with invented words, anything that looks like a station name sign, a plan on a board that is not the real streets; walls drawn where the real building models show shop fronts; (D) the trees: variation that breaks the beds and the seating of the base, trees leaning into carriageways or houses, neighbours still alike, a visible pattern; (E) the walkers: still tilted somewhere (slopes, stairs, kerbs, turning), feet sliding (speed against step), the same clothes in a row, standing ones in a walking line or on a crossing, pairs that split or merge through each other; (F) cost: triangles, draw calls, time per cell, page steps over 8 ms, memory; what happens on the low preset; (G) the builder's own open list: what must be done before release.
RULES FOR FINDINGS: only what you can show from the code or the pictures (file and line or picture name, the concrete sequence, what the player would notice). No style remarks, no wishes for more tests, no guesses without a mechanism. Rank by harm. At most fourteen. For each: how sure (certain / likely / possible) and the smallest repair you see. Under "clean" say what you checked and found sound. Aim at 45 minutes.`

const FIX = `${CONTEXT}
You continue this job (her number 6 and the rest of 7) after its one independent review. Work in ${WT} (go on from its last commit; scratch folder ${S}/rally/props2/; continue the log .github/dev-notes/progress/rally1-props.md with a part "After the review"; commit after every finding repaired: ${GIT} commit -m "WIP: <plain words>"; never push).
THE BUILDER ANSWERED:
__BUILD__
THE REVIEW'S FINDINGS (take each as valid unless you can show from the code that it is wrong; then say so with the reason instead of changing code):
__REVIEW__
THEN complete, on YOUR last commit, everything of the builder's proof list that was left open or that your changes touch: pictures before and after at the places (looked at by yourself), the inspector counts over the map tiles, behave.js at 東京駅 and 渋谷, the reachability comparison, the six suites, sweep.mjs, the cost table against the published tree (triangles in view not above +3 %, draw calls +0 or +1 with the reason, time per cell not above +10 %, no page step above 8 ms, memory not above +1 MB, no new request), parse, hints, README.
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
const build = await agent(BUILD, { label: 'build-props', phase: 'Build', schema: DONE, model: 'opus' })
if (!build) return { build: null }
log('props built: ' + (build.finished ? 'finished' : 'not finished') + ' at ' + (build.commit || '').slice(0, 8))
const buildText = JSON.stringify(build, null, 1).slice(0, 9000)
phase('Review')
const rev = await agent(REVIEW.replace('__BUILD__', buildText), { label: 'review-props', phase: 'Review', schema: FINDINGS, model: 'opus' })
if (!rev) return { build, rev: null }
log('review of props: ' + rev.findings.length + ' findings (' + rev.findings.filter((f) => f.severity === 'high').length + ' high)')
phase('Fix')
const fix = await agent(FIX.replace('__BUILD__', buildText).replace('__REVIEW__', JSON.stringify(rev, null, 1)), { label: 'fix-props', phase: 'Fix', schema: DONE, model: 'opus' })
return { build, rev, fix }
