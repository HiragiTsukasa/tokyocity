export const meta = {
  name: 'rally1b-followups',
  description: 'Rally round 1, follow-up points after the check of v=11: player shown in tight places (near view over the shoulder), bridge ornaments at Nihombashi, no pole without wire while a neighbour cell loads, the dent at Ebisu: three builders, the one independent review of each, fixes, one joined candidate',
  phases: [
    { title: 'Build', detail: 'three builders in their own checkouts: camera | poles | dent', model: 'opus' },
    { title: 'Review', detail: 'the one independent review of each part', model: 'opus' },
    { title: 'Fix', detail: 'repair what the review found', model: 'opus' },
    { title: 'Join', detail: 'merge the three parts into one candidate with the final numbers', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const D = S + '/rally/r1b'

const COMMON = `
"Tokyo Walk" is a browser game (static site, three.js r160, plain ES modules in js/, no build step, played on phones) in which one walks through the real Tokyo. Published version: commit c0641a2 on main, address query ?v=11. Its untouched tree for every comparison: ${S}/rally/ref11 (never edit it).

READ FIRST, in this order:
1. ${S}/rally/RULES.md : the shared rules of this machine (ONE browser for everybody and its queue tool; your class is "rally"; measuring; commits; phones). They bind you.
2. ${D}/ORDER.md : what the owner's supervisor found when she checked ?v=11 by hand, and her four next points, verbatim in Japanese, with the coordinator's notes below it.
3. In your checkout: .github/dev-notes/progress/rally1-camera.md, rally1-seat.md and rally1-arrive.md (hand-over notes of the jobs whose work is continued here: what was built, with which tools, what was left open).
Reference numbers of the published code: ${S}/rally/gate14/GATE.md (the last release gate; its "candidate 9233484" is the published ?v=11 code, its "published" is the version before that). Its scripts and logs lie beside it (cam_1.sh, cam_2.sh, b/cam_me_*.log, chain.sh, pic/sheet_NN.jpg).

The harness: PERFAB=${D}/perfab/ holds links to the checkouts (ref = published, cam, poles, dent = the three builders' checkouts, all = the joined candidate) and tools/ (the measuring harness with the local cache of map, elevation and building data). Tools in a checkout: .github/dev-tools/rally/ (cam.js, cam.mjs, boom.mjs, calm.mjs, hitch.js, land.js, models.mjs, spots.mjs, startprof.js) and .github/dev-tools/perf/ (behave.js, sess.js, near.js, seat.mjs, seatprops.mjs, sweep.mjs, cells/ and more); every tool says in its first lines how it is called. Node needs: export NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1.

Conditions that hold for all of this work:
- Her condition from round 1: start time, hitches, memory and network must not get worse. She has accepted very small rises (16 kB of program text, 0.2 MB) but wants EVERY rise written down as a figure. So measure what your change costs (bytes of program text: wc -c of the changed js files before and after; memory; time per frame or per arriving cell) and write the figures into your notes, also when they are tiny.
- Nothing place-specific in the code: no coordinates, no station names; a rule must hold for all of Tokyo.
- Out of scope (she said so): stretched wall textures, controls and UI. Do not touch the address query (?v=11 stays everywhere), and no files outside your part unless your brief allows it.
- Two other jobs are changing the game at the same time in their own checkouts, which you may READ but never edit: roads, pavements, kerbs and crossings in ${S}/wt/rally-roads (branch wt-rally-roads, base b8c7422 = the version before the published one) and street furniture, trees and walkers in ${S}/wt/rally-props (branch wt-rally-props; it changes js/props.js). The coordinator merges all of it later. Keep your change small and well bounded, and list in your notes every function you changed, so that the merge is easy.
`

const CAM = `
YOUR PART: the camera. Her points 1 and 2. Your checkout: ${S}/wt/r1b-cam (branch wt-r1b-cam, made from c0641a2; commit there, never push). Your scratch folder: ${D}/cam (notes in NOTES.md, pictures in pic/). PERFAB name of your checkout: cam.

POINT 1: the player must be SHOWN in tight places, and the camera must still never be inside or behind anything.
How it is today (js/camera.js): the boom behind the player is shortened to the room there is (_limit, class Faces, _calm). The avatar fades between FADE_AT = 1.25 m (opaque) and HIDE_AT = 0.75 m (hidden) through player.setOpacity (js/player.js); with less room than HIDE_AT the camera sits in his own eyes and he is not drawn, and it stays so until there have been OUT = 1.5 m of room for HOLD_EYES = 0.9 s. Since the rework the camera knows every beam, wall and roof, so in tight places (under railway tracks, narrow shopping streets, beside station buildings) this happens far more often. Frames of 480 walking frames per place with the camera in his own eyes, version before -> published: 有楽町 36 -> 98, 上野 60 -> 105, 恵比寿 18 -> 50, 祖師ヶ谷大蔵 51 -> 91, スクランブル 28 -> 56, 桜丘 9 -> 35, 日本橋 39 -> 61 (GATE.md 2c and "open").
What she agreed to: a NEAR VIEW. When there is little room straight behind him, the camera stops at a close place over his shoulder and he is drawn translucent, instead of the view from his own eyes. Design it properly. What the coordinator expects:
 - Before giving up on showing him, look for room elsewhere than straight behind: higher (looking down over his head) and to the left or right of the boom's line (over a shoulder). Choose the place that keeps his head and upper body in the picture with the most room. Stay with a choice long enough that the picture never flips to and fro; the calm of the present camera must hold (it goes in at once and never through anything; it comes out slowly).
 - Near him he is translucent, never invisible while any place for the lens exists from which he can be seen. Choose a least opacity at which he is clearly recognisable and the street ahead can still be seen through him (try about 0.3 to 0.45 and decide by pictures). His own eyes remain only as the very last resort: say where that still happens and why.
 - The picture must make sense for play: he walks where the stick points, the right half of the screen turns the camera as before; the near view must not swing round when he turns on the spot; no sudden jump of the picture when it changes between far, near and back (blend the place of the lens and the looking direction over a short time, but never through a wall).
 - The near plane, the lift over rising ground, the first lit frame after a dark screen (snap), the ride on a train and the travel by map must go on working: find every user of the camera (grep for its methods in js/) and check each.
 - Translucency on phones: use what js/player.js setOpacity does today if it is sound (look at how it sets transparent and depthWrite and how it restores them: he must be fully opaque with the ordinary material state whenever he is far, so that nothing changes in the normal view; his blob shadow and his cast shadow must not look wrong while he is translucent). If plain alpha shows his inner faces (arms through the body), prefer a screen-door pattern (discard by gl_FragCoord: no sorting, no extra pass) and say why. No new render pass, no new texture, no new draw call in the normal view.
POINT 2: 日本橋. Three frames remain in which an ornament of the bridge stands between camera and player (GATE.md: nihombashi 1 standing, 2 walking). Cause (rally1-camera.md, "Left as it was"): landmark models are not tested by their triangles, only by their outline on the ground. Give the camera the triangles of landmark models within its reach by the same means as the other faces (find where the mesh of the landmarks is built; keep it cheap: only what is near, gathered as rarely as the rest). Then look whether other places with landmark models had the same fault and are healed (name three you checked).

NUMBERS TO DELIVER (she asked for them): for her five places and 有楽町 and 上野 (cam.js places tokyo, sakuragaoka, under246, scramble, ebisu, soshigaya, yurakucho, ueno) and nihombashi, standing (432 views per place) and walking (480 frames per place), published -> yours:
 (a) views with something between the camera and him, to the middle of the lens / to a corner of it. They must stay as good as published (sums in the middle: 1 standing + 2 walking, all at 日本橋, which must now go to 0);
 (b) views in which he is NOT shown. Define "shown" honestly and write the definition down: he is drawn (opacity at or above your least opacity), his head or chest lies inside the picture, and nothing stands between the lens and it. cam.js counts today the views from his own eyes; extend the tool so that it counts "not shown" by your definition and, separately, "translucent" (shown with an opacity below 1), for both trees. Aim: not shown = 0 wherever a place for the lens exists; in any case, at every place, fewer than in the version before the rework (the left figures above);
 (c) the camera inside or behind something: 0 (cam.js is the truth here: it asks the depth of what is DRAWN);
 (d) motion (boom.mjs: changes of direction while standing must stay 0; turns and jumps while walking not more than published; add the same counts for the sideways and upward motion you introduce);
 (e) cost: camera time per frame (published: about 0.05 to 0.15 ms), bytes of js added, memory of the landmark faces.
The published figures for (a) are in ${S}/rally/gate14/b/ (cam_me_*.log: that tree is the published code), so the published tree need not be run again for (a). For (b) by your new definition it must be run once with your extended tool: do not edit the reference tree, run YOUR cam.js with the root "ref".
Work without a browser as far as you can (cam.mjs, boom.mjs and calm.mjs answer most questions in seconds and can be extended for the new places of the lens); use the browser only for the final table, for pictures and for what only a drawn picture can tell. Browser budget: about 10 runs (class rally), three places per run as the gate did.
PICTURES for the reviewer and the coordinator (${D}/cam/pic/, phone size, scale 1, published left and yours right on one sheet per case, the way the gate's sheets were made; ${S}/rally/gate14/pic/sheet_09.jpg and sheet_10.jpg show the fault): under the tracks at 東京駅 (the gate's case 09, six headings), under the railway at 有楽町 (case 10), a narrow street at 祖師ヶ谷大蔵, along the station at 上野, the arrival at 恵比寿 (today the first picture after arriving there looks steeply down on his head from close above: say whether that is right or a fault of the present rule, and what yours shows), and 日本橋 on the bridge beside an ornament. Look at every sheet yourself and write what you see, also what is not good.
Write the hand-over note .github/dev-notes/progress/rally1b-camera.md in your checkout (what was wrong, how it works now, the constants and why, the numbers, the tools, what is left) and commit it with the code.
Aim to be finished about three hours after you start. If the browser queue holds you up, deliver what is checked without it and say exactly which checks are missing.
`

const POLES = `
YOUR PART: utility poles and their wires at the border of a cell whose neighbour is not there yet. Her point 3. Your checkout: ${S}/wt/r1b-poles (branch wt-r1b-poles, made from c0641a2; commit there, never push). Scratch: ${D}/poles (NOTES.md). PERFAB name of your checkout: poles.

How it is today (js/props.js: streetLines, _gen, _tieUp, _tied, _fell; see rally1-seat.md, "After the review"): poles stand along the smaller streets; their wires are joined across the borders of cells (the world is built in cells that arrive one after another). While a neighbouring cell is missing altogether, up to 4 poles stand alone and up to 42 ends of wire are open at its border (GATE.md, "open"); when the cell arrives the wires are tied and all is right. She saw poles without wire for some seconds and asks whether a pole without wire can be kept from showing also before the neighbour has arrived.
What is wanted: at NO moment a drawn pole that carries no wire, and no drawn wire that ends in the air, whatever the order in which cells arrive, are made again (change of quality, new elevation data: "reseat") or are taken away. A pole or a piece of wire that waits for a neighbour is simply not drawn until its partner is there; when the neighbour arrives and holds no partner, the present rule decides (the pole goes, or is tied elsewhere). At the rim of what is loaded the neighbour may never come: then they stay undrawn. That is only right if nobody can be near: check it against the load radius of js/world.js at low and at mid quality (how far from the player is the nearest border to a cell that is not loaded? write the figure down), and think of the player who walks or rides towards the rim faster than cells arrive on a slow line.
Conditions: no more draw calls; no new long task when a cell arrives (measure the time of tying for one arriving cell before and after); the instance buffers stay organised as now (do not rebuild all poles of the neighbours when one cell arrives if the present code avoids that); memory figures written down. What a player sees once everything is loaded must be EXACTLY what is published (the same poles at the same places with the same wires): prove it with the Node tools.
Tools without a browser: the wire test of the last gate (${S}/rally/gate14/GATE.md section 1 names stress.mjs and seatprops.mjs with their figures; the scripts are in the seat job's scratch folder ${S}/rally/seat and in .github/dev-tools/perf/). Extend the test so that it asks after EVERY step (a cell arrives, is made again, goes) what would be DRAWN: poles drawn without a wire and wire ends drawn in the air must both be 0 at every step, at five places or more (渋谷, 恵比寿, 祖師ヶ谷大蔵, 東京駅 and one in the Tama area) and for several random orders with fixed seeds. Put the extended test into .github/dev-tools/perf/ of your checkout.
Browser (class rally), at most 3 runs: an arrival at 恵比寿 and one at 祖師ヶ谷大蔵 on a slowed line (the harness can slow the network: read the tools; the gate's "her case" did it for the camera) with a picture every half second for the first 8 s, to see that no pole stands alone at any time; and one walking run (behave.js) to see that nothing else changed.
Write the hand-over note .github/dev-notes/progress/rally1b-poles.md in your checkout and commit it with the code. Aim to be finished about two and a half hours after you start.
`

const DENT = `
YOUR PART: the "triangular dent" at 恵比寿. Her point 4. Your checkout: ${S}/wt/r1b-dent (branch wt-r1b-dent, made from c0641a2; commit there, never push). Scratch: ${D}/dent. PERFAB name of your checkout: dent.

What she saw: menu -> travel to 恵比寿駅; right after arriving, at the right front of the picture, on the pavement, a triangular shape like a dent in the ground. She could not tell whether it is a fault of how things sit on the ground or just the way the ground is drawn, and asks to reproduce and check it; if it is no problem she only wants to be told so.
What the coordinator has: two pictures of that arrival on the published site at low quality, ${D}/dent/her-view/live_ebisu.jpg (first view: a darker triangular area lies on the pavement at the right edge) and live_ebisu_down.jpg. The arrival there was at x -5171.93, z 3870.42, yaw 2.569 (world metres, origin 東京駅, +x east, +z south; js/geo.js). The tool that made them is ${S}/rel/v11/livearrive.js: it travels by the menu's own call, G.ui.travelToStation(G.rail.byId('ebisu')), but runs against the published site, so do NOT use it for your work; .github/dev-tools/rally/land.js travels the same way on a local checkout and can take pictures.
Task:
1. Reproduce her view locally on the published tree (PERFAB name ref) at low AND at mid quality, phone size: the first picture after arriving and one a few seconds later (shadows, late cells). Then look at the same ground from other sides and from above, with and without shadows, and ask the game what is there (.github/dev-tools/perf/near.js and the seat tools can list meshes and triangles at a place; ${S}/rally/seat/near.mjs lists the triangles of the cells at a place without a browser).
2. Say what it IS, with proof: (a) triangles of the ground or pavement that really lie lower or higher than their neighbours (how many cm, which mesh, why), (b) flat ground that is only shaded differently (a triangle with another normal or lighting term, a seam between two meshes), (c) a shadow (whose?), (d) a hole in one surface through which another shows, (e) something else. A picture with the edges of the triangles drawn in, or a list of the heights of their corners, is proof; an opinion is not.
3. If it is a fault: find the cause in the code that makes that surface and repair it as a rule for all of Tokyo. Show with a Node tool over many places how often the fault occurred before and after (for example at the arrival places of 40 stations spread over the wards and the Tama area), and with pictures of this place before and after. Walked heights and everything the seat inspectors measure must not get worse (seat.mjs over the tiles the gate used; sweep.mjs: cells differ only where you mean it).
   If the cause lies in roads or pavements, look first into the roads job's checkout (${S}/wt/rally-roads): is the shape still there with its changes (it adds kerbs, corner cuts, kerb ramps and tactile paving; git -C ${S}/wt/rally-roads diff --stat b8c7422..HEAD -- js shows its files)? If that job already removes it, change nothing and say so. If not, keep your repair small and describe exactly how it meets that job's changes.
   If it is not a fault (a shadow, or the true slope of the street drawn truly): say so in two sentences she can read, with the proof, and say whether a cheap general remedy exists in case it merely LOOKS wrong (and what it would cost). Do not build a large change on your own.
Browser (class rally): about 6 runs. Write the hand-over note .github/dev-notes/progress/rally1b-dent.md in your checkout (also when you change no code: then commit only the note). Aim to be finished about two hours after you start.
`

const BUILD_TAIL = `
RETURN (your final answer is data for the coordinator, not a message to a person): finished (false if you had to stop early), commit (the full hash of your last commit), changed (every file and function you changed), summary (what you did and found, plain words), numbers (the figures asked for, published -> yours, and the cost figures), pictures (files, and what each shows), open (what is not done, not checked or not as good as hoped; be exact).`

const BUILD = { type: 'object', properties: {
  finished: { type: 'boolean' }, commit: { type: 'string' }, changed: { type: 'string' }, summary: { type: 'string' },
  numbers: { type: 'string' }, pictures: { type: 'string' }, open: { type: 'string' } }, required: ['finished', 'commit', 'summary', 'open'] }

const REVIEW = { type: 'object', properties: {
  findings: { type: 'array', items: { type: 'object', properties: {
    id: { type: 'string' }, where: { type: 'string' }, what: { type: 'string' }, evidence: { type: 'string' },
    severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, repair: { type: 'string' } }, required: ['id', 'where', 'what', 'evidence', 'severity', 'repair'] } },
  right: { type: 'string' }, not_checked: { type: 'string' }, summary: { type: 'string' } }, required: ['findings', 'right', 'not_checked', 'summary'] }

const FIX = { type: 'object', properties: {
  finished: { type: 'boolean' }, commit: { type: 'string' },
  done: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, result: { type: 'string' } }, required: ['id', 'result'] } },
  numbers: { type: 'string' }, summary: { type: 'string' }, open: { type: 'string' } }, required: ['finished', 'commit', 'done', 'summary', 'open'] }

