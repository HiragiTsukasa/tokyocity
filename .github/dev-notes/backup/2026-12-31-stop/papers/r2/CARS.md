# 車が横断歩道の上に停まる件（指摘3）

**回答（2文）**
公開版（v=12）では、停止位置が停止線と合っておらず、横断歩道の先が詰まっていても進入する作りのため、ご覧になった「緑のトラックが白線の上に停まる」状態は実際に起こり、信号・交通の仕様として意図したものではなく誤りです。
修正版では、車は停止線（線がない所は横断歩道）の手前で停まり、先に自分の入る空きがなければ横断歩道に入らないようにし、スクランブル交差点で歩行者が青の間に車が白線上に停まる時間は10分あたり約218秒から0秒になりました（まだ公開していません）。

## English notes for the coordinator
Checkout S/wt/rally-r2-cars, branch wt-rally-r2-cars, commit 1d8f298 (from 7736756). Game code: js/traffic.js only (the five files with hook lines are untouched). Not pushed, v=12 unchanged. No browser was used.
Tool: .github/dev-tools/rally/roads/stand.mjs (node only). 18 cars, 600 s of game time x 3 seeds (11,12,13) = 1,800 s per place and tree; crossings within 200 m; the player stands beside the road. A car "stands" when slower than 0.3 m/s with its body (15 cm less on every side) over the striped area. Published stripes are worked out by the rule of its js/props.js.

### Car-seconds on stripes in 1,800 s (divide by 3 for 600 s)
Phases of the crossing: walk = green for walkers, blink, stop = red for walkers, dark = no signal there.
| place | phase | published (ref12) | candidate (7736756) | repaired (1d8f298) |
|---|---|---|---|---|
| scramble | walk / blink / stop | 652.5 / 222 / 630.2 | 64.5 / 16.1 / 104.5 | **0 / 0 / 9.4** |
| of it trucks | walk / blink / stop | 240.2 / 74 / 233.2 | 31.8 / 8.5 / 34 | 0 / 0 / 0.8 |
| Tokyo station front | walk / blink / stop / dark | 0 / 0 / 0 / 41.6 | 0 / 0 / 0.7 / 0 | 0 / 0 / 10.0 / 0 |
| Ebisu | walk / blink / stop / dark | 1.5 / 0 / 16.8 / 1.0 | 132.2 / 46.9 / 118.8 / 0 | **1.8 / 0 / 9.9 / 0.3** |
| Soshigaya-Okura (no signals) | dark | 1.2 | 5.8 | 5.8 |
| Ginza 4-chome | walk / blink / stop | 6.9 / 0 / 0.5 | 45.5 / 24.8 / 71.8 | **0 / 0 / 13.6** |

### By cause (all phases together, car-seconds in 1,800 s)
| place | cause | published | candidate | repaired |
|---|---|---|---|---|
| scramble | at red, front beyond the line | 1,406.5 | 92.4 | 0 |
| | tail of a queue | 75.2 | 84.7 | 4.4 |
| | waits for a car on another way (turning) / not told apart | 11.1 / 11.8 | 6.3 / 1.7 | 4.2 / 0.8 |
| Tokyo | queue / other way / rest | 8.5 / 32.9 / 0.1 | 0 / 0.6 / 0.1 | 1.3 / 6.4 / 2.2 |
| Ebisu | at red beyond the line | 6.2 | 131.8 | 0 |
| | at red on a crossing that has no line (short piece between two junctions) | 0 | 132.1 | 0 |
| | queue / other way / rest | 4.3 / 7.3 / 1.5 | 27.3 / 3.9 / 2.8 | 5.7 / 4.7 / 1.5 |
| Soshigaya-Okura | queue / other way / rest | 0.2 / 0.4 / 0.6 | 0.5 / 4.5 / 0.8 | 0.5 / 4.9 / 0.3 |
| Ginza | at red beyond the line / no line | 0 / 0 | 17.2 / 117.5 | 0 / 0 |
| | queue / other way / rest | 5.3 / 1.8 / 0.3 | 2.5 / 3.2 / 1.7 | 7.7 / 4.6 / 1.4 |

