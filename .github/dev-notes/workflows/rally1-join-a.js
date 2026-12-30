export const meta = {
  name: 'rally1-join-a',
  description: 'Rally round 1, join A: merge the finished roads work (finding 2 and the grass of finding 7) onto the published version v=11, find what conflicts in meaning with the seated things, wires and camera, one independent check, repairs',
  phases: [
    { title: 'Merge', detail: 'roads onto the published v=11; conflicts in text and in meaning; checks without a browser; pictures', model: 'opus' },
    { title: 'Verify', detail: 'independent: nothing of either side lost, meaning conflicts, the ground shader on phones', model: 'opus' },
    { title: 'Repair', detail: 'repairs of what the check found', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const PUB = 'c0641a281f87a3f7d573c64974ab7e8420538dc7'
const ROADS = 'b599ee42e56ee435ddcdcadf369a01243a8d5092'

const COMMON = `Tokyo Walk is a browser game (a static site: plain ES modules in js/, three.js, web workers, no build step) in which one walks through real Tokyo built from map data on a phone. Repository: /home/user/tokyocity (never work in that folder itself; all work happens in git worktrees under ${S}/wt).
FIRST read the shared rules for everyone on this machine: ${S}/rally/RULES.md (one browser for the whole machine, started only through the queue tool; your class is: rally). They hold for you in full.

THE SITUATION. Two finished pieces of work must become one tree.
(1) PUBLISHED = commit ${PUB} (address query v=11; untouched reference tree ${S}/rally/ref11, never edit it). Against the version published before it (commit b8c7422, query v=10, untouched reference tree ${S}/rally/ref10) it brought "things stand on the ground, poles carry wires, the camera keeps out of buildings". Its logs, in the tree: .github/dev-notes/progress/rally1-seat.md, rally1-camera.md, rally1-arrive.md, rally1-land.md. Game files it changed against b8c7422 (apart from the query in every import line): js/camera.js, cellbuilder.js, cellmesh.js, cellpack.js, footways.js, meshers.js, plateau.js, plateauworker.js, platforms.js, props.js, railhouses.js, spans.js, stairs.js, structures.js, wallfaces.js, waysteps.js, world.js.
(2) ROADS = commit ${ROADS} on the branch wt-rally-roads (checkout ${S}/wt/rally-roads: READ ONLY for you; its base is b8c7422 and its query is v=10). It cuts the ground surfaces of a map cell so that exactly one remains at every spot (new file js/streetplan.js, layStreets, runs in the cell worker), ends paint at kerbs and stop lines, makes kerbs (15 cm at pavements, 11 cm low kerbs at squares and middle strips, slopes down to 5.5 cm at crossings, walking height follows through cell.steps and World.kerbAt), rounded pavement corners (2.5 to 6.5 m), tactile blocks, flat gutter strips beside streets without a pavement, dull uneven grass with stone edgings, and cars that wait at the painted lines. Its log, in its checkout: .github/dev-notes/progress/rally1-roads.md (read ALL of it; sections 3, 4 and 6 are the rule as built, the records, and its requests to other jobs). Game files it changed against b8c7422: js/cellbuilder.js, cellmesh.js, cellpack.js, drape.js, housetops.js, lattice.js, levels.js, meshers.js, railhouses.js, streetplan.js (new), streets.js, structshapes.js, structures.js, surfaces.js, tileworker.js, traffic.js, wallsquares.js, world.js. Its inspectors and picture scripts were never committed; they lie in ${S}/rally/roads (READ ONLY: insp.mjs and insp.sh = the inspector of surfaces over 64 map tiles, cnt.mjs = crossings and signal posts, same.sh, shots.js and places.js = pictures at the places, cost.js, hitch.js, and many throwaway files).
Changed by BOTH: js/cellbuilder.js, cellmesh.js, cellpack.js, meshers.js, railhouses.js, structures.js, world.js.
The roads job never saw the work of (1): its kerbs, corners, strips and edgings have never met the seated things, tree beds, wires, stairs, piers and camera of (1). And (1) never saw the new ground.

THE MERGED TREE: worktree ${S}/wt/rally-12, branch wt-rally-12 (made at the published commit). Scratch folder of this job: ${S}/rally/join12 (pictures in pic/; the measuring folder perfab/ holds links: tools, ref = the published tree, roads = the roads checkout, me = the merged tree; for the measuring harness the merged tree is also linked as ${S}/perfab/j12). Nothing is pushed by you; the coordinator publishes.

WHAT COMES AFTER YOU: in the next stage two more branches are merged into this tree, both still in work at this moment: "street furniture, garden walls, hedges, bicycles, trees, walkers" (changes js/props.js and other files) and "near camera view, no pole without wire while a neighbour cell loads, a dent at one place" (changes js/camera.js, js/props.js and others). So keep any change of your own in js/props.js and js/camera.js as small and as local as the repair allows, and list every such line in the hand-over. The two requests of the roads log to js/props.js (take the places of crossings, stop lines and signal posts from the records of the arms; remove the work for ground stripes that are no longer drawn) belong to the next stage: do NOT do them now, unless a fault cannot be repaired otherwise. Do not touch any js/dense*.js file or anything of the "dense" prototype.

WHERE THE TWO PIECES CAN CONFLICT IN MEANING (text merges cleanly, the game is wrong) — the list to work through, each with proof:
 a. Height under seated things. (1) seats things (signal posts, lamps, poles, vending machines, signs, post boxes, bus stops, trees and their beds, guard rails, hedges, walls, fences, kiosks, piers of viaducts, feet and landings of stairs, lifts) on the drawn ground with its own height questions (js/props.js _foot and _reseat, js/world.js, js/spans.js, js/stairs.js, js/wallfaces.js). ROADS changed what the drawn ground IS: surfaces cut, kerb heights, low kerbs of 11 cm at squares, slopes at crossings, road surface on bridges 5 to 15 mm different, gutters, pavement removed inside rounded corners. Does every seated thing still stand ON the surface drawn at its spot: not sunk into a raised pavement or square, not hanging above a carriageway that used to be pavement, not buried under a kerb?
 b. Places. Things that (1) or the older code put on a pavement corner, at a crossing or along a kerb: do they now stand in a carriageway, on a zebra, on the tactile blocks, across a kerb or in a gutter? Tree beds: (1) puts them between kerb and tactile strip where the pavement is 2.2 m or wider; ROADS draws the guiding line of tactile blocks on exactly such pavements: are beds and trunks clear of it, and is there one tactile line and not two?
 c. Stone edgings of greens against the roots of walls, hedges and fences of (1) (js/wallfaces.js): doubled, crossing, or one buried in the other?
 d. Walking height: World.groundY, the new World.kerbAt and cell.steps together with what (1) changed in js/world.js: feet on the ground on pavements, low kerbs, slopes, stairs feet and platforms; no step of 15 cm that stops the walker where there was none.
 e. The camera of (1) collects triangles of what stands near (class Faces in js/camera.js) from the meshes of the cells. ROADS reorders ground meshes and draws upright kerb faces only near by. Does the camera now treat kerbs, edgings or ground pieces as things in the way (camera jumping forward on every pavement), or lose walls it saw before?
 f. js/cellpack.js and js/cellbuilder.js: every field either side added to a cell record must be packed, sent from the worker and unpacked (nothing dropped silently); the same cell built in different orders must give the same bytes (the sameness test of sweep.mjs).
 g. Arrival places of (1) (rally1-land.md, rally1-arrive.md: a traveller arrives on a pavement or square, not in a carriageway). ROADS moved crossings and cut pavements: are the arrival points at 東京駅, 渋谷, 恵比寿 and 祖師ヶ谷大蔵 still on pavement or square and free?
 h. Wires and poles of (1): no pole in a carriageway or in a rounded corner that became road.
 i. Cost that doubles: anything now built twice (old patches under new surfaces, old kerbs beside new ones, old paint of js/props.js under the new shader paint).
 j. Anything else you find by reading both logs side by side.

TOOLS in the merged tree (read the comment at the head of each before use; all take the checkout as ROOT=… or as an argument; most need no browser): .github/dev-tools/perf/seat.mjs (does what the cells build stand on the ground: open edges, bodies adrift), seatprops.mjs (every small thing at the side of the street: does its foot reach the ground), sweep.mjs (are all cells of many map tiles the same in two checkouts, and the same in different building orders), hints.mjs (preload hints), behave.js and sess.js (browser: walking sessions), arrive.js (browser); .github/dev-tools/rally/cam.mjs, boom.mjs, calm.mjs (camera, no browser, ROOT=<checkout>), spots.mjs, land.js, cam.js (browser; PERFAB=${S}/rally/join12/perfab/ node cam.js <me|ref|roads> <places>); .github/dev-tools/gates/gate_tools/vercheck.js (EXPECT=v=11 node … <tree>).
Figures of the published version for comparison (seat.mjs over 112 map tiles, open edges in bodies / metres): stairs 526 / 536; lifts 2 / 2; houses 31 / 59; walls and fences 5357 / 11602; railway 177 / 3047; footways 1055 / 7940; roads 981 / 9127; motorway 70 / 169; hanging vending machines 0 of 256; poles without wire 0 once all cells are there. Figures of ROADS (its inspector, 64 map tiles): carriageway on pavement or square 0.1 m2, carriageway on carriageway 24 m2, footway on another surface 42 m2, same height 4.5 m2, crossings leaving the carriageway 0, paint beside the carriageway 0.8 m2, sharp corners 22, signal posts in a carriageway 7 of 623 (on 24 tiles), signalled arms with a crossing 361 of 391.
Timing by alternating pairs is NOT your job (the release gate measures alone on the machine). Counts are: triangles, bytes, records.`

const MERGE = `${COMMON}

YOUR JOB: THE MERGE.
1. The address query differs in every import line (v=10 in ROADS, v=11 in PUBLISHED). Avoid hundreds of empty conflicts: make a helper worktree of your own from the ROADS commit (git -C /home/user/tokyocity worktree add ${S}/wt/rally-12-roads11 -b tmp-roads-v11 ${ROADS}), raise the query there exactly as the release script does (for f in $(grep -rlE '\\bv=10\\b' index.html js css .github/dev-tools); do perl -pi -e 's/\\bv=10\\b/v=11/g' "$f"; done), commit there, then merge that branch into wt-rally-12 with a merge commit. What conflicts then is real.
2. Resolve each conflict by understanding both sides. BOTH pieces of work must be whole afterwards; never take one side of a file wholesale. Write down every conflict: file, what each side wanted, what you wrote.
3. Then the main part: work through the list a to j above. For each point say what you checked, by which tool or which reading, the figures, and what you changed. Repair what you find in the merged tree, by rule and for all of Tokyo, never for one place. Where a repair would be large or belongs to the next stage, describe it exactly in the hand-over instead.
4. Checks without a browser, all on the merged tree, figures in a table published / roads / merged wherever a tool can run on all three:
   - every file in js/ parses (node --check), node .github/dev-tools/perf/hints.mjs passes, EXPECT=v=11 node .github/dev-tools/gates/gate_tools/vercheck.js <tree> passes, no v=10 left in index.html, js, css, tools;
   - seat.mjs on the tiles round the five places of the supervisor (東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵) and on at least 40 further tiles spread over Tokyo (the same tiles for published and merged): no kind of thing worse than published, or the reason named;
   - seatprops.mjs at the five places and at five others of your choice (a square, a wide avenue with trees, a back street, a place in Tama, a bridge): things that hang, sink or stand in a carriageway, published / merged;
   - the roads inspector (copy insp.mjs and what it needs into .github/dev-tools/rally/roads/ of the merged tree, with paths taken from arguments or the environment, and commit it; likewise cnt.mjs and the picture scripts if they are of lasting use) on the same 64 tiles: the figures of ROADS must hold in the merged tree;
   - sweep.mjs: merged against roads and merged against published over the same tiles the roads log used (192 cells): which kinds of meshes differ and that each difference is one you expect; and the sameness of cells built in different orders;
   - the camera tools without a browser (cam.mjs, boom.mjs, calm.mjs) pass as they do on the published tree (same sums, or the reason for a difference);
   - totals over the swept cells: triangles and bytes of the ground meshes, published / roads / merged (nothing doubled).
5. Browser, at most 4 runs in all (each waits 10 to 30 minutes in the queue; plan them): (i) pictures, phone size 390 x 844, middle setting, published and merged from the same spots and directions at the five places plus 銀座四丁目 and 皇居外苑, among them views that show a tree bed beside a tactile line, a signal post at a rounded corner, a vending machine or lamp on a pavement with a kerb, a stair foot or pier beside a kerb; look at every picture yourself and write what you see; make side-by-side sheets (published left, merged right, at most 1600 px wide) in ${S}/rally/join12/pic/ for the coordinator; (ii) one walking session with behave.js or sess.js at 東京駅 and 渋谷 on the merged tree: no errors, feet on the ground across a kerb and a crossing, the camera not jumping on pavements.
6. Deliverables: commits on wt-rally-12 (git -c user.name="Claude" -c user.email="noreply@anthropic.com"; messages in plain words starting with WIP:); the log .github/dev-notes/progress/rally1-join.md in the merged tree (plain English: conflicts, the points a to j with proof, the table, pictures, open points); the hand-over ${S}/rally/join12/STAGE-A.md (the same in short, plus: every line you touched in js/props.js and js/camera.js, what the next stage must watch when it merges the two other branches, and the checks you did not run). Remove your helper worktree when you are done (git worktree remove; the branch may stay).
Aim to be done in about two hours; the next stage waits for this tree. If time runs out, stop at a state that parses and is committed, and say exactly what is not done. Your final answer is the structured result; be exact about what is proved and what is not.`

const MERGE_S = {
  type: 'object',
  properties: {
    finished: { type: 'boolean', description: 'true only if the merge is committed, every point a to j is answered with proof and every check of step 4 ran' },
    commit: { type: 'string', description: 'full hash of the last commit on wt-rally-12' },
    conflicts: { type: 'array', items: { type: 'object', properties: { file: { type: 'string' }, what: { type: 'string' } }, required: ['file', 'what'] } },
    meaning: { type: 'array', description: 'one entry per point a to j and per further point found', items: { type: 'object', properties: { point: { type: 'string' }, found: { type: 'string' }, done: { type: 'string' } }, required: ['point', 'found', 'done'] } },
    numbers: { type: 'string', description: 'the table published / roads / merged, in plain text' },
    pictures: { type: 'string', description: 'paths of the sheets and what each shows' },
    touched_shared: { type: 'string', description: 'every change of your own in js/props.js and js/camera.js (function and what), or none' },
    open: { type: 'string' },
    not_run: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['finished', 'commit', 'conflicts', 'meaning', 'numbers', 'open', 'not_run', 'summary'],
}

const REVIEW_S = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          where: { type: 'string', description: 'file and function or line, or the place in the game' },
          what: { type: 'string', description: 'what is wrong and how it shows in the game' },
          evidence: { type: 'string', description: 'the command, figure, picture or lines that prove it' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor'] },
          repair: { type: 'string', description: 'the repair you propose' },
        },
        required: ['id', 'where', 'what', 'evidence', 'severity', 'repair'],
      },
    },
    right: { type: 'string', description: 'what you checked and found right, with the proof in short' },
    not_checked: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['findings', 'right', 'not_checked', 'summary'],
}

const FIX_S = {
  type: 'object',
  properties: {
    finished: { type: 'boolean' },
    commit: { type: 'string' },
    done: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, result: { type: 'string' } }, required: ['id', 'result'] } },
    numbers: { type: 'string' },
    touched_shared: { type: 'string' },
    open: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['finished', 'commit', 'done', 'open', 'summary'],
}