const JOIN = { type: 'object', properties: {
  finished: { type: 'boolean' }, commit: { type: 'string' }, summary: { type: 'string' }, numbers: { type: 'string' },
  how_to_check: { type: 'string' }, cost: { type: 'string' }, open: { type: 'string' }, not_run: { type: 'string' } }, required: ['finished', 'commit', 'summary', 'numbers', 'open'] }

const ITEMS = [
  { key: 'cam', title: 'the camera: the player shown in tight places (near view over the shoulder, translucent), and the bridge ornaments at 日本橋 (her points 1 and 2)',
    checkout: S + '/wt/r1b-cam', branch: 'wt-r1b-cam', scratch: D + '/cam', note: 'rally1b-camera.md', brief: CAM,
    attack: `
 - Does the lens ever stand inside or behind something now? The near view puts it at new places (higher, to a side): run cam.mjs and boom.mjs yourself at the nine places and at three tight places of your own choice that the builder did not use (a covered shopping arcade, a pedestrian tunnel or underpass, stairs under a footbridge); corners of the lens count as well as its middle.
 - Does the picture flip or tremble between the far view, the near places and the own-eyes view (standing still beside a wall; turning on the spot; walking along a row of posts; walking out of a tight place)? Count changes of direction and jumps, also of the sideways and upward motion.
 - Is "shown" in the builder's numbers honest? Take ten views it counts as shown from the tightest places and look at the pictures: is he really to be seen and recognisable, and is the street ahead visible, or does his translucent back fill the screen?
 - The translucent avatar: is he fully opaque with the ordinary material state when far (transparent false, depthWrite as before), is the state restored after every way of leaving the near view (travel, train, dark screen, pause), do his blob shadow and cast shadow look right, do inner faces show through? Phones: anything in the shader or material that Safari on an iPhone or Chrome on Android (WebGL2) handles differently from the software renderer here?
 - Every other user of the camera: first lit frame after arriving (snap), the ride on a train, the travel by map, saving and restoring the view. Read the code paths; do not assume.
 - 日本橋 and landmark models: are the triangles gathered only near the player and rarely; memory and time; are other landmark places right; is anything tested twice now?
 - Cost: time per frame against published, bytes added, any allocation per frame (garbage) in the new code.`,
  },
  { key: 'poles', title: 'utility poles and wires at the border of a cell whose neighbour has not arrived: nothing without wire is drawn (her point 3)',
    checkout: S + '/wt/r1b-poles', branch: 'wt-r1b-poles', scratch: D + '/poles', note: 'rally1b-poles.md', brief: POLES,
    attack: `
 - Is there any order of events in which a pole without wire or a wire end in the air is DRAWN? Run the builder's extended test yourself with other seeds and other places (also a place with very few streets and one at the rim of the map data), and with cells that are made again and taken away while their neighbours are still missing.
 - What does a player see who walks or rides a train towards the rim of what is loaded on a slow line: do poles pop into view near him? How far away is the nearest not-loaded cell at low and at mid quality; is the builder's figure right?
 - Once everything is loaded: are the poles and wires exactly those of the published tree (count, places, ties)? Compare the two trees with a tool, at three places.
 - Cost when a cell arrives: time of tying before and after, long tasks, draw calls, instance counts, memory. Anything rebuilt that was not rebuilt before?
 - Did it touch anything outside the pole and wire code? Does it clash with what the street-furniture job changes in js/props.js (read that checkout's diff)?`,
  },
  { key: 'dent', title: 'the triangular dent on the pavement right after arriving at 恵比寿: what it is, and the repair if it is a fault (her point 4)',
    checkout: S + '/wt/r1b-dent', branch: 'wt-r1b-dent', scratch: D + '/dent', note: 'rally1b-dent.md', brief: DENT,
    attack: `
 - Is the builder's answer to "what is it" proven, or only plausible? Reproduce her view yourself from its pictures and data; check the heights of the triangle corners or the shading with your own look at the meshes. Could it be something else than the builder says (a shadow against a seam, a late cell, the pulled-in camera looking steeply down)?
 - If it says "no fault": would a player call it a fault all the same? Is the sentence for her true and plain?
 - If it repaired something: is the rule general, does it change walked heights or what the seat inspectors measure anywhere (run seat.mjs or sweep.mjs yourself on a few tiles), does the count over many places hold when you choose other places, does it clash with the roads job's changes (read that checkout's diff)?
 - Cost of the repair: triangles, time per cell, bytes.`,
  },
]

