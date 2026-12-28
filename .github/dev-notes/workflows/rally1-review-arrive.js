export const meta = {
  name: 'rally1-review-arrive',
  description: 'Rally round 1: the one independent review of the fix for the landing place after fast travel and for the camera inside buildings (reading only, no node, no browser)',
  phases: [
    { title: 'Review', detail: 'one reader, reading only', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const WT = S + '/wt/rally-arrive'

const PROMPT = `
You are the one independent reviewer of a change to "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone. You READ ONLY: no edits, no commits, and NO node and NO browser at all (a timing measurement is running on this machine; any process of yours would spoil it). Use git and the file tools.

THE CHANGE: a supervisor who plays the published game on a phone reported (her words, round 1 of a rally of findings; the whole order: ${S}/rally/round1-order.md):
  3. 出現位置: 恵比寿・祖師ヶ谷大蔵でファストトラベル到着時に車道中央に立ちます。歩道・駅前広場の点へ寄せてください。
  4. カメラ衝突: 東京駅へ戻った直後にカメラが建物にめり込みます。建物が間に入ったらカメラを手前に引く回避を入れてください。
Her condition: start time, hitches, memory and network must not get worse. A worker repaired both in the checkout ${WT} (branch wt-rally-arrive, commit e96e886; base ff75e45, which has the game files of the published version). The diff to review:
  git -C ${WT} diff ff75e45 e96e886 -- js README.md      (js/ui.js +113, js/main.js, js/world.js +125, js/camera.js +138, README.md +2)
The worker's log with its reasons, counts and open points: ${WT}/.github/dev-notes/progress/rally1-arrive.md. Its tools: ${WT}/.github/dev-tools/rally/. Read the code around the changed parts as far as you need to judge them (js/ui.js arrival code and how it waits before it searches, js/world.js _arrived / _ready / nearestWalkable and the look-up squares, js/camera.js FollowCamera, js/plateau.js for the real building models, js/trainride.js for getting off a train).

WHAT I WANT FROM YOU: the faults that would let this change harm a player on a phone, each with the place in the code and the concrete way it goes wrong. Look in particular at:
A. The landing rule (js/ui.js _stationSpotSteps and its callers in ui.js and main.js)
   - Is the result the same on every start and device: does it depend only on map data the arrival gate has waited for, or on anything that may arrive later (cells farther out, the real building models, elevation, structure files)? The worker says the search is "worked off in pieces": what can change between two pieces, and can the player see himself moved after the screen has opened?
   - Is every refused kind really refused (carriageway, track bed, crossing, stairs, platforms, water, inside walls and houses, under or on bridges and decks)? Can it choose a spot enclosed by walls or fences, on a traffic island, on the far side of a railway or an expressway from the station, on private ground behind houses, on a deck above the street or in an underpass?
   - The fallbacks: no cell data yet, no candidate within reach, a station far from any street (the worker lists 7 stations more than 80 m away: 新宿 93 m, 品川 109 m ...): is "the old rule" really reached, and can the old fault (0.9 m inside a carriageway edge) still come out of it?
   - Cost: the worker measured a median of 17 ms and 90 % under 44 ms on a desktop machine, and one single search of 1,984 ms it did not look into. Find what can make a search that long (how many candidates, how many collision questions each) and whether a bound is missing. On a phone four times slower, is any single piece above 50 ms?
   - Getting off a train, the first start, a start with a saved place, a tap on the map, a landmark: which rule does each get now, and is that what the order asks (map taps and saved places keep the chosen point)?
B. The camera (js/camera.js class Faces, _clear and the five lines; js/world.js _keepFaces, shuts, hangs)
   - Correctness of the tests: faces missed (thin walls, faces seen edge-on, faces that begin above the ground, the ground itself on slopes), false hits (the floor the player stands on, railings he touches, the deck above his head when he is under it, glass), and the first picture after an arrival (is the avoidance applied before the first frame is drawn, with the faces of that place already collected?).
   - Motion: can the distance jump or tremble (the worker counted more changes of direction while walking under roofs: 26 to 47 in 64 s at 恵比寿)? Is there hysteresis and easing in both directions; what happens when the nearest hit alternates between two faces; when the player stands with his back to a wall; when the view goes to his own eyes and back?
   - Cost and hitches: the per-frame work (allocations, loops over faces, square look-ups), and above all the collecting of faces for a new cell on the main thread (the worker: 1 to 20 ms warm, up to about 110 ms cold, split over frames, longest piece 13 ms on a desktop): on a phone four times slower this is a hitch. Is the splitting sound (what if the player needs the faces before the pieces are done), can pieces exceed their budget, is anything recomputed when a cell is built again or the ground is replaced, and is everything released when a cell goes (leaks, growth over a long walk or many travels)?
   - Late data: real models arriving after the camera has settled, the ground replaced when elevation arrives late, structure files late or missing, cells dropped behind the player.
C. Anything else in the diff that changes what the player sees or touches by accident (the worker reports the game's controls test at 18 of 19 because the first start moved about 10 m and the test's walk now ends at a house wall: is that explanation sound from the code?), and the two README lines (are they true?).

RULES FOR FINDINGS: report only what you can show from the code (file, line, the concrete sequence that goes wrong and what the player would notice). No style remarks, no wishes for more tests, no guesses without a mechanism. Rank by harm to the player. At most twelve. For each say how sure you are (certain / likely / possible) and, in one sentence, the smallest repair you see. If a part is clean, say so in "clean" with what you checked. Aim at 40 minutes.
`

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          where: { type: 'string' },
          how_it_goes_wrong: { type: 'string' },
          player_notices: { type: 'string' },
          sure: { type: 'string', enum: ['certain', 'likely', 'possible'] },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          smallest_repair: { type: 'string' },
        },
        required: ['id', 'title', 'where', 'how_it_goes_wrong', 'sure', 'severity'],
      },
    },
    clean: { type: 'string' },
  },
  required: ['findings'],
}

return await agent(PROMPT, { label: 'review-arrive', phase: 'Review', schema: FINDINGS, model: 'opus' })
