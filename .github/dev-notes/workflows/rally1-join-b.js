export const meta = {
  name: 'rally1-join-b',
  description: 'Rally round 1, join B: merge the street furniture / trees / walkers work and the four follow-up points (near camera view, bridge ornaments, poles while loading, the dent) into the tree that already holds the roads; fit signals, things and walkers to the new ground; one joined candidate, its ONE independent review, repairs',
  phases: [
    { title: 'Merge', detail: 'props and the follow-up points into the merged tree; conflicts; checks without a browser', model: 'opus' },
    { title: 'Fit', detail: 'two builders in parallel: signals and crossings from the arm records | things and walkers on the new ground', model: 'opus' },
    { title: 'Join', detail: 'merge the two fits, all checks, pictures, hand-over for the release gate', model: 'opus' },
    { title: 'Review', detail: 'the one independent review of this stage', model: 'opus' },
    { title: 'Repair', detail: 'repairs of what the review found', model: 'opus' },
  ],
}

const A = args || {}
const BASE = A.base        // full hash of wt-rally-12 after join A
const S = '/tmp/claude-0/s/543019230490/scratchpad'
const PUB = 'c0641a281f87a3f7d573c64974ab7e8420538dc7'
const PROPS = '8a443f09c6b90ac280d18b3e3e309ac967405fcc'
const R1B = 'ea09316aadd32fecd9895fd2c3c77ea3e68fd869'
const J = S + '/rally/join12'
const GIT = 'git -c user.name="Claude" -c user.email="noreply@anthropic.com"'