const reviewPrompt = (it, b) => `${COMMON}
YOU ARE THE ONE INDEPENDENT REVIEWER of this part: ${it.title}. There is no second review: what you do not find goes to the players.
The builder worked in ${it.checkout} (branch ${it.branch}, base c0641a2). Its notes: ${it.scratch}/NOTES.md (if written) and the hand-over note .github/dev-notes/progress/${it.note} in that checkout. Its brief was:
----- brief -----
${it.brief}
----- end of brief -----
What it reported:
----- report -----
${JSON.stringify(b, null, 1)}
----- end of report -----
Do not trust the report. Read the diff (git -C ${it.checkout} diff c0641a2..HEAD), run the Node tools yourself, look at the pictures yourself, and try to break it. You change NOTHING in the builder's checkout (copy a tool into your own folder if you need to alter it). Your scratch folder: ${it.scratch}/review (write REVIEW.md there). Browser: at most 3 runs (class rally); prefer tools without a browser.
WHAT TO ATTACK:${it.attack}
Judge against her words in ORDER.md and against the conditions of the brief. Severity: blocker = must not be published like this (a fault a player meets, a condition of hers broken, a figure in the report that is not true); major = should be repaired before publishing; minor = worth a line. For every finding give the place (file and function, or the place in Tokyo), what is wrong, the evidence (command and output, or picture file) and how you would repair it. Say also what is right, so that the fixer does not undo it, and what you could not check.
RETURN: findings (may be empty), right, not_checked, summary.`

