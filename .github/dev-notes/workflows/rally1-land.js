export const meta = {
  name: 'rally1-land',
  description: 'Rally round 1, finding 3 alone: a release candidate in which arrivals at stations no longer stand on the carriageway, on top of the published game files and without the camera change',
  phases: [
    { title: 'Fix', detail: 'one worker in a new checkout from the published version', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'

const PROMPT = `
You finish one repair of "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone. The published version is at https://laxiel.com/tokyo-walk/ (do not request it; its files are the tree ${S}/rally/ref, commit 33ae870).

THE ORDER. A supervisor who plays the published game on a phone sent findings (the whole order: ${S}/rally/round1-order.md). Yours is number 3, in her words: 「出現位置: 恵比寿・祖師ヶ谷大蔵でファストトラベル到着時に車道中央に立ちます。歩道・駅前広場の点へ寄せてください。」 Her condition for everything: start time, hitches, memory and network must not get worse than the published version. The order is explicit (fix and publish), so the "wait for a start signal" rule of CLAUDE.md is satisfied; you never push: the coordinator merges and publishes.

WHAT EXISTS ALREADY
- A first worker repaired findings 3 and 4 (4 = the camera inside buildings) together: checkout ${S}/wt/rally-arrive, commit e96e886; its log .github/dev-notes/progress/rally1-arrive.md there (cause, counts over all 650 stations, tools in .github/dev-tools/rally/: spots.mjs counts the arrival places of all stations without a browser, land.js arrives in a browser), its scratch folder ${S}/rally/arrive/ (spots_new.txt and others). Cause of finding 3 as it found it: js/ui.js _streetSpotSteps offers, for a street without a pavement, a place 0.9 m INSIDE the carriageway edge, and knows no squares; 139 of 650 stations arrive on a carriageway.
- The one independent review of that change: ${S}/wf/rally1-review-arrive-result.json. For the landing rule: F3 (the new rule ignores the side of the railway and how far the nearest street is: 千駄ケ谷 lands behind the tracks 86 m from any street, 浜松町 beside a garden), F9 (traffic islands and strips between two carriageways are no longer refused), F10 (one steep best candidate ends the search; the fallback is the old rule, 0.9 m inside a carriageway). Its part "clean" says what was checked and found sound (the search is deterministic, the refused kinds are refused, the screen stays dark until he is placed).
- A fixer that was stopped after ten minutes left untested edits: commit a26ecca (branch wt-rally-arrive-fixwip in the same repository). Its js/ui.js part (git diff e96e886 a26ecca -- js/ui.js) holds repairs for F3 (tracks crossed between the station point and the spot, a penalty for a spot far from any street), F9 (strip between two carriageways) and F10 (next candidate instead of giving up; the fallback stands outside the edge). Use it as material, not as truth: nothing of it has run.
- Measured by the coordinator (published tree against e96e886, phone emulation): the camera part makes the start at 新宿駅西口 1 to 2 s slower, and at 東京駅 the first start moved about 10 m, which loads four more building files (+0.95 MB). Therefore THE CAMERA PART IS NOT RELEASED NOW (it is reworked later by somebody else), and finding 3 is released alone. That is your job.

YOUR JOB: a release candidate that contains ONLY the repair of finding 3, on top of the published game files.
- Make the checkout: git -C /home/user/tokyocity worktree add -b wt-rally-land ${S}/wt/rally-land 3b1311b   (3b1311b = the published game files plus notes). Work only there; your scratch folder is ${S}/rally/land/ (make it). Take what you need from e96e886 and a26ecca (git show / git checkout <commit> -- <path>), but the result must run with the PUBLISHED js/world.js, js/camera.js and every other published file: no call into anything that only the camera change added (faceSteps, readySteps, shuts, hangs ...). Expect to change js/ui.js only. js/main.js stays as published: the first start at 東京駅 already stands on the station square, and it must stay exactly where it is (place and heading), so that the first picture, the files loaded and the game's controls test do not change.
- THE RULE TO REACH (the coordinator's decision after the review: change as little as possible, repair what is wrong):
  R1. No arrival at a station (travel list, getting off a train) stands on a carriageway, a track bed, a crossing, an island or strip between two carriageways, stairs, a platform, water, inside a house or wall, or under or on a bridge or deck.
  R2. Where the place the published rule gives is acceptable by R1, the player arrives exactly there, as today (same place, same heading rule). Only the stations whose published place is not acceptable move. (Expect about 139 of 650 to move; say the exact numbers.)
  R3. A station that must move gets the nearest acceptable place to its PUBLISHED place (she asked to move him over to the pavement or square: 「寄せてください」), not to the station's point: the middle of a pavement (at least 1 m from the carriageway edge where the pavement is wide enough), a square or other pedestrian area that belongs to the street space (a pavement or carriageway within about 25 m), a footway, or, beside a street without a pavement, the ground at least 0.9 m outside its edge. No track on the ground may lie between the published place and the new one. Only if nothing is found within about 40 m of the published place: the search around the station's point with the repairs of F3, F9 and F10; and the last fallback never stands inside a carriageway.
  R4. The result depends only on data the arrival waits for anyway, so it is the same on every start and device (keep the waiting and asking-again of the published code and of the first worker's code; the review found that part sound).
  R5. The search stays in pieces under the dark screen as now and is bounded (a cap on candidates). The acceptability test of the published place must cost next to nothing, because it runs at every arrival.
- Maps taps, landmarks, saved places and addresses with ?lat= and ?lon= keep the published rule unchanged (the order names stations).

A TIMING MEASUREMENT IS RUNNING on this machine until a line containing "MEASURING DONE (arrive A/B finished)" stands at the end of ${S}/perffix/COORD.md (expected about 18:30 UTC; look with: tail -3 ${S}/perffix/COORD.md). Until then run NO node and NO browser at all: read and edit only. After that you are alone on the machine. Read ${S}/rally/RULES.md first (one browser at a time under the lock, no push, no request to the outside world beyond the local cache server, economy: the weekly allowance is almost used up, so no exploration beyond this job).

PROVE IT (all on your LAST commit; numbers into the log .github/dev-notes/progress/rally1-land.md in your checkout, in plain English):
1. All 650 stations without a browser (bring spots.mjs over and extend it): for the published rule and yours: how many stand on a carriageway (139 before, 0 after is the target), how many keep exactly the published place, how many move and by how much (median, 90 %, farthest), the kind of each new place (pavement, square, footway, beside a street), how many needed the search around the station's point or the last fallback, how many have a track between the published and the new place (target 0), the stations closer than 0.8 m to a carriageway edge after your change (list them with the reason), the search time (median, 90 %, longest; explain anything over 200 ms). List every station that moves more than 30 m with a reason you can name, or repair it.
2. In a browser at phone size (the game's own travel suite shows how to drive the travel list), in the published tree and in yours: 恵比寿駅, 祖師ヶ谷大蔵駅, 吉祥寺駅, 神田駅 (they stood on the road) now on pavement or square; 千駄ケ谷駅, 浜松町駅, 東京駅, 渋谷駅, 新宿駅 and two more that do not move: the same coordinates and heading as in the published tree; twice each (low and mid quality) with the same result. Getting off a train at one station that moved. A picture of each arrival in both trees, looked at by yourself (pavement or square under his feet, not a kerb line, not a road marking).
3. The game's own phone-size suites on your last commit: controls 19 of 19, travel list 23, map travel 81, train 24, save 24, failing data 41 (the last gate's log .github/dev-notes/progress/perf-gate.md names them and how to run them). .github/dev-tools/perf/behave.js at 東京駅 and 渋谷: the walking sums AND the camera sums must equal the published tree's, because nothing changes there.
4. Cost: the time from choosing a station in the travel list until he can walk, at 恵比寿駅 and 祖師ヶ谷大蔵駅, CPU slowed four times (.github/dev-tools/perf/arrive.js and sess.js show how), three alternating pairs published tree against yours: not slower beyond what the runs of one tree differ by; the longest main-thread task of the arrival not longer.
5. Every js file parses (node --check); node .github/dev-tools/perf/hints.mjs passes; the address query stays ?v=9 everywhere (the coordinator raises it at the release).
6. README.md: one or two true lines about where the player arrives at a station (the first worker's lines are a model; do not describe the camera change).

Commit as you go: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <plain words>". No model names, no personal data in anything committed.

YOUR ANSWER: commit = your last commit (full hash). report = what the rule is now (function names), the counts of point 1, the browser results, the suites, the cost. how_to_check = short plain steps for the supervisor on a phone (station by its name in the travel list, what to do, what she must see), for 恵比寿 and 祖師ヶ谷大蔵 first, then two or three more. open = what is not done or doubtful, exactly. finished = true only if everything above is done and checked on your last commit. Aim at about 80 minutes; if time runs short, stop at a committed state and say exactly what is missing.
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

return await agent(PROMPT, { label: 'land', phase: 'Fix', schema: DONE, model: 'opus' })