phase('Merge')
const m = await agent(MERGE, { label: 'merge-roads', phase: 'Merge', schema: MERGE_S, model: 'opus' })
if (!m) return { merge: null, verify: null, fix: null, note: 'the merge agent returned nothing' }

const VERIFY = `${COMMON}

YOUR JOB: THE ONE INDEPENDENT CHECK OF THE MERGE. Another worker has merged ROADS onto PUBLISHED in ${S}/wt/rally-12; its last commit is ${m.commit}. Its log is .github/dev-notes/progress/rally1-join.md in that tree and its hand-over is ${S}/rally/join12/STAGE-A.md. Do not trust either: find out yourself. You change NOTHING in the merged tree (another worker repairs after you); your own files go into ${S}/rally/join12/verify/ only. For checks that need a tree of your own, make a worktree of your own (git -C /home/user/tokyocity worktree add --detach ${S}/wt/rally-12-verify ${m.commit}) and remove it at the end.
What the merger says it did, for your orientation only:
SUMMARY: ${m.summary}
CONFLICTS: ${JSON.stringify(m.conflicts).slice(0, 4000)}
POINTS: ${JSON.stringify(m.meaning).slice(0, 7000)}
OPEN: ${String(m.open).slice(0, 2500)}
NOT RUN: ${String(m.not_run).slice(0, 1500)}

Check, in this order of weight:
1. NOTHING LOST. For the seven files changed by both sides, and for each side: every change of PUBLISHED against b8c7422 and every change of ROADS against b8c7422 (git diff b8c7422 <commit> -- <file>, ignoring the query in import lines) must be present in the merged file or be replaced by something that keeps its effect. List each change that vanished or was altered, and judge whether the game loses something by it. For every other file: the merged content must equal the content of the side that changed it (apart from the query); list files where it does not and why.
2. MEANING. The list a to j, by your own means and on your own choice of places (not only the ones the merger used): run seat.mjs and seatprops.mjs on published and merged, the roads inspector on roads and merged, sweep.mjs for the sameness of cells in different building orders, the camera tools without a browser. Look for what the merger did not look at: at least three places in Tama and three on the waterfront, a divided avenue, a square with a low kerb, a street on a bridge, a level crossing.
3. THE GROUND SHADER ON PHONES. After the roads job's own review, side lines, stripes and gutters were moved from triangles into the ground shader (the codes EDGED in js/surfaces.js and js/meshers.js). Nobody independent has read that change. Read it line by line for: GLSL ES 3.00 as three.js r160 emits it on phones (Safari on iPhone, Chrome on Android); the precision of floats (does the game ever ask for mediump or lowp, on the low setting for instance; coordinates in metres far from the origin; where is the pattern computed and from which numbers); derivatives, discard, loops and branches that some phone drivers handle badly; shimmer and moire of thin lines far away and at flat angles (is the paint faded or filtered with distance); the look where two cells meet; whether the shadow, fog and tone of the old ground are unchanged; what happens on the low setting. Judge from the code and from pictures at flat angles and at distance (the existing pictures in ${S}/rally/roads/fin and ${S}/rally/join12/pic, or one browser run of your own).
4. THE NEXT STAGE. Read the requests of the roads log to js/props.js and say exactly what the next stage must change there, with function names in the merged tree, so that nobody has to find it again.
Browser: at most 2 runs in all, only for what no other means can answer.
Report findings with proof (a command and its output, a figure, lines of code, a picture); no finding without proof. Say what you found RIGHT as well, in short, and what you did not check. Severity: blocker = the merged tree must not be released like this; major = visible fault or lost work; minor = small.`