const fixPrompt = (it, br) => `${COMMON}
YOU REPAIR what the one review found in this part: ${it.title}.
Checkout ${it.checkout} (branch ${it.branch}): commit there, never push. Scratch: ${it.scratch}/fix (write FIX.md there). Read first the builder's notes (${it.scratch}/NOTES.md, .github/dev-notes/progress/${it.note}) and the review (${it.scratch}/review/REVIEW.md). The part's brief was:
----- brief -----
${it.brief}
----- end of brief -----
The builder's report:
${JSON.stringify(br.build, null, 1)}
The review's findings:
${JSON.stringify(br.review, null, 1)}
Repair every blocker and every major; minors where it is cheap and safe. If you think a finding is wrong, prove it (command and output) instead of repairing. Do not undo what the review calls right, and start no new features. After repairing: run again every check the part's numbers rest on that your change could move (tools without a browser first; browser at most 4 runs, class rally), correct the hand-over note so that it describes the final state with the final numbers, and commit.
RETURN: finished, commit (full hash), done (for every finding id: fixed (how, where) / not fixed (why) / not a fault (proof)), numbers (the final figures), summary, open.`

phase('Build')
const parts = await pipeline(ITEMS,
  (it) => agent(COMMON + it.brief + BUILD_TAIL, { label: 'build:' + it.key, phase: 'Build', schema: BUILD, model: 'opus' }),
  (b, it) => b ? agent(reviewPrompt(it, b), { label: 'review:' + it.key, phase: 'Review', schema: REVIEW, model: 'opus' }).then((r) => ({ build: b, review: r })) : null,
  (br, it) => {
    if (!br) return null
    const f = (br.review && br.review.findings) || []
    if (!f.length) return { ...br, fix: null }
    return agent(fixPrompt(it, br), { label: 'fix:' + it.key, phase: 'Fix', schema: FIX, model: 'opus' }).then((x) => ({ ...br, fix: x }))
  },
)
const state = ITEMS.map((it, i) => ({ key: it.key, title: it.title, checkout: it.checkout, branch: it.branch, note: it.note, result: parts[i] }))
for (const s of state) log(`${s.key}: ${s.result ? `built ${s.result.build.finished ? 'fully' : 'PARTLY'}, ${((s.result.review || {}).findings || []).length} findings, fix ${s.result.fix ? (s.result.fix.finished ? 'done' : 'PARTLY') : 'none needed'}` : 'NO RESULT'}`)