- Cars that turn never wait for walkers, in any of the three trees (no such rule exists): 0 s for that cause.
- "A street cut before the junction" is the reason behind most of the candidate's "at red beyond the line" (the car saw the line only when it was already over it) and behind all its passes on red; it is not told apart as seconds.

### Passes over the line on red (more than 1.5 s after the green ended, 1,800 s)
| place | published | candidate | repaired |
|---|---|---|---|
| scramble | 194 | 134 | **0** |
| Ebisu | 39 | 17 | 8 *, and 57 "cleared" |
| Ginza | 41 | 0 | 0, and 2 "cleared" |
| scramble, cars.mjs, 240 s (the open point of STAGE-B, 18 to 19 times) | - | 18 | **0** |
\* 7 of the 8 stop up to 0.6 m over the line in a bend, before the stripes; 1 turns off just before the line. "Cleared": it had passed the first light of the same divided crossroads (often turning in from the side street on green) and does not wait again between the two halves, as real traffic does; or it stood on a crossing when the light changed and leaves it.

### Other seeds and places (seeds 21-23, 1,800 s), seconds while walkers have green, candidate -> repaired
scramble 85.5 -> 0, Ebisu 135.7 -> 9.3, Ginza 26.2 -> 0, Shimbashi 40.8 -> 0, Harumi 0 -> 0, Fuchu 47 -> 0, Shinjuku 0 -> 0. Late passes: scramble 125 -> 0, Shimbashi 23 -> 0, Fuchu 9 -> 0, Shinjuku 4 -> 0, Ebisu 22 -> 3, Harumi 38 -> 3 (these 3 drive on the other carriageway beside it; counted wrongly).

## What was changed (js/traffic.js)
1. Crossings and stop lines are known for every piece of street they lie on, also over a cut and up to 40 m beyond the end of the piece.
2. The front stops 0.6 m before the painted line. A car already over the line no longer brakes on the stripes (before: up to 2.5 m beyond the line it still did).
3. A car goes over a crossing only if there is room for it behind the crossing, reckoned to where the car before it will come to rest; it waits at the line, not in the middle of the junction. Where two near lights are never green together it goes on after 45 s (else it would wait for ever).
4. The light is asked by the direction of the street, not of the car (in a bend a car could read the other street's light).
5. A car sees the one before it round a bend and over short pieces (before, it drove into it there). This changes the braking in bends, too.

## Cost
- Frame, node: update of all cars, alternating runs of the two trees on the busy machine: scramble 0.041 -> 0.054 ms, Ebisu 0.042 -> 0.049 ms, Tokyo about equal (0.039 / 0.040; one run less). With walkers and cells coming and going (median): 0.070 -> 0.073 ms. So +0.00 to +0.013 ms a frame.
- A cell that arrives: 0.25 -> 0.26 ms. No draw call, no triangle. js/traffic.js as sent +2.7 kB (47.4 -> 50.1 kB). It is not part of the prototype's 100 kB.
- Traffic: mean speed scramble 4.13 -> 4.03 m/s, Ebisu 4.55 -> 4.60, Ginza 5.01 -> 5.16, Tokyo 6.40 -> 5.95. No car stood longer than 90 s.
- 300 s with cells taken away and put back every 20 steps: no broken number. hints.mjs ok (42, v=12).
- Walkers at the scramble (walkers.mjs, 4 min): on the carriageway 32 -> 11 of 15,800 samples; their code is unchanged, only chance differs.

## Open
- Ebisu, crossing at world -5028,3810: a car that turns into the 3.3 m wide side street meets one that waits to come out, and stands on the stripes until that one has green: about 7 to 9 s, once in about 1,800 s. Two cars cannot pass there; not repaired.
- Still short stands while walkers have red (3 to 13 s in 1,800 s at the five places, up to 39 s elsewhere): mostly a turning car that lets another one pass.
- Crossings without signals: cars do not stop for walkers (as before).
- A car or the player in the middle of the road can still hold a car on the stripes: this was not measured (the player stood beside the road).
- Not looked at in a browser; the release gate should watch the scramble for one or two minutes. Not joined with other work of this round (only js/traffic.js can clash).
Raw outputs: S/rally/r2/cars/{ref12,r13,r2,v_13,v_r2}.out ; notes NOTES.md there.