const COMMON = `Tokyo Walk is a browser game (a static site: plain ES modules in js/, three.js, web workers, no build step) in which one walks through real Tokyo built from map data on a phone. Repository: /home/user/tokyocity (never work in that folder itself; all work happens in git worktrees under ${S}/wt).
FIRST read the shared rules for everyone on this machine: ${S}/rally/RULES.md (one browser for the whole machine, started only through the queue tool; your class is: rally; a run may wait 10 to 30 minutes, so plan each run and prefer tools without a browser). They hold for you in full.

THE SITUATION. A supervisor checks the published game in rounds and sent findings; four pieces of work answer them and must become ONE tree that is then measured and published. Her words are in ${S}/rally/round1-order.md (the round), ${S}/rally/round1-answers.md and ${S}/rally/r1b/ORDER.md (her check of the published version and four further points).
 PUBLISHED = commit ${PUB} (address query v=11; untouched reference tree ${S}/rally/ref11: never edit it; "published" means this tree).
 THE MERGED TREE = worktree ${S}/wt/rally-12, branch wt-rally-12, at ${BASE} when this stage began. It holds PUBLISHED plus ROADS (surfaces of a cell cut so that one remains at every spot: js/streetplan.js; kerbs 15 cm, low kerbs 11 cm, slopes at crossings, rounded corners, tactile blocks and guide lines, gutter strips, dull grass with stone edgings, paint by the ground shader, cars that wait at the painted lines). Read: its log .github/dev-notes/progress/rally1-join.md and rally1-roads.md in that tree, the hand-over ${J}/STAGE-A.md, and the independent check of that merge ${J}/VERIFY-A.md (its section NEXT STAGE says exactly what js/props.js and js/tileworker.js still need).
 PROPS = commit ${PROPS} on branch wt-rally-props (checkout ${S}/wt/rally-props: READ ONLY; its base d9aad22 is an ancestor of PUBLISHED; its address query is still v=10). Benches, lamps, bollards, guide boards on station squares; garden walls, fences, hedges, pots, bicycles in residential streets (js/props.js: smallThings, _dress, emitThing, _small, push, _groundChanged, _reDress, _clash, wallBy, _realWall, mats.near, _due); street trees of five kinds that differ (treeTemplates, _treeKinds); walkers that stand upright and differ (js/traffic.js: geoWalker, dress, _spawnPed, _updPeds, _door); js/world.js (Props.push asked in World.collide), js/surfaces.js (STYLE_DOORS), one line in js/cellmesh.js (buildBuilding hands on b.look and b.door: must stay). Log: .github/dev-notes/progress/rally1-props.md in its checkout (part 14 = its requests); inspector .github/dev-tools/perf/things.mjs.
 R1B = commit ${R1B} on branch wt-r1b (checkout ${S}/wt/r1b: READ ONLY; its base is PUBLISHED, query v=11). The near camera view that keeps the player in the picture in tight places, translucent when very near (js/camera.js, js/player.js), the triangles of landmark bridges known to the camera (js/structures.js), no pole or wire drawn before its partner is there (js/props.js), single wall points measured too high lowered (js/cellwalls.js, js/walldata.js, js/cellbuilder.js). Hand-over ${S}/rally/r1b/HANDOVER.md (the same as .github/dev-notes/progress/rally1b-join.md there), logs rally1b-camera.md, rally1b-poles.md, rally1b-dent.md; tools .github/dev-tools/perf/wires.mjs, .github/dev-tools/rally/shown.mjs, marks.mjs, cam.js, cam.mjs, boom.mjs.
 Known from trial merges: R1B merged into the merged tree without a conflict at its state 60f995e; since then the repairs of join A changed one line in _recheckNeighbours of js/props.js ("|| cornerOpen(cell.patches, x, z, 0.1)" in the test called bad), a function R1B rewrote: the effect of that line must stay, whatever git says; PROPS against R1B conflicts in js/props.js, where the end of _onDisposed must stay "this._free(rec); this._veilBy(cell);".
Scratch folder of this stage: ${J} (pictures in pic/; measuring folder perfab/ with links tools, ref = published, me = the merged tree; the merged tree is also linked for the measuring harness as ${S}/perfab/j12). Nothing is pushed by you; the coordinator publishes. The address query stays v=11 in every file (the coordinator raises it at the release); a branch that still says v=10 is raised on a helper branch before it is merged, exactly as the release script does:  for f in $(grep -rlE '\\bv=10\\b' index.html js css .github/dev-tools); do perl -pi -e 's/\\bv=10\\b/v=11/g' "$f"; done
Do not touch any js/dense*.js file or anything of the "dense" prototype. Never write into another job's folder or checkout. Repairs are by rule and for all of Tokyo, never for one place.

TOOLS in the trees (read the comment at the head of each before use; no browser unless said): .github/dev-tools/perf/seat.mjs (what the cells build stands on the ground), seatprops.mjs (every small thing at the side of the street), things.mjs (PROPS: the new small things), wires.mjs (R1B: nothing without wire at any step of loading), sweep.mjs (cells the same in two checkouts and in different building orders), hints.mjs, behave.js and sess.js (browser: walking sessions), arrive.js (browser); .github/dev-tools/rally/cam.mjs, boom.mjs, shown.mjs, marks.mjs, calm.mjs, spots.mjs (camera and arrivals, ROOT=<checkout>), cam.js (browser; PERFAB=${J}/perfab/ node cam.js <me|ref> <places> …), .github/dev-tools/rally/roads/ (insp.mjs = the inspector of the surfaces, cnt.mjs = the crossing counter), in the merged tree .github/dev-tools/rally/roads/ also underfoot.mjs (what every thing stands on: road, stripes, tactile), neigh.mjs (things left on the corner of a neighbour cell), border.mjs, slits.mjs, drawn.mjs, views.mjs, tiles64.txt; further tools of the independent checker in ${J}/verify/ (pick.mjs, border2.mjs: they name a removed worktree in their paths; set ROOT and the import path), .github/dev-tools/gates/gate_tools/vercheck.js (EXPECT=v=11 node … <tree>). Phone suites (browser, each one run): cd ${S}/rally/land2/suite && ROOT=<tree> VQ=v=11 NODE_PATH=$(npm root -g) node t_ctl.js mobile | t_list.js.
Timing by alternating pairs is NOT part of this stage (the release gate measures alone on the machine). Counts are: triangles, draw calls, bytes, records. Every cost a change adds is written down as a figure (the supervisor accepts small rises only if each is stated).`