phase('Verify')
const v = await agent(VERIFY, { label: 'verify-merge', phase: 'Verify', schema: REVIEW_S, model: 'opus' })
if (!v || !v.findings || !v.findings.length) return { merge: m, verify: v, fix: null }

const FIX = `${COMMON}

YOUR JOB: THE REPAIRS AFTER THE ONE INDEPENDENT CHECK OF THE MERGE. The merged tree is ${S}/wt/rally-12 (branch wt-rally-12, last commit of the merger ${m.commit}); its log is .github/dev-notes/progress/rally1-join.md there and its hand-over ${S}/rally/join12/STAGE-A.md. The checker's files are in ${S}/rally/join12/verify/. You work in ${S}/wt/rally-12 and commit there.
What the merger reported open: ${String(m.open).slice(0, 2500)}
The checker's summary: ${v.summary}
The findings (answer EVERY one: repaired with proof, or not valid with proof, or not done with the reason):
${JSON.stringify(v.findings, null, 1).slice(0, 30000)}
What the checker did not check: ${String(v.not_checked).slice(0, 1500)}

Repair by rule and for all of Tokyo, never for one place. After the repairs run again every check a repair can have touched (the tools named above; figures published / roads / merged), keep the figures of both pieces of work, and bring the log and the hand-over up to date: they must describe the tree as it is after you, in one piece, not as a list of corrections. Browser: at most 3 runs in all. There is no second review after you: be exact about what is proved and what is not. Keep changes of your own in js/props.js and js/camera.js small and list them.`

phase('Repair')
const f = await agent(FIX, { label: 'fix-merge', phase: 'Repair', schema: FIX_S, model: 'opus' })
return { merge: m, verify: v, fix: f }
