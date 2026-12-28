export const meta = {
  name: 'rally1-refix-arrive',
  description: 'Rally round 1: repair the eleven findings of the review of the landing-place and camera fix, and prove each repair with counts',
  phases: [
    { title: 'Fix', detail: 'one worker in the checkout of the first fix', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const WT = S + '/wt/rally-arrive'

const PROMPT = `
You continue a piece of work on "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone. A supervisor who plays the published game reported (round 1 of a rally of findings; the order: ${S}/rally/round1-order.md): 3. after fast travel to 恵比寿 and 祖師ヶ谷大蔵 the player stands in the middle of the carriageway; 4. right after returning to 東京駅 the camera is inside a building. Her condition: start time, hitches, memory and network must not get worse. A worker repaired both in the checkout ${WT} (branch wt-rally-arrive, commit e96e886; its log: .github/dev-notes/progress/rally1-arrive.md; its tools: .github/dev-tools/rally/; its scratch folder: ${S}/rally/arrive/). The one independent review of that change found eleven faults. You repair them. The order is explicit (fix and publish), so the "wait for a start signal" rule of CLAUDE.md is satisfied; you never push: the coordinator merges and publishes.

READ FIRST: ${S}/rally/RULES.md (the rules of this machine: one browser at a time under the lock, no push, no request to the outside world beyond the cache server, economy: the weekly allowance is almost used up); the worker's log; the review: ${S}/wf/rally1-review-arrive-result.json (eleven findings F1 to F11, each with the place in the code, the way it goes wrong and the smallest repair the reviewer sees, and a part "clean" with what was checked and found sound).

A TIMING MEASUREMENT IS RUNNING on this machine until the line "MEASURING DONE (arrive A/B finished)" appears at the end of ${S}/perffix/COORD.md (expected about 18:35 UTC; look with tail -3). Until then run NO node and NO browser at all: read and edit only. After that you are alone on the machine.

WORK in ${WT} (go on from e96e886; your scratch folder: ${S}/rally/arrive2/). Commit after every finding that is repaired: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <plain words>". Continue the log .github/dev-notes/progress/rally1-arrive.md with a part "After the review": per finding what you changed, how you checked it, the numbers. The address query stays ?v=9.

WHAT TO DO, in this order (the coordinator has read the review and takes all eleven as valid unless you can show from the code that one is wrong: then say so with the reason instead of changing code):
1. F3 (landing on the wrong side of the railway or in a walled garden: 千駄ケ谷, 浜松町). A square or other pedestrian area counts only if it belongs to the street space at the station: a pavement or carriageway within about 25 m of the spot; and a spot from which the straight line to the station's point crosses the station's surface tracks gets a large detour, so that a spot on the station's own side wins whenever there is one. Then run the worker's count over all 650 stations again and add three columns: distance from the spot to the nearest carriageway, whether tracks lie between spot and station point, distance to the spot the published rule gave. Look at every station where the nearest carriageway is farther than 40 m or the spot moved more than 60 m from the published one or changed the side of the tracks: each is either right for a reason you can name, or repaired. 千駄ケ谷 must stand in front of its station building again; 浜松町 not in or beside the garden.
   With it F9 (carry the median test of the old rule over, so that no traffic island or strip between two carriageways is chosen) and F10 (in the last round go on with the next candidate instead of giving up; the fallback for stations must not stand inside a carriageway either: outside the edge). Also check two things the coordinator saw in the worker's pictures: at 神田 the player seems to stand on the kerb line with a yellow line under his feet, and at 渋谷 (the travel list's 渋谷駅, 桜丘町) on a dark surface beside a white edge line: what are these surfaces, and is he at least 1 m inside the pavement where the pavement is wide enough? List the stations where he stands less than 0.8 m from a carriageway edge.
2. The hitches: F1 (a cell built again near the player has all its faces collected in one go), F6 (collecting is bounded by a count of triangles, not by time, does not take turns with the other background work, and starts for all cells at the moment the screen opens), F8 (the triangle table of a model tile is built whole in one frame), F11 (zooming out gathers again in every frame), and with them F5 (after an arrival the structures of cells farther than 24 m that reach over the player are not in the list yet). The rule to reach: no single piece of this work lasts longer than 2 ms on this machine (the supervisor's phone is taken as four times slower), it takes turns with the other background work of the frame, the faces the camera needs around the player are ready when the screen opens (work them while the screen is dark, nearest first, by the real reach of each cell's structures, not by the cell's rectangle), and while a cell is built again the camera keeps using the old faces until the new ones are ready. Measure, after the timing measurement has ended: the longest task and the count of tasks over 50 ms on the main thread with the CPU slowed four times (the tools of the last gate show how: .github/dev-tools/perf/sess.js, arrive.js with --cpu 4, lib.js) in the first 10 s after arriving at 東京駅, 渋谷 (桜丘側), 恵比寿 and 有楽町, and during 60 s of walking across cell borders at 東京駅 and 渋谷, three runs each, in the reference tree (${S}/rally/ref), at e96e886 and in your tree: yours must not be worse than the reference tree beyond what its own runs differ by.
3. The trembling: F2 (the boom saws back and forth while the camera is lifted over rising ground under something overhead) and F7 (no hysteresis on the way in: under rows of beams and canopies the view pumps and flips into the player's own eyes and back). Measure with the worker's camera tool while walking and standing: changes of direction of the boom per minute, jumps of more than 0.3 m between two frames, switches into his own eyes and back, at 恵比寿, 上野, 東京駅 under the tracks, 有楽町, 渋谷 (桜丘側高架下) and a place with a bank behind the player and a canopy overhead (find one for F2), in the reference tree, at e96e886 and in your tree. Target: not more changes of direction than the reference tree (the worker counted 26 there and 47 after its change at 恵比寿), no sawing while standing still, and the counts of the first fix for "something between the player and the camera" must hold (3 of 6,912 standing, 4 of 7,680 walking: your result may differ by a few; say it).
4. F4 (platform roofs that are not drawn still stop the camera; the same index array is reordered in place while it is being read).
5. From the worker's own open list, if small and safe: the camera going into a map house when the player walks on a raised footway through its outline; landmark models (日本橋) not tested by the camera. If not small, leave them and say so.
6. The game's controls suite fails one check of 19 only because the first start moved about 10 m and the suite's fixed walk now ends at a house wall (the reviewer confirmed this from the code): adapt the suite so that it tests the controls from the new start as strictly as before (say what you changed).

BEFORE YOU FINISH: every js file parses (node --check); node .github/dev-tools/perf/hints.mjs passes; the game's own phone-size suites (controls, travel list, map travel, train, save, failing data) pass on your LAST commit; behave.js at 東京駅 and 渋谷 (walking sums equal to the reference tree); the worker's camera counts and the 650-station count on your last commit; pictures of the arrivals at 恵比寿, 祖師ヶ谷大蔵, 千駄ケ谷, 浜松町, 神田, 渋谷 and 東京駅 (after returning) in your tree, looked at by yourself.

YOUR ANSWER: commit = your last commit. report = per finding F1 to F11 and per extra point: repaired / shown wrong / left, with the change (file, function) and the numbers before and after. how_to_check = short plain steps for the supervisor on a phone (place by its name in the travel list, what to do, what to look at) for finding 3 and finding 4, replacing the first worker's list where your changes altered it. open = what is not done or doubtful, exactly. finished = true only if everything above is done and checked on your last commit. Aim at about two and a half hours; if time runs short stop at a committed state and say exactly what is missing (order of importance: 1, 2, 3, then the rest).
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

return await agent(PROMPT, { label: 'refix-arrive', phase: 'Fix', schema: DONE, model: 'opus' })