const CUT = `
THE USAGE LIMIT: this account's usage is limited by a five-hour window; when it is used up every worker is cut off at once, and only files and commits survive. So commit often (WIP commits), write your notes file as you go, and look at pictures as reduced copies (at most 1,000 px on the long side, each one once): every picture stays in your context and is paid again at every later step.`
const CUTFIT = `
AN EARLIER START of this same job was cut off after about six minutes. Your checkout and its branch exist already and hold uncommitted changes of that start: do NOT add the worktree again and do not throw those changes away unread; read git status and git diff there first, keep what is right and go on from it.`
const DONE = {
  type: 'object',
  properties: {
    finished: { type: 'boolean' },
    commit: { type: 'string', description: 'full hash of your last commit' },
    summary: { type: 'string' },
    conflicts: { type: 'string', description: 'each conflict in text or in meaning: file, what each side wanted, what you wrote' },
    numbers: { type: 'string', description: 'figures in plain text, published / before you / after you' },
    pictures: { type: 'string' },
    cost: { type: 'string' },
    open: { type: 'string' },
    not_run: { type: 'string' },
  },
  required: ['finished', 'commit', 'summary', 'open'],
}
const REVIEW_S = {
  type: 'object',
  properties: {
    findings: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, where: { type: 'string' }, what: { type: 'string' }, evidence: { type: 'string' },
      severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, repair: { type: 'string' } },
      required: ['id', 'where', 'what', 'evidence', 'severity', 'repair'] } },
    right: { type: 'string' }, not_checked: { type: 'string' }, summary: { type: 'string' },
  },
  required: ['findings', 'right', 'not_checked', 'summary'],
}

if (!BASE) return { error: 'args.base (the commit of wt-rally-12 after join A) is needed' }

// ---------------------------------------------------------------- 1. merge
const MERGE = `${COMMON}

YOUR JOB: THE TWO MERGES, in ${S}/wt/rally-12 (commit there; ${GIT} commit -m "WIP: <plain words>").
1. PROPS: helper worktree of your own from the PROPS commit (git -C /home/user/tokyocity worktree add ${S}/wt/rally-12-props11 -b tmp-props-v11 ${PROPS}), raise the query there, commit, merge that branch into wt-rally-12 with a merge commit. Then R1B: merge branch wt-r1b (it is at v=11 already). Remove your helper worktree at the end (the branch may stay).
2. Resolve every conflict by understanding all sides: the work of PUBLISHED, ROADS (with the repairs of join A in js/props.js: cornerOpen in clear, RD.corners in _gather and what its last repairs added), PROPS and R1B must all be whole afterwards. Never take one side of a file wholesale. js/props.js is the hard file (four pieces of work meet there), then js/traffic.js (cars of ROADS, walkers of PROPS), js/world.js, js/surfaces.js, js/cellmesh.js, js/cellbuilder.js. Write down each conflict.
3. Nothing lost: for every file that more than one side changed, check each side's changes against the merged file (git diff <its base> <its commit> -- <file>, ignoring the query): every added line is there or replaced by something that keeps its effect.
4. Checks without a browser on the merged tree, each against the figure the piece of work reported for itself (their logs and hand-overs give them): every file in js/ parses; hints.mjs; vercheck with v=11; no v=10 left in index.html, js, css, tools; wires.mjs (0 poles alone, 0 open wire ends at every step); cam.mjs, boom.mjs, shown.mjs, marks.mjs (the camera figures of R1B hold: the ground and the things of the other pieces may change single numbers: explain each difference); things.mjs on the tiles its log used (it will now report things that stand wrong on the NEW ground: do not repair those, count them by kind for the next step); seatprops.mjs at the five places of the supervisor; the surfaces inspector on at least 16 tiles (the figures of join A hold); sweep.mjs sameness in different building orders on at least 6 tiles.
5. At most 2 browser runs: one start and short walk at 東京駅 and one at スクランブル交差点 on the merged tree (sess.js or behave.js): no page error, he walks, things and walkers are there, the camera follows.
6. Write ${J}/STAGE-B1.md: the conflicts, the figures, and for the two builders who come after you: the counts of things.mjs by kind on the new ground, anything you saw that the fits must handle, and the state of points 1 to 7 of NEXT STAGE in ${J}/VERIFY-A.md (which of them join A's repairs already did).
Aim at about 90 minutes. finished = true only if both merges are committed and every check of 4 ran.`

phase('Merge')
const m = await agent(MERGE, { label: 'merge-props-r1b', phase: 'Merge', schema: DONE, model: 'opus' })
if (!m || !m.commit) return { merge: m, note: 'the merge agent returned nothing usable' }
log('merge: ' + (m.finished ? 'finished' : 'NOT finished') + ' at ' + String(m.commit).slice(0, 8))
const mText = JSON.stringify(m, null, 1).slice(0, 7000)

