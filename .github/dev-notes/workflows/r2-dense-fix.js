export const meta = {
  name: 'r2-dense-fix',
  description: 'Round 2 after the supervisor checked the published prototype (?dense=1, v=12): shops that could not be entered, slanted slabs at the QFRONT corner, glass that looks open; plus the two questions on cars standing on crossings and on the camera near buildings. Build, ONE review, repairs, verification.',
  phases: [
    { title: 'Build', detail: 'doors and collision | outside look | cars on crossings | camera near buildings' },
    { title: 'Join', detail: 'both prototype repairs in one tree, data baked again, checks' },
    { title: 'Review', detail: 'ONE independent review: outside look at walking distance | doors, code, safety' },
    { title: 'Repair', detail: 'findings of the review' },
    { title: 'Verify', detail: 'final verification and the hand-over paper' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const A = args || {}
const PUB = A.pub || '0de984985e582e41f614f32471db2db5114ab452'
const JOINED = A.joined || '7736756'
const F = S + '/dense/fix2'
const R2 = S + '/rally/r2'

const ORDER = [
  'THE SUPERVISOR\'S FINDINGS (she operated the published version https://laxiel.com/tokyo-walk/?dense=1&lat=35.6595&lon=139.7005 ; verbatim, Japanese):',
  '「1. 1階店舗に入れませんでした。再現: ?dense=1 で交差点中心から STARBUCKS／TSUTAYA 1階の開いた入口に向かって歩くと、入口手前で前進が止まり店内に入れません（見た目は開口、建物外周の当たり判定に阻まれる状態）。ユーザーの決定は「内装は最初から入れる形」なので、15室すべての出入口18か所で実際に歩いて入れることを公開版でも確認できる形にしてください。操作側の問題なら、正しい入り方と確認方法を返してください。',
  '2. STARBUCKS入口上で大型ビジョン面が斜めに張り出して看板の一部に重なって見えました。またファサード前面に大きな斜めブレース（X字状の柱）が窓・看板の前に重なって配置されていました。実物どおりの構造ならその旨、配置ずれなら修正してください。',
  '3. 車両（緑のトラック）が横断歩道上に停まって白線を覆う場面がありました。信号・交通の仕様上あり得る状態か確認してください。',
  '4. 建物接近時にカメラが低く主人公に近づき足元が画面下で切れる場面、移動中の一瞬に建物角・看板柱が画面端に大きく被る場面がありました。追加4点のカメラ改善（上野・日本橋の残りフレーム）と合わせて確認してください。」',
  'Out of scope as before: the stretched wall pictures of buildings that are not dressed, and the controls and menus.',
].join('\n')

const REPRO = [
  'WHAT THE COORDINATOR REPRODUCED ON THE PUBLISHED SITE (v=12, real key presses W and Shift, headless browser at about 2 frames a second; tool ' + R2 + '/livewalk.js, trials written as room:door:walk|run, base address in the variable BASE, default the published site):',
  '- Arrival point of ?dense=1&lat=35.6595&lon=139.7005 is world (-6025.8, 2404.6). From there he was sent in a straight line towards a point 1.5 m behind a door.',
  '- Room 223-2 (STARBUCKS, one door 4.84 m wide on the east face of QFRONT, the door\'s outward direction is about (0.98, 0.21)): he gets in, but he crosses the wall line 3.2 m south of this door\'s middle, that is through the next door (223-1 door 1) or along its jamb.',
  '- Room 223-1 (TSUTAYA, three doors): door 0 (1.9 m wide, on the face towards the crossing, dead ahead of the arrival point): he walks in. Door 2 (4 m wide): he slides 13 m along the wall at 0.45 m before the door plane and gets in. Door 1 (2 m wide, east face): HE STOPS for good at world (-6027.97, 2377.86), 4.3 m before the door\'s middle, against the corner pillar at the south-east corner of the building. There rooms.hop(...) answers undefined (no room near him or his next step), world.collide(next step of 0.14 m) answers a move of 0.005 m (no slide), world.isBlocked along his way: blocked for the next 0.6 m, free from 1 to 2 m, blocked at 3 m.',
  '- From 4 m straight in front of a door he walks in (STARBUCKS tried).',
  '- Picture taken at that stop: ' + R2 + '/shots/direct_223-1_1_stop.jpg (960 x 600). It shows: he stands against the corner pillar; to his left the corner looks like one wide open entrance (the floor goes on inside, shelves and a counter stand there, the glass panes do not read as glass at all, only thin dark frames); a LARGE SLANTED LIGHT-GREY SLAB runs from the upper left down to the top of the pillar, across windows and screens; beside the pillar, higher up, a dark slab with a blue screen face sticks out past the corner at an angle.',
  '- So the door test of the prototype (walkin.js, 108 of 108 ways) did not model her way: it starts 4 m in front of each door.',
].join('\n')

const RULES = [
  'RULES (all of them matter):',
  '- Read ' + S + '/rally/RULES.md first (one browser at a time on this machine, every browser run through ' + S + '/perffix/run.sh <class> <command>, at most 235 s a run; your class is given below). The browser is scarce today (several jobs wait for it, a run may wait 10 to 30 minutes): do in one run as much as fits, prefer node-only checks, never repeat a run without need.',
  '- The published version is commit ' + PUB + ' (address query v=12). Its untouched tree is ' + S + '/rally/ref12 : never edit it. Never edit these trees either: ' + S + '/wt/dense-rc , ' + S + '/wt/rally-12 , ' + S + '/wt/rally-13 , ' + S + '/rally/ref11 . Work only in the checkout and the scratch folder named in your task.',
  '- A new checkout is made with: git -C /home/user/tokyocity worktree add -b <branch> <path> <commit> . Commit often in your checkout (author: git -c user.name="Claude" -c user.email="noreply@anthropic.com"; messages in English; no model name and no person\'s name or address anywhere). Never push. The address query stays v=12 (the coordinator raises it at the release).',
  '- Without the switch ?dense=1 the game must stay exactly as published: the five published files with hook lines (js/main.js, js/plateau.js, js/props.js, js/player.js, js/camera.js) stay byte-identical if at all possible; a line that must be added there tests for the dense mode first.',
  '- No outside requests except the hosts the game itself reads (through the local cache) and, for the tool that checks the published game, https://laxiel.com/tokyo-walk/ . Nothing about any person goes anywhere. Photographs (' + S + '/dense/photos, sheets in ' + S + '/dense/sheets) are reference only: never into a checkout, never into the game; look at reduced copies (at most 1000 px), few of them.',
  '- Papers of the prototype: ' + S + '/dense/DESIGN.md (limits in 5.2), ' + S + '/dense/rc/HANDOVER-RC.md , READ-TABLE.md , ROOMS-TABLE.md , NUMBERS.md , VERIFY.md , FIX-OUT.md , FIX-IN.md (same folder); in a checkout .github/dev-tools/dense/README.md , CODE-NOTES.md , CODE-NOTES-IN.md . Tools: source ' + S + '/dense/rc/base/env.sh (sets S, B and R; R is the old tree: set R to YOUR checkout after sourcing, and copy what you need from $B into your own scratch folder instead of writing into $B); in a checkout .github/dev-tools/dense/ : bake.mjs (makes data/dense/*.json from block-shibuya.json, units-shibuya.json, fixes-shibuya.json), walkin.js (the door test: node walkin.js <tree> all mid), pose.js and shot.js (pictures from given standpoints), start.js in $B (one start at the crossing with every request and the draw figures).',
  '- Limits with the switch (DESIGN 5.2; state now in NUMBERS.md): draw calls +8, triangles +27,700, graphics memory +18 MB on mid and +7 MB on low, start on mid at most +10 %, download of the prototype as sent 100 KB (now 98.0 KB: there is almost no room; move comments into the notes or tighten code; if the repair cannot be done within 100 KB, never go above 105 KB and report the exact figure). Every rise is reported as a figure.',
  '- If the usage limit cuts you off, the next worker continues from your notes: write your notes file at once and keep it current, commit work in progress, keep pictures reduced and few, cut long output (| cut -c1-300 | head -60). Print date -u before you write a time.',
  '- Working notes in English. The paper for the supervisor (only where your task asks for it) in plain Japanese.',
  '- Your final answer is read by a program and by the coordinator: first line RESULT: <one sentence>, then at most 40 lines: commit, what was done, figures, what is open, files.',
].join('\n')

const doors = [
  'TASK "doors" (class for the browser queue: dense). You repair why the shops of the published prototype could not be walked into, and you build the test that would have caught it.',
  ORDER, REPRO, RULES,
  'Your checkout: ' + S + '/wt/dense-fix2-in (new, branch wt-dense-fix2-in from ' + PUB + '). Your scratch folder: ' + F + '/in (notes: NOTES.md there). Another worker repairs the outside look in parallel in his own checkout (' + S + '/wt/dense-fix2-out); a third joins both and bakes the data again, so: where you change the sources of the data (units-shibuya.json, block-shibuya.json, fixes-shibuya.json, bake.mjs) say exactly what in your hand-over; a conflict in the baked data file is solved by baking again, never by hand. For the other worker and the joiner write ' + F + '/SHARED-IN.md : the list of all doors (room, door number, shop name, world position of the middle, width, height, outward direction, open or leaf) and every stretch of ground-floor front that is walkable.',
  'Do, in this order:',
  '1. Reproduce in your checkout before changing anything (the local harness serves a tree; see README.md of the dense tools and ' + R2 + '/livewalk.js for the real-key way). Find out exactly why he stops at the corner pillar (which outline blocks: the published footprint of the building, a part of the room data, both?) and whether the same stop happens without the switch (then it is a weakness of the published collision in notches: report it with figures, do not change the published path).',
  '2. Extend the door test (.github/dev-tools/dense/walkin.js) by the ways people really walk, all 18 doors: (a) straight from the arrival point of the crossing address towards a point 1.5 m behind the door, (b) from 12 points on a circle of 25 m round the door (those that lie on free ground) straight towards the door, (c) along the front from both sides at 0.3 m and at 1 m from the wall (sliding into the door), (d) out again and away, each walking and running, each with frame steps of 1/120, 1/60, 1/30, 1/15 and 0.1 s and with irregular steps. A way passes when he ends inside the room he aimed at (or, for a way whose straight line is truly closed by another building, when he never stands still for more than 1 s of game time while a free way along the front exists). Also add a small real-input tool .github/dev-tools/dense/realwalk.js (key presses and, on a phone viewport, a drag on the left half of the screen; base address as an argument, the published site included) for a sample of doors: the coordinator runs it on the published site after the release.',
  '3. Repair. He must never stand still against the outline of a dressed building while pressing forward at an angle (slide along it, round the pillars, into the door when the door comes). Near dressed buildings the walkable outline has to be the dressed ground floor (walls, glass, pillars, doors as drawn), not the outline of the upper floors. Sliding along a front must lead into an open door, not past it. Keep: nobody walks through a wall or through glass (the 7,500 random walks), the highest step at a door 0.04 m, the fallbacks when data fails.',
  '4. What looks open must be walkable and what is not walkable must not look open. Write a check (node only if possible) that goes along every ground-floor front of the eight buildings in steps of 0.25 m and compares what is drawn between 0.1 and 1.9 m above the pavement (wall, glass, nothing) with what the collision allows; list every disagreement. Repair the ones that are yours (a drawn opening wider than its door: the door gets the drawn width when the data of the unit says open front) and write the others (glass that does not read as glass, a front drawn open where no room is) into SHARED-IN.md for the outside worker and the joiner.',
  '5. For the supervisor (she asked to be able to confirm all 18 doors on the published version): an address aid that works only with the switch: &door=<1..18> puts him 4 m in front of that door, facing it, camera behind him (inside js/dense*.js, no new line in the published files if possible), and a table of the 18 doors (number, shop, address with &door=, and the plain lat/lon address) for the hand-over.',
  '6. Run: the extended door test on mid and low, the random walks, one start with the switch for the limits, and the proof that nothing changed without the switch (five published files identical or only dense-tested lines; .github/dev-tools/perf/behave.js sums equal to the published tree at Shibuya and Tokyo).',
  'Hand-over: ' + F + '/IN.md (what was wrong and why the old test missed it, what you changed, figures before and after for every way class, download and limits before and after, what is open, the door table, how to run the tests). Final answer as the rules say.',
].join('\n\n')

const facade = [
  'TASK "outside" (class for the browser queue: dense). You repair the outside look of the published prototype where the supervisor found it wrong, at walking distance.',
  ORDER, REPRO, RULES,
  'Your checkout: ' + S + '/wt/dense-fix2-out (new, branch wt-dense-fix2-out from ' + PUB + '). Your scratch folder: ' + F + '/out (notes: NOTES.md there). Another worker repairs doors and collision in parallel (' + S + '/wt/dense-fix2-in); a third joins both and bakes the data again: say exactly which sources of the data you changed; a conflict in the baked data file is solved by baking again. For the other worker and the joiner write ' + F + '/SHARED-OUT.md : per unit of the ground floor what you draw along its front (from metre to metre: wall, glass with its frame, open, door leaf) after your repair.',
  'Keep the scope tight (this is a repair, not a second pass over the whole block):',
  '1. The south-east corner of QFRONT (building B23, rooms 223-1 TSUTAYA and 223-2 STARBUCKS). Find in the data and in the makers (js/densemake.js, the building description, fixes-shibuya.json, the repairs of FIX-OUT.md: lamps, fins, glass of QFRONT) what the large slanted slab and the slab with the screen face sticking out past the corner are. Compare with the photographs of that corner (numbers per face in READ-TABLE.md; reduced copies). If a part is the real thing, say so with the photograph number; if not, rebuild it as the photographs show it: parts lie in or parallel to their wall face, nothing crosses windows or signs that does not in the photographs. The screen above the STARBUCKS entrance must not cover the sign.',
  '2. The same class of error everywhere: a check in node over the made geometry of all eight buildings and the six glass roofs: every board, screen, fin, lamp arm, canopy and frame part is parallel or square to its host face (or level, or plumb) as designed, stays within its host face plus its designed overhang, and its plane does not cut a board with text or a window it is not part of. List the offenders, repair them, keep the check as a tool (.github/dev-tools/dense/).',
  '3. Glass must read as glass and an opening as an opening when one stands 2 to 8 m in front of it: closed shopfront glass gets what real shopfront glass shows at eye height (a tint or a sheen that hides nothing important but is seen, a bottom rail, frames; closed door leaves where a door is closed), and a front that is really open gets a frame, and nothing else on that floor looks like a way in. No new texture file, no photograph on a wall; the present programs and table texture (DESIGN.md). The parts must stay cheap: limits in the rules.',
  '4. Pictures at walking distance, because the first review looked mostly from the photographs\' far standpoints: after the repair take, in as few browser runs as possible (shot.js takes many standpoints in one run), the 18 door fronts from 4 m and 10 m and the QFRONT corner from six standpoints round it, phone viewport, switch on; look at reduced copies; repair what is plainly wrong at that distance (floating or slanted parts, signs cut by other parts, things sticking out of walls). Keep before and after pictures of the QFRONT corner in ' + F + '/out/pic .',
  'Hand-over: ' + F + '/OUT.md (what the slanted parts were and why the first review missed them, what you changed, the list from the check before and after, limits and download before and after, what is open). Final answer as the rules say.',
].join('\n\n')

const cars = [
  'TASK "cars on crossings" (class for the browser queue: rally; node-only as far as possible).',
  ORDER, RULES,
  'This task is finding 3 only. Trees to read (never edit): the published version ' + S + '/rally/ref12 (roads, signals and traffic as published), and the joined candidate of the next release ' + S + '/wt/rally-13 at commit ' + JOINED + ' (roads, stop lines and signals made anew from the junction records; hand-over of that work: ' + S + '/rally/join12/STAGE-B.md , open point there: cars pass a stop line on red where a street is cut just before the junction, 19 times in 240 s round the scramble crossing). Tools in the trees: .github/dev-tools/perf/cars.mjs , .github/dev-tools/rally/roads/signals.mjs and the others beside them. Your scratch folder: ' + R2 + '/cars .',
  '1. Measure in both trees, without a browser if the tools allow: over 600 s of game time round the scramble crossing (world about -6022, 2408), Tokyo station front, Ebisu station, Soshigaya-Okura station and Ginza 4-chome: for every pedestrian crossing the seconds a car stands (slower than 0.3 m/s) with its body over the striped area, split by the phase of that crossing (walkers have green or not) and by cause (stopped at a red light beyond its stop line, tail of a queue, a street cut before the junction, no stop line, turning car waiting for walkers).',
  '2. Say plainly whether the rules of the published version allow what she saw (a truck standing on the stripes), and whether the candidate still does it and how often.',
  '3. If the candidate still lets cars stand on stripes while walkers have green, or stop beyond their stop line: repair it in a new checkout ' + S + '/wt/rally-r2-cars (branch wt-rally-r2-cars from ' + JOINED + '): cars stop before the stop line (or before the crossing where no line is), a car does not enter a crossing it cannot leave, the 19 passes on red are looked at again. Keep the cost per frame (figures from the tools before and after). No change for anything else.',
  'Paper: ' + R2 + '/CARS.md (figures per place and cause in both trees, the answer to her question in two Japanese sentences at the top, what you changed, commit, figures after, what is open). Final answer as the rules say.',
].join('\n\n')

const cam = [
  'TASK "camera near buildings" (class for the browser queue: rally; node-only as far as possible).',
  ORDER, RULES,
  'This task is finding 4 only. She saw it in the published version (camera of v=11: it comes close and low when a building is behind him). The joined candidate of the next release ' + S + '/wt/rally-13 at commit ' + JOINED + ' has the camera worked over (near view over his shoulder, he turns translucent; hand-overs ' + S + '/rally/join12/STAGE-B.md and ' + S + '/rally/join13/STAGE-13.md ; tools .github/dev-tools/rally/cam.js cam.mjs boom.mjs shown.mjs). Open points known there: Ueno stair railing before the lens in 4 of 480 walking frames and he is not shown in 11; Nihombashi 1 and 2 frames; Tokyo station 3 standing views from his own eyes. Trees to read, never edit: ' + S + '/rally/ref12 and ' + S + '/wt/rally-13 . Your scratch folder: ' + R2 + '/cam .',
  '1. Add the two measures she describes to the camera tools: (a) his feet cut by the lower edge of the screen (project his feet through the camera; phone viewport 390 x 844 upright and 844 x 390 lying) while the camera is pulled in, and the camera lower than 1.0 m above his feet; (b) one near thing (building corner, sign post, pole, trunk) covering more than a fifth of the screen at its left or right third for a moment while he moves. Measure both in the published tree and in the joined tree over the usual walks (480 frames a place) at: the scramble crossing with and without ?dense=1 (with the switch also along the fronts of the dressed buildings and at the 18 doors), Tokyo station front, Sakuragaoka under the viaduct, Ebisu, Soshigaya-Okura, Yurakucho under the arches, Ueno, Nihombashi.',
  '2. If the joined tree still cuts his feet or lets a near thing cover the screen edge in more than a handful of frames: repair in a new checkout ' + S + '/wt/rally-r2-cam (branch wt-rally-r2-cam from ' + JOINED + ', js/camera.js and what it needs), keeping every rule that holds now: the camera never inside a building or a room wall, he is shown (the figures of STAGE-B.md at her places must not get worse), no jumps. Then the remaining frames at Ueno and Nihombashi: fewer if you can without breaking the rules.',
  'Paper: ' + R2 + '/CAM.md (figures per place in both trees before and after, the answer to her finding in two Japanese sentences at the top, what you changed, commit, what is open). Final answer as the rules say.',
].join('\n\n')

phase('Build')
const built = await parallel([
  () => agent(doors, { label: 'doors', phase: 'Build', model: 'opus' }),
  () => agent(facade, { label: 'outside', phase: 'Build' }),
  () => agent(cars, { label: 'cars-on-crossings', phase: 'Build', model: 'opus' }),
  () => agent(cam, { label: 'camera-near-buildings', phase: 'Build', model: 'opus' }),
])
const cut = (t, n) => (typeof t === 'string' ? t : JSON.stringify(t || 'NO ANSWER')).slice(0, n)
const rIn = built[0], rOut = built[1], rCars = built[2], rCam = built[3]
if (!rIn || !rOut) return { stopped: 'build', doors: cut(rIn, 1500), outside: cut(rOut, 1500), cars: cut(rCars, 1500), cam: cut(rCam, 1500), note: 'a builder gave no answer: resume this run' }

phase('Join')
const join = [
  'TASK "join" (class for the browser queue: dense). Two workers repaired the published prototype in two checkouts; you make ONE tree of them, bake the data again and prove it.',
  ORDER, RULES,
  'Doors and collision: checkout ' + S + '/wt/dense-fix2-in (branch wt-dense-fix2-in), paper ' + F + '/IN.md , list ' + F + '/SHARED-IN.md . Its worker answered:\n' + cut(rIn, 2500),
  'Outside look: checkout ' + S + '/wt/dense-fix2-out (branch wt-dense-fix2-out), paper ' + F + '/OUT.md , list ' + F + '/SHARED-OUT.md . Its worker answered:\n' + cut(rOut, 2500),
  'Your checkout: ' + S + '/wt/dense-fix2 (new, branch wt-dense-fix2 from ' + PUB + '; merge both branches; never edit the two checkouts). Your scratch folder: ' + F + '/join (notes NOTES.md).',
  '1. Merge; the baked data is made again from the merged sources. Make the two sides agree with each other from the two SHARED lists: every stretch drawn open is walkable and as wide as drawn, every stretch that is not walkable reads as wall, glass or a closed door; run the check of the doors worker (looks open = walkable) until it lists nothing.',
  '2. Run on the joined tree: the extended door test on mid and low (all way classes, all frame steps), the random walks through walls, the check of the outside worker over the made geometry, the real-input tool on the local tree for the two shops she named and four others, one start with the switch on mid and on low for the limits and the download as sent (figures against NUMBERS.md), and the proof that nothing changed without the switch (the five published files, behave.js sums at Shibuya and Tokyo equal to the published tree, requests of a start equal), the phone suites controls and travel list (cd ' + S + '/rally/land2/suite && ROOT=<tree> VQ=v=12 node t_ctl.js mobile ; node t_list.js mobile ; through the queue).',
  '3. Pictures (reduced, few): the QFRONT corner from the coordinator\'s standpoint (' + R2 + '/shots/direct_223-1_1_stop.jpg shows the published state) and from the crossing, before and after, into ' + F + '/join/pic .',
  'Paper: ' + F + '/JOIN.md (commit, what you had to settle between the two sides, every figure, what failed and is open). Final answer as the rules say.',
].join('\n\n')
const rJoin = await agent(join, { label: 'join-bake', phase: 'Join', model: 'opus' })
if (!rJoin) return { stopped: 'join', doors: cut(rIn, 1500), outside: cut(rOut, 1500), cars: cut(rCars, 1500), cam: cut(rCam, 1500), note: 'the joiner gave no answer: resume this run' }

phase('Review')
const revOut = [
  'TASK "review of the outside look" (class for the browser queue: dense). You are the ONE independent review of this repair for the look; there will be no second review, so be thorough and say everything now. You change nothing in the checkout.',
  ORDER, REPRO, RULES,
  'The repaired tree: ' + S + '/wt/dense-fix2 (branch wt-dense-fix2). Papers: ' + F + '/OUT.md , ' + F + '/IN.md , ' + F + '/JOIN.md . The joiner answered:\n' + cut(rJoin, 2000),
  'Your scratch folder: ' + F + '/review-out . Look at walking distance, where the first review did not look: take in as few browser runs as possible (shot.js, phone viewport, switch on) the 18 door fronts from 4 m and from 10 m, the QFRONT corner from six standpoints, eight headings from the middle of the crossing, and two standpoints inside each of four rooms looking out. Look at reduced copies (at most 60). Compare with the photographs where one shows the same front (numbers in READ-TABLE.md; reduced copies; few).',
  'Findings, each with severity (high, medium, low), the standpoint and the picture: parts that float, lean, stick out of walls or cross windows and signs without being so in the photographs; glass that reads as an opening, an opening that reads as closed, anything that looks like a way in and is none; signs whose text is cut or covered; new errors the repair made; and whether her finding 2 is truly gone from every side.',
  'Paper: ' + F + '/REVIEW-OUT.md . Final answer: first line RESULT: <counts by severity>, then the findings, one line each, most severe first.',
].join('\n\n')
const revIn = [
  'TASK "review of doors, code and safety" (class for the browser queue: dense). You are the ONE independent review of this repair for walking, code and safety; there will be no second review. You change nothing in the checkout.',
  ORDER, REPRO, RULES,
  'The repaired tree: ' + S + '/wt/dense-fix2 (branch wt-dense-fix2; compare with git diff ' + PUB + '). Papers: ' + F + '/IN.md , ' + F + '/OUT.md , ' + F + '/JOIN.md . The joiner answered:\n' + cut(rJoin, 2000),
  'Your scratch folder: ' + F + '/review-in . Do: (1) read the whole diff of the js files and tools: errors, cases where the new outline rule lets him through a wall or glass, or keeps him out of a place that was free in the published version (pavements, the plaza, the mouths of the underground stairs), cost per frame of the new collision, behaviour when the data of the prototype fails or comes late, the compare button (prototype and published look) while he stands in a door or beside a pillar, phones (Safari, Chrome). (2) Attack the doors with your own test, written by you and not taken from the builder: 3,000 approaches from random free points 5 to 45 m away towards random doors and towards random points of the dressed fronts, walking and running, frame steps between 1/120 and 0.1 s: he is never stuck while a way along the front exists, never inside a wall, a pillar or a piece of furniture, never on a floor of the wrong height; he gets into every one of the 18 doors from every side from which the door can be seen. (3) The address aid &door=n: every number, bad numbers, without the switch (must do nothing). (4) Without the switch: nothing changed (files, sums, requests).',
  'Paper: ' + F + '/REVIEW-IN.md . Final answer: first line RESULT: <counts by severity>, then the findings, one line each, most severe first.',
].join('\n\n')
const revs = await parallel([
  () => agent(revOut, { label: 'review-outside', phase: 'Review' }),
  () => agent(revIn, { label: 'review-doors', phase: 'Review', model: 'opus' }),
])
const rvOut = revs[0], rvIn = revs[1]
if (!rvOut || !rvIn) return { stopped: 'review', join: cut(rJoin, 1500), reviewOutside: cut(rvOut, 1500), reviewDoors: cut(rvIn, 1500), cars: cut(rCars, 1500), cam: cut(rCam, 1500), note: 'a reviewer gave no answer: resume this run' }

phase('Repair')
const fix = [
  'TASK "repairs after the review" (class for the browser queue: dense). The ONE review of this repair is done; you repair what it found in the same tree, completely: there is no second review, the final verification follows you.',
  ORDER, RULES,
  'The tree: ' + S + '/wt/dense-fix2 (branch wt-dense-fix2; you work in it now, nobody else does). Papers: ' + F + '/IN.md , OUT.md , JOIN.md , REVIEW-OUT.md , REVIEW-IN.md . Your scratch folder: ' + F + '/fix (notes NOTES.md).',
  'The review of the outside look answered:\n' + cut(rvOut, 5000),
  'The review of doors, code and safety answered:\n' + cut(rvIn, 5000),
  'Repair every high and medium finding and every low one that is cheap; for a finding you do not repair write why. A repair of the look is checked with a picture from the standpoint of the finding (reduced; shot.js, several standpoints a run), a repair of walking with the test that showed it. Bake the data again after changes of its sources. Then run again: the extended door test on mid and low, the reviewer\'s own attack test (' + F + '/review-in), the check over the made geometry, looks open = walkable, the limits and the download as sent, nothing changed without the switch.',
  'Paper: ' + F + '/FIX.md (finding by finding: done, how, proof; or not done, why; figures after). Final answer as the rules say.',
].join('\n\n')
const rFix = await agent(fix, { label: 'repairs', phase: 'Repair', model: 'opus' })
if (!rFix) return { stopped: 'repair', join: cut(rJoin, 1500), reviewOutside: cut(rvOut, 2500), reviewDoors: cut(rvIn, 2500), cars: cut(rCars, 1500), cam: cut(rCam, 1500), note: 'the repair worker gave no answer: resume this run' }

phase('Verify')
const verify = [
  'TASK "final verification" (class for the browser queue: dense). You verify the repaired prototype before the coordinator publishes it; you repair nothing but plain slips (and say so). Your verdict decides.',
  ORDER, REPRO, RULES,
  'The tree: ' + S + '/wt/dense-fix2 (branch wt-dense-fix2). Papers: ' + F + '/IN.md , OUT.md , JOIN.md , REVIEW-OUT.md , REVIEW-IN.md , FIX.md . The repair worker answered:\n' + cut(rFix, 3000),
  'Your scratch folder: ' + F + '/verify . Verify with your own runs, not with the papers\' figures: (1) her way: from the arrival point of the crossing address towards STARBUCKS and towards every door of TSUTAYA with real key presses and with a touch drag on a phone viewport (the real-input tool on the local tree), then all 18 doors by the extended door test on mid and low with every frame step; (2) the 7,500 random walks and the reviewer\'s attack test; (3) her finding 2 gone: pictures of the QFRONT corner from the coordinator\'s standpoint and from the crossing; (4) looks open = walkable lists nothing; (5) the address aid &door=1..18; (6) limits with the switch on mid and on low and the download as sent, each against NUMBERS.md, every rise as a figure; (7) without the switch nothing changed: the five published files, behave.js sums at Shibuya and Tokyo, the requests of a start, and the phone suites controls, travel list, train, save (cd ' + S + '/rally/land2/suite && ROOT=<tree> VQ=v=12 node t_ctl.js mobile ; t_list.js mobile ; t_ride.js ; t_save.js); (8) every finding of the review: repaired or reasoned.',
  'Write the paper for the supervisor in plain Japanese: ' + F + '/HANDOVER-FIX2.md : for findings 1 and 2 what was wrong, what was done, how she checks it on the published version (the table of the 18 doors with &door=n and the plain addresses; which way to walk), the figures (door test, limits, download before and after, every rise), what is still open. And pictures for her (few, phone viewport, before and after): ' + F + '/final .',
  'Final answer: first line RESULT: RELEASE | RELEASE WITH REMARKS | DO NOT RELEASE, the commit to release, then at most 40 lines: what you ran with figures, what failed, what is open.',
].join('\n\n')
const rVer = await agent(verify, { label: 'verify', phase: 'Verify', model: 'opus' })

return { doors: cut(rIn, 1800), outside: cut(rOut, 1800), join: cut(rJoin, 1800), reviewOutside: cut(rvOut, 2500), reviewDoors: cut(rvIn, 2500), repairs: cut(rFix, 2000), verify: cut(rVer, 3500), cars: cut(rCars, 2500), cam: cut(rCam, 2500) }
