export const meta = {
  name: 'rally1-land-finish',
  description: 'Rally round 1, finding 3: finish the proof of the landing-place repair that stopped at the usage limit, so that it can be released',
  phases: [
    { title: 'Finish', detail: 'one worker completes the checks on the existing commit and writes the log', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'

const PROMPT = `
You finish a job whose worker was cut off by a usage limit just before its end. "Tokyo Walk" is a static no-build browser game (three.js r160, ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone. The published version is the tree ${S}/rally/ref (commit 33ae870; never edit it; do not request the public site).

THE ORDER. A supervisor who plays the published game on a phone sent findings (${S}/rally/round1-order.md). Number 3, in her words: 「出現位置: 恵比寿・祖師ヶ谷大蔵でファストトラベル到着時に車道中央に立ちます。歩道・駅前広場の点へ寄せてください。」 Her condition: start time, hitches, memory and network must not get worse than the published version. The order is explicit (fix and publish); you never push: the coordinator merges and publishes.

WHAT EXISTS
- The cause (found by a first worker, log ${S}/wt/rally-arrive/.github/dev-notes/progress/rally1-arrive.md): js/ui.js _streetSpotSteps offers, for a street without a pavement, a place 0.9 m INSIDE the carriageway edge; 139 of 650 stations arrive on a carriageway. A review of the first repair (${S}/wf/rally1-review-arrive-result.json: F3, F9, F10 concern the landing rule) led to the decision to change as little as possible.
- The repair you finish: checkout ${S}/wt/rally-land, branch wt-rally-land, last commit b2682d9 (three commits on top of 3b1311b, which has the published game files): js/ui.js (+218), .github/dev-tools/rally/spots.mjs and land.js, README.md (+1). The working tree is clean. The worker's scratch folder ${S}/rally/land/ holds its scripts and the logs of what it had already run on or near that commit: spots0.txt / spots1.txt (all 650 stations before and after), a_* / c_* / d_* / p1_* / t_* logs (arrivals and timings in the published tree "ref" and in its own "me"), bh_* (behave.js), su_ctl / su_list / su_map / su_ride / su_save / su_fail_* (the game's suites: controls 19 of 19, travel list 23 of 23, train 24, save 24; MAP TRAVEL showed 77 PASS and 1 FAIL; the failing-data suite was still running), pic/ (pictures), prof* (profiles). It wrote no log file and no answer. Use your own scratch folder ${S}/rally/land2/ for anything new; you may read the old folder.
- THE RULE THE REPAIR MUST MEET (the coordinator's decision):
  R1. No arrival at a station (travel list, getting off a train) stands on a carriageway, a track bed, a crossing, an island or strip between two carriageways, stairs, a platform, water, inside a house or wall, or under or on a bridge or deck.
  R2. Where the place the published rule gives is acceptable by R1, the player arrives exactly there, as today (same place, same heading rule). Only the stations whose published place is not acceptable move.
  R3. A station that must move gets the nearest acceptable place to its PUBLISHED place (「寄せてください」): the middle of a pavement (at least 1 m from the carriageway edge where the pavement is wide enough), a square or pedestrian area that belongs to the street space, a footway, or, beside a street without a pavement, the ground at least 0.9 m outside its edge. No track on the ground between the published place and the new one. Only if nothing is found within about 40 m: a search around the station's point that refuses spots far from any street or behind the tracks; the last fallback never stands inside a carriageway.
  R4. The result depends only on data the arrival waits for anyway (the same on every start and device).
  R5. The search stays in pieces under the dark screen and is bounded; testing the published place costs next to nothing.
  js/main.js stays as published (the first start at 東京駅 does not move). Map taps, landmarks, saved places and addresses with ?lat= and ?lon= keep the published rule.

YOUR JOB (about 60 minutes). Read ${S}/rally/RULES.md first (one browser at a time under the lock; no request to the outside world; no push).
1. Read the three commits (git -C ${S}/wt/rally-land log -p 3b1311b..b2682d9 -- js/ui.js) and judge the code against R1 to R5 yourself. If you find a fault, repair it (commit: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <plain words>") and say so; then everything below runs on your last commit.
2. Decide from the old logs what is already proven for the last commit and what must be run again (anything run before b2682d9 on a file that changed afterwards counts as not run). Then complete this list, on the LAST commit:
   a. All 650 stations without a browser (spots.mjs): published rule against the repair: how many stand on a carriageway (139 before; target 0), how many keep exactly the published place, how many move and how far (median, 90 %, farthest), the kind of each new place, how many needed the wider search or the last fallback, how many have a track between old and new place (target 0), stations closer than 0.8 m to a carriageway edge afterwards (list with reason), search time (median, 90 %, longest; explain anything over 200 ms). Every station that moves more than 30 m: a reason you can name, or repair it.
   b. In a browser at phone size, in the published tree and in the repair: 恵比寿駅, 祖師ヶ谷大蔵駅, 吉祥寺駅, 神田駅 now on pavement, square or beside the street; 千駄ケ谷駅, 浜松町駅, 東京駅, 渋谷駅, 新宿駅 and two more that do not move: identical coordinates and heading in both trees; low and mid quality give the same result; getting off a train at one station that moved. A picture of each arrival in both trees, looked at by yourself (what is under his feet).
   c. The game's suites on the last commit: controls 19 of 19, travel list 23, map travel 81 (find out exactly which check failed in su_map.log, whether the PUBLISHED tree fails it too when run the same way, and whether the repair can be its cause: the repair must not touch map taps), train 24, save 24, failing data 41 (how to run them: ${S}/wt/rally-land/.github/dev-notes/progress/perf-gate.md and the old folder's suite/ and q*.sh scripts).
   d. .github/dev-tools/perf/behave.js at 東京駅 and 渋谷: walking sums and camera sums equal to the published tree's.
   e. Cost: time from choosing a station in the travel list until he can walk at 恵比寿駅 and 祖師ヶ谷大蔵駅 with the CPU slowed four times, three alternating pairs published against repair (the old t_ref_* / t_me_* logs show the form): not slower beyond the spread; longest main-thread task of the arrival not longer.
   f. Every js file parses (node --check); node .github/dev-tools/perf/hints.mjs passes; the address query is ?v=9 everywhere.
   g. README.md: the one line about arrivals is true.
3. Write the log ${S}/wt/rally-land/.github/dev-notes/progress/rally1-land.md (plain English: cause, the rule as built with function names, every number of point 2, what is open) and commit it.

YOUR ANSWER: commit = your last commit (full hash). report = the rule as built (function names), the numbers of 2a, the browser results, the suites (with the map-travel failure explained), the cost. how_to_check = short plain steps for the supervisor on a phone (station by its name in the travel list, what to do, what she must see): 恵比寿 and 祖師ヶ谷大蔵 first, then two or three more. open = what is not done or doubtful, exactly. finished = true only if everything is done and checked on your last commit.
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

return await agent(PROMPT, { label: 'land-finish', phase: 'Finish', schema: DONE, model: 'opus' })