// ---------------------------------------------------------------- 2. fits
const FIT = (who, tree, branch, own, other) => `${COMMON}

THE MERGES ARE DONE: the merged tree is at ${m.commit}; the merger's hand-over is ${J}/STAGE-B1.md and its answer was:
${mText}

YOU ARE BUILDER ${who}. Your checkout: git -C /home/user/tokyocity worktree add ${tree} -b ${branch} ${m.commit}   (commit there; scratch folder ${J}/${branch}/). A second builder works beside you in another checkout on: ${other}. Both of you will be merged afterwards, so stay inside your own functions; where you must change a line of the other's area, keep it to that line and write it into ${J}/FOR-THE-OTHER.md (read that file now and then).
YOUR PART: ${own}
Then: every file in js/ parses, hints.mjs, vercheck v=11; the checks of the pieces you touched still give their figures (wires.mjs, things.mjs, seatprops.mjs, the surfaces inspector, the camera tools where you touched what they read); write your notes into .github/dev-notes/progress/rally1-join.md of your checkout under a heading of your own (what was wrong, the rule as built, figures published / before / after, cost as figures, open points) and the same in short into ${J}/FIT-${who}.md. Pictures: phone size 390 x 844, middle setting, published and yours from the same spots, sheets (published left, yours right, at most 1600 px wide) in ${J}/pic/, looked at by yourself. Aim at about two hours. finished = true only if your part is done by rule, proved by counts, and committed.${CUT}${CUTFIT}`

const OWN_SIG = `SIGNALS, CROSSINGS AND PAINT OF js/props.js FROM THE RECORDS OF THE NEW GROUND (at most 3 browser runs).
 1. Points 1 to 7 of the section NEXT STAGE in ${J}/VERIFY-A.md, as far as join A's repairs have not done them (STAGE-B1.md says which): the place of crossings, stop lines, vehicle signals and pedestrian signals comes from the arm records (arm.x0, arm.x1, cell.halts) instead of a set-back reckoned a second time; no pedestrian signal at an arm without a crossing; decide on purpose which junctions of a divided crossroads carry signals (the twin named by cell.halts) so that every crossing with a signal on one side has one on the other; js/tileworker.js postStays tests the place the post will really have; no signal post on a carriageway, on a zebra, on tactile blocks or on the guide line, in a gutter or across a kerb (count over at least 24 tiles: published / before / after; the aim is 0, and where a post has no place at all it is left out or the corner made less round, by rule).
 2. The ground paint js/props.js still reckons although nobody draws it (World.drape returns nothing for it): remove that work and what only served it (keep paint on bridges, which is still laid there); show that the pictures are the same and count what is saved (time per cell of the props step, bytes).
 3. Utility poles and the new low kerbs (finding V7 of VERIFY-A.md: about three poles in ten stand with part of their foot in the 11 cm kerbstone; the rule proposed is in STAGE-A.md): by rule the foot is clear of the kerbstone, on the house side; a pole that comes nearer to the houses may lose its place: count the poles before and after over at least 24 tiles (no street loses its line of poles), and wires.mjs stays at 0.
 4. Finding V1 of VERIFY-A.md if it is still open (the corner test in _recheckNeighbours), together with the rule of R1B in the same function (nothing without wire while a neighbour loads).
 Proof: the checker's underfoot.mjs (signal posts on road, stripes, tactile: 0) and neigh.mjs (0 things left), the crossing counter (signalled arms with a crossing, posts in a carriageway), the surfaces inspector unchanged, pictures at スクランブル交差点, 東京駅前, 銀座四丁目 and a divided avenue of your choice: every crossing with its signals at its ends, cars stop at the line under the vehicle signal.`

