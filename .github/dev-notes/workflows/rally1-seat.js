export const meta = {
  name: 'rally1-seat',
  description: 'Rally round 1, finding 1 (things floating above the ground, poles without wires): the one independent review of the repair, then the fixes with counts and pictures',
  phases: [
    { title: 'Review', detail: 'one reader: code, log and before/after pictures', model: 'opus' },
    { title: 'Fix', detail: 'one worker repairs the findings and completes the checks', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const WT = S + '/wt/rally-seat'

const CONTEXT = `
"Tokyo Walk" is a static no-build browser game (three.js r160, ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone. The published version is the tree ${S}/rally/ref (commit 33ae870; never edit it; do not request the public site). World frame: metres, +x east, +z south, y up.

THE ORDER. A supervisor who plays the published game on a phone sent findings (all of them: ${S}/rally/round1-order.md). Number 1, in her words: 「接地の吸着: 渋谷・桜丘側の高架柱の下端が浮き、階段が地面・高架とつながっておらず宙に浮いた箱に見えます。店舗箱やバス停のような構造物も地面から浮いています。配置時に地形高さへ底面を吸着させ、基礎を少し埋めてください。街路樹の植樹桝（根元の土の面）、電線のない電柱も対象です。」 Her later answer about poles (${S}/rally/round1-answers.md): a pole that stands without any wire is unnatural; string the wires, or, where wires cannot be strung, reconsider the pole itself; and check that poles do not float. Her places for checking: 東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵. Her condition for everything: start time, hitches, memory and network must not get worse than the published version.

THE REPAIR SO FAR: checkout ${WT} (branch wt-rally-seat, commit ec7c9ad; base 3b1311b, which has the published game files). The diff: git -C ${WT} diff 3b1311b ec7c9ad -- js   (js/props.js +95, js/spans.js +41, js/wallfaces.js +28, js/stairs.js +25, js/railhouses.js +18, js/platforms.js, js/waysteps.js, js/cellmesh.js, js/footways.js, js/meshers.js, js/cellbuilder.js). The worker's log: ${WT}/.github/dev-notes/progress/rally1-seat.md; its report, its list for the supervisor and its open points: ${S}/rel/v9/wt/.github/dev-notes/rally/round1-first-workers.md (the part "seat"); its inspector: ${WT}/.github/dev-tools/perf/seat.mjs, seatcore.mjs, seatpage.js; its pictures: ${S}/rally/seat/pic/ (names ending _ref = before, _wt = after); its scratch folder ${S}/rally/seat/.
`

const REVIEW = `${CONTEXT}
You are the ONE independent reviewer of this repair. You READ ONLY: the diff, the code around it as far as you need, the log, and the before/after pictures (look at them: they are the evidence for what the player sees). No edits, no commits, no node, no browser.

WHAT I WANT: the faults that would let this change harm what a player sees or does on a phone, or leave her finding unrepaired, each with the place in the code and the concrete way it goes wrong. Look in particular at:
A. The seating rules, kind by kind (piers and their footings, low deck and platform sides taken into the ground, retaining walls, hedges, block walls and fences taken down to the ground, stairs closed underneath and stair ends given a landing on a solid base, the shop front whose picture began again below the floor, rooms under viaducts closed up to the slab, tree beds, wires joined across junctions and cell borders). For each: which ground does it use (the drawn, levelled ground or the measured one; what at the border between two cells or map tiles; what on a slope; what over water, over a lower road or an underpass, on a deck)? Can it now bury something that must stay open (a passage under a low deck or a platform, a doorway, a drain), put a solid base where people walk (the new stair bases stop walkers: can one block a pavement, an entrance, or shut the player in?), or stick out of the ground on the downhill side? Does anything still hang at the five places she named, judging from the pictures?
B. Her words 「店舗箱やバス停のような構造物」: was every kind of small structure covered (kiosks, shelters, booths, vending machines, signs, benches, bus-stop posts and shelters), or only the one shop front that was found?
C. Poles and wires: the joining rule (how far, over what it refuses to go, both ends at one height, sag), doubles where two cells both draw the same span, wires through trees or house corners, the poles that still have no wire (97 of 1,889 at three places) and the utility poles the game places on the open space of the scramble crossing where the real lines are underground: what rule would be right (which streets have poles in reality)?
D. Tree beds: where they are placed (never on a carriageway, a crossing, tactile paving, a kerb ramp or a doorway?), whether they fight the pavement surface at the same height (flicker), their count and cost.
E. Sameness and lateness: the same structure seen from two cells must seat the same way; when the elevation arrives late and the ground is replaced, does everything seated follow? The low quality preset.
F. Cost: worker time, triangles, wire segments in view (they doubled at 渋谷), draw calls, memory, anything on the main thread.
G. The worker's own open list (stair ends without any floor: 133 feet and 154 heads in 112 tiles; loose pieces of building models in the air at 渋谷; the checks that were not repeated on the last commit): what of it must be done before this is released.
RULES FOR FINDINGS: only what you can show from the code or the pictures (file and line or picture name, the concrete sequence, what the player would notice). No style remarks, no wishes for more tests, no guesses without a mechanism. Rank by harm. At most fourteen. For each: how sure (certain / likely / possible) and the smallest repair you see. Under "clean" say what you checked and found sound. Aim at 45 minutes.`

const FIX = (rev) => `${CONTEXT}
You continue this repair after its one independent review. Read ${S}/rally/RULES.md first (one browser at a time under the lock; no request to the outside world; no push; the browser is scarce: plan each run). Work in ${WT} (go on from ec7c9ad; your scratch folder: ${S}/rally/seat2/). Commit after every finding repaired: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <plain words>". Continue the log .github/dev-notes/progress/rally1-seat.md with a part "After the review". The order is explicit (fix and publish); you never push.

THE REVIEW'S FINDINGS (take each as valid unless you can show from the code that it is wrong; then say so with the reason instead of changing code):
${rev}

THE COORDINATOR'S ADDITIONS
1. Poles, after the supervisor's answer. The rule to reach: every utility pole the game draws is tied by a wire to at least one other pole; a pole that would stand alone is not drawn. And utility poles stand only where they stand in reality: along narrow and residential streets, not on station squares, pedestrian areas or the open space of big junctions, and not along the main roads of the centre, where the lines are underground (decide the rule from the street classes and widths the map gives, say it in one sentence, and count what it removes). Street lamps, signal posts and sign posts are not utility poles and stay. Counts before and after at 渋谷, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵 and 東京駅前: poles, poles without wire (target 0), wire segments in view.
2. Her words 「店舗箱やバス停のような構造物」: go through EVERY kind of small structure and street furniture the game places (search the code, list the kinds in the log) and make sure each stands on the drawn ground with its foot a little below it; use the inspector over the same 112 tiles and add what it does not see yet.
3. Her five places: at each, pictures before (the published tree) and after (your tree) from the same spots and headings as the first worker's pictures and from the spots in its list for the supervisor, looked at by yourself: nothing she named may hang (pier feet, stairs joined to ground and viaduct, shop boxes, shelters, tree beds, poles).
4. The first worker's checks that were not repeated on its last commit are all run on YOUR last commit: the inspector count over the 112 tiles (table before / after the first repair / now), .github/dev-tools/perf/sweep.mjs (cell checksums: say which kinds of mesh changed and why), behave.js at 東京駅 and 渋谷 (walking sums equal to the published tree), near.js at 渋谷, the stair walks and the crossing test, the join test, the air sweep; every js file parses; node .github/dev-tools/perf/hints.mjs passes; the game's own phone-size suites (controls, travel list, map travel, train, save, failing data; ${WT}/.github/dev-notes/progress/perf-gate.md says how).
5. Cost against the published tree: cell worker time over the 192 cells, triangles and draw calls in view at the five places on the middle and the low preset, wire segments, memory after arrival (page, workers, geometry). Targets: triangles in view not above +1 % at any of the five places (thin out what you add until it holds: tree beds first, wires second), no draw call added, worker time not above +1 %. Start time and frame time are measured by the coordinator on a quiet machine; give your indications from alternating pairs.

YOUR ANSWER: commit = your last commit (full hash). report = per finding and per addition: repaired / shown wrong / left, with the change (file, function) and the numbers before and after. how_to_check = short plain steps for the supervisor on a phone at her five places (the address ending ?lat=…&lon=… or the name in the travel list, where to look, what she must see), replacing the first worker's list. open = what is not done or doubtful, exactly. finished = true only if everything above is done and checked on your last commit. Aim at about four hours; if time runs short stop at a committed state and say exactly what is missing (order of importance: the findings ranked high, addition 3, addition 1, addition 2, the rest).`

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
const DONE = { type: 'object', properties: { commit: { type: 'string' }, report: { type: 'string' }, how_to_check: { type: 'string' }, open: { type: 'string' }, finished: { type: 'boolean' } }, required: ['commit', 'report', 'finished'] }

phase('Review')
const rev = await agent(REVIEW, { label: 'review-seat', phase: 'Review', schema: FINDINGS, model: 'opus' })
if (!rev) return { rev: null, fix: null }
log('review of seat: ' + rev.findings.length + ' findings (' + rev.findings.filter((f) => f.severity === 'high').length + ' high)')
phase('Fix')
const fix = await agent(FIX(JSON.stringify(rev, null, 1)), { label: 'fix-seat', phase: 'Fix', schema: DONE, model: 'opus' })
return { rev, fix }