phase('Join')
const short = state.map((s) => ({ key: s.key, title: s.title, checkout: s.checkout, branch: s.branch, note: s.note,
  build: s.result && s.result.build, review_summary: s.result && s.result.review && s.result.review.summary,
  findings: s.result && s.result.review && s.result.review.findings.map((f) => ({ id: f.id, severity: f.severity, what: f.what })), fix: s.result && s.result.fix }))
const join = await agent(`${COMMON}
YOU JOIN the three parts into one candidate. Checkout ${S}/wt/r1b (branch wt-r1b, at c0641a2): merge wt-r1b-dent, wt-r1b-poles and wt-r1b-cam in this order (git merge --no-ff; a part that changed no game code brings only its note). Resolve conflicts by understanding both sides (the hand-over notes say which functions each part changed); never drop a change silently. Scratch: ${D}/join. A part marked "NO RESULT" below, or not finished: look into its checkout and notes, merge only what is committed and checked, and say plainly what is missing.
What the parts returned (builder's report, the review's findings in short, the fixer's report):
${JSON.stringify(short, null, 1)}

Then check the joined tree:
 - node --check on every js/*.js; node .github/dev-tools/perf/hints.mjs; EXPECT=v=11 node .github/dev-tools/gates/gate_tools/vercheck.js ${S}/wt/r1b; every address query in index.html, js and css is ?v=11.
 - every part's own checks without a browser on the joined tree: the figures must equal the part's own final figures (camera: cam.mjs and boom.mjs at the nine places; poles: the extended wire test; dent: its counting tool, and seat.mjs or sweep.mjs as that part used them). Say where they differ and why.
 - browser (class rally, about 8 runs; the queue is slow, so plan them): the phone suites for controls and for the travel list on the joined tree (cd ${S}/rally/land2/suite && ROOT=${S}/wt/r1b VQ=v=11 node t_ctl.js mobile ; the same with t_list.js); cam.js on the joined tree (PERFAB name all) at her five places, 有楽町, 上野 and 日本橋, standing and walking, for the FINAL table she asked for (something between camera and player: middle / corner; not shown; translucent; camera inside something), with the published figures beside it; one arrival at 恵比寿 at low and at mid quality with a picture (her point 4); one arrival on a slowed line with pictures (her point 3).
 - cost figures gathered from the parts and measured on the joined tree where cheap (bytes of js: wc -c over js/ against ${S}/rally/ref11; memory; time per frame; time per arriving cell): every rise as a figure. Do NOT measure start and arrival times in alternating pairs: the coordinator's release gate does that.
Write ${D}/HANDOVER.md: (1) what changed, per point of hers, in plain words; (2) the final table of numbers; (3) how she can check each point on the published version (addresses of the form ?lat=..&lon=.. and what to do there; for the camera the places she named); (4) what is still open or not as good as hoped, honestly; (5) for the later merge with the roads job and the street-furniture job: every file and function this candidate changed and where a clash is likely; (6) which checks were not run. Commit the joined tree with the notes. Do not push and do not raise the query.
RETURN: finished, commit (full hash), summary, numbers (the final table as text), how_to_check, cost, open, not_run.`, { label: 'join', phase: 'Join', schema: JOIN, model: 'opus' })

return { parts: state, join }