const OWN_THG = `THE SMALL THINGS AND THE WALKERS OF PROPS ON THE NEW GROUND OF ROADS, AND THE GARDEN WALLS WITH THE NEW CAMERA (at most 4 browser runs).
 1. The small things were placed against the ground of the version before the roads work. Extend things.mjs to the new kinds of ground (carriageway including the rounded corners, kerbs and low kerbs, slopes of lowered kerbs at crossings, tactile blocks and guide lines, gutter strips, stone edgings of greens) and bring every count to 0 by rule in the placing (smallThings and the questions it asks): nothing on a carriageway, on or within 0.3 m of a kerb, on tactile blocks or within 0.4 m of a guide line, in a gutter strip, on a stone edging, on the slope of a lowered kerb, before a door; things on squares with a low kerb stand ON the raised surface (heights through _groundChanged / _reDress); garden walls and hedges of houses meet the gutter strip and the street edge cleanly (no wall in the gutter, no slit of bare ground narrower than 0.3 m between them). The published things of the same kinds (lamps, vending machines, signs, post boxes, bus stops, guard rails, tree beds) by the same counts: published / before / after. Counts over the 111 tiles of the props log.
 2. Walkers (js/traffic.js, the part of PROPS): today they follow the line of their pavement to the end of the street, so at the new rounded corners they walk over the carriageway, and they know nothing of the real places of the crossings. By rule: a walker is on a carriageway only on a crossing; he rounds a corner on the pavement, inside the arc; who waits, waits on the pavement before the tactile blocks, not on them and not on the road; pairs stay side by side through the corner; feet follow the height of kerbs, low kerbs and slopes (no floating or sinking by 5 to 15 cm). Write a counter without a browser (samples of walkers on a carriageway outside a crossing, in a house, in a wall, floating or sunk more than 3 cm) and give published / before / after at スクランブル交差点, 東京駅前, 銀座四丁目, a residential street and a place in Tama, eight minutes each. Same number of walkers and the same cost per walker as before (triangles, draw calls, time of _updPeds per frame as a figure).
 3. Garden walls and hedges with the near camera view of R1B: the wall opens in dots round the player (mats.near in js/props.js) and the camera of R1B goes near and makes the player translucent in tight places; the two have never met. In the gap between a garden wall and a house (祖師ヶ谷大蔵 side street ?lat=35.6446&lon=139.6083, 世田谷 ?lat=35.66622&lon=139.62524) and behind a hedge: is he shown (shown.mjs counts, pictures), do the two dot patterns lie on each other so that he vanishes, does the camera jump? Decide by pictures whether the camera should know the garden walls (it does not today; they are at most 1.45 m high) and do the smaller of the two repairs; js/camera.js changes stay small and are listed.
 4. Trees of PROPS with the tree beds of PUBLISHED and the guide lines of ROADS: each trunk stands in its bed, the bed is clear of the guide line and of the kerb, leaning crowns do not hang into a carriageway lower than 4.5 m or through a house wall more than before (count).`

phase('Fit')
const fits = await parallel([
  () => agent(FIT('SIGNALS', S + '/wt/rally-12-sig', 'wt-rally-12-sig', OWN_SIG, 'the small things, trees and walkers on the new ground (js/props.js smallThings and what it asks, js/traffic.js walkers, things.mjs), garden walls with the camera'), { label: 'fit-signals', phase: 'Fit', schema: DONE, model: 'opus' }),
  () => agent(FIT('THINGS', S + '/wt/rally-12-thg', 'wt-rally-12-thg', OWN_THG, 'signals, crossings, stop lines and ground paint of js/props.js (*_gen block "crosswalks, stop lines, signals", stripe, _lay, _recheckNeighbours, okAt for poles) and postStays in js/tileworker.js'), { label: 'fit-things-walkers', phase: 'Fit', schema: DONE, model: 'opus' }),
])
fits.forEach((f, i) => log('fit ' + (i ? 'things and walkers' : 'signals') + ': ' + (f ? (f.finished ? 'finished' : 'NOT finished') + ' at ' + String(f.commit).slice(0, 8) : 'no answer')))
const fText = (f) => JSON.stringify(f, null, 1).slice(0, 6000)

// ---------------------------------------------------------------- 3. join
const JOIN = `${COMMON}

YOUR JOB: MAKE THE ONE CANDIDATE FOR THE RELEASE GATE, in ${S}/wt/rally-12 (at most 4 browser runs; about two hours).
The merges of PROPS and R1B are in the merged tree at ${m.commit} (hand-over ${J}/STAGE-B1.md). Two builders then fitted the pieces to each other in checkouts of their own:
 SIGNALS, branch wt-rally-12-sig (${S}/wt/rally-12-sig, notes ${J}/FIT-SIGNALS.md): ${fits[0] ? fText(fits[0]) : 'NO ANSWER: read its notes and its checkout; merge only what is committed and parses'}
 THINGS, branch wt-rally-12-thg (${S}/wt/rally-12-thg, notes ${J}/FIT-THINGS.md): ${fits[1] ? fText(fits[1]) : 'NO ANSWER: read its notes and its checkout; merge only what is committed and parses'}
1. Merge both branches into wt-rally-12 (conflicts: both intents; ${J}/FOR-THE-OTHER.md lists what they asked of each other). Remove their worktrees afterwards (the branches stay).
2. ALL checks without a browser on the result, in one table published / candidate, with the figure each piece of work claimed beside it: parse, hints.mjs, vercheck v=11; seat.mjs on the 50 tiles of join A; seatprops.mjs at the five places of the supervisor and five others; things.mjs on the 111 tiles of the props log (every count, old and new kinds of ground); the surfaces inspector and the crossing counter on the 64 and 24 tiles of the roads log; underfoot.mjs and neigh.mjs (.github/dev-tools/rally/roads/); wires.mjs (the 13 cases of R1B); cam.mjs, boom.mjs, shown.mjs, marks.mjs at the nine places of R1B (tokyo, sakuragaoka, under246, scramble, ebisu, soshigaya, yurakucho, ueno, nihombashi); the walkers' counter of the THINGS builder; sweep.mjs: sameness of cells in different building orders on 12 tiles, and which meshes differ from published (each difference one you expect); totals of triangles and bytes over the swept cells, published / candidate (nothing doubled); the sizes of all js files, published / candidate, as sent (gzip) too.
3. Browser: (i) the two phone suites t_ctl.js mobile and t_list.js on the candidate; (ii) cam.js at the nine places (the table of R1B once more on the candidate: not shown, translucent, something between, standing 432 views and walking 480 frames); (iii) pictures, phone size, middle setting, published and candidate from the same spots: her five places (東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿 on arrival from the menu, 祖師ヶ谷大蔵), 銀座四丁目, 皇居外苑 (once more: the slits join A closed), 有楽町 under the arches, 日本橋 at the parapet, a residential street with garden walls; sheets in ${J}/pic/ named cand_<place>.jpg, every one looked at by yourself and described in a line.
4. Write ${J}/STAGE-B.md for the release gate and for the report to the supervisor: per finding of hers (2 roads; 6 street furniture; 7 grass, trees, walkers; the four further points: player shown, 日本橋, poles while loading, the dent at 恵比寿) what was wrong, what was done (plain words), the figures published / candidate, HOW SHE CAN CHECK IT on a phone (address endings ?lat=…&lon=… that you opened on the candidate, or the travel list; what she must see); every cost rise as a figure (program text, memory, time per cell, per frame); the open points as they are, also the ones that are not solved (nothing new at the arrival points of 桜丘 and the 恵比寿 side street, the stair railing at 上野, …); the checks not run (left to the gate: the other suites, start and arrival times, long tasks, memory in the browser). Bring .github/dev-notes/progress/rally1-join.md into one piece that describes the tree as it is, and commit.
finished = true only if 1 to 4 are done on your last commit.${CUT}`

phase('Join')
const j = await agent(JOIN, { label: 'join-candidate', phase: 'Join', schema: DONE, model: 'opus' })
if (!j || !j.commit) return { merge: m, fits, join: j, note: 'the join agent returned nothing usable' }
log('join: ' + (j.finished ? 'finished' : 'NOT finished') + ' at ' + String(j.commit).slice(0, 8))

// ---------------------------------------------------------------- 4. the one review
const REVIEW = `${COMMON}

YOUR JOB: THE ONE INDEPENDENT REVIEW OF THIS STAGE (after you come the repairs and the release gate; there is no second review). The candidate is ${S}/wt/rally-12 at ${j.commit}. You change NOTHING there; your own files go into ${J}/review/ ; for checks that need a tree of your own: git -C /home/user/tokyocity worktree add --detach ${S}/wt/rally-12-review ${j.commit} (remove it at the end). At most 3 browser runs.
What the workers say, for orientation only (do not trust it; find out yourself): the hand-overs ${J}/STAGE-B1.md, FIT-SIGNALS.md, FIT-THINGS.md, STAGE-B.md and the log .github/dev-notes/progress/rally1-join.md. The join answered: ${JSON.stringify(j, null, 1).slice(0, 6000)}
Check, in this order of weight:
1. NOTHING LOST in the merges: for every game file changed by more than one of PUBLISHED-to-merged-tree (${BASE}), PROPS, R1B and the two fits: each side's changes are in the candidate or replaced by something that keeps their effect; files changed by one side only equal that side (apart from the query). List what vanished or was altered and whether the game loses by it.
2. THE NEW WORK of this stage, by reading it and by counts of your own on places the workers did not use (at least three in Tama, three on the waterfront, a divided avenue, a square with a low kerb, a bridge, a level crossing, a shopping street): signals and crossings from the arm records (every signalled crossing has its signals at both ends; no post on road, zebra, blocks, guide line; cars stop at the line; what happens at arms without a crossing); the ground paint that was removed (nothing missing on bridges); small things on the new ground (the counts of things.mjs, and what its new tests do NOT test); walkers (on a carriageway only on a crossing; corners; waiting; heights; the same number and cost); garden walls with the near camera (he is shown; no jump); poles and wires while cells load (wires.mjs still 0 with all pieces together); the lowered wall points (the dent at 恵比寿 stays gone with the new kerbs and gutters there).
3. WHAT THE PIECES DO TO EACH OTHER that nobody was asked to look at: the near camera in a street full of new things (benches, bicycles, walls: does it treat them as in the way, or pass through them); the translucent player in front of the dotted wall; trees that lean into the camera's way; walkers and cars at the new stop lines together (does a walker cross while cars drive: as before or worse); things and walkers at the arrival places of 東京駅, 渋谷, 恵比寿, 祖師ヶ谷大蔵 (he arrives free, nothing within 0.6 m); the first seconds after an arrival (things farther than 20 m appear later: does a wall pop up in front of him); cell borders (things, kerbs, wires, walls on both sides agree); the low setting.
4. PHONES: everything new that runs in a shader or draws translucent (the dots of walls, the translucent player, the ground paint) read for GLSL ES 3.00 on phones as three.js r160 emits it, precision, derivatives inside branches, discard with early depth, sorting of translucent things; and the page thread: anything new per frame that grows with the number of things or walkers (figures).
5. THE PAPERS: is ${J}/STAGE-B.md true and complete for the supervisor: every address opens where it says, every figure can be found again, every rise in cost is stated, nothing unsolved is hidden?
Report findings with proof (command and output, figure, lines of code, picture); none without proof. Severity: blocker = must not be released like this; major = visible fault or lost work; minor = small. Say what you found right, in short, and what you did not check.${CUT}`

phase('Review')
const rv = await agent(REVIEW, { label: 'review-candidate', phase: 'Review', schema: REVIEW_S, model: 'opus' })
if (!rv || !rv.findings || !rv.findings.length) return { merge: m, fits, join: j, review: rv, fix: null }
log('review: ' + rv.findings.length + ' findings (' + rv.findings.filter((f) => f.severity === 'blocker').length + ' blocker, ' + rv.findings.filter((f) => f.severity === 'major').length + ' major)')

// ---------------------------------------------------------------- 5. repairs
const FIX = `${COMMON}

YOUR JOB: THE REPAIRS AFTER THE ONE INDEPENDENT REVIEW OF THIS STAGE, in ${S}/wt/rally-12 (the candidate at ${j.commit}; commit there). At most 4 browser runs; about two hours. After you the release gate measures and the coordinator publishes: there is no second review, so be exact about what is proved and what is not.
The reviewer's files: ${J}/review/. Its summary: ${rv.summary}
The findings (answer EVERY one: repaired with proof, or not valid with proof, or not done with the reason; blockers and majors first):
${JSON.stringify(rv.findings, null, 1).slice(0, 34000)}
What the reviewer did not check: ${String(rv.not_checked).slice(0, 1500)}
After the repairs: run again every check a repair can have touched (the table of ${J}/STAGE-B.md: keep it true), the two phone suites if you touched what they exercise, pictures of what you changed (before from the reviewer or the join, after from you), and bring ${J}/STAGE-B.md and .github/dev-notes/progress/rally1-join.md up to date in one piece: they describe the tree as it is after you, with the list of how the supervisor can check each point and every cost rise as a figure.${CUT}`

phase('Repair')
const fx = await agent(FIX, { label: 'fix-candidate', phase: 'Repair', schema: DONE, model: 'opus' })
return { merge: m, fits, join: j, review: rv, fix: fx }
