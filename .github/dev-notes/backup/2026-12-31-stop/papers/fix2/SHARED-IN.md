# SHARED-IN: the doors and the walkable stretches of the ground floor (from the worker "doors")

Made by a node tool from the branch wt-dense-fix2-in; positions are world metres (x, z) as in window.__tw.player.pos; outward = direction from the shop to the street.
Rule kept in this branch: what is walkable is exactly the table of doors, nothing else. Everything between the doors stops people, glass included. If the outside worker moves, widens or narrows an opening, the `doors` of units-shibuya.json have to follow (and the other way round), then run `fronts.mjs` (see IN.md).

## The 18 doors (number = address query `&door=`)

| no. | room | door | shop | middle x, z | width | height | outward x, z | leaf |
|---|---|---|---|---|---|---|---|---|
| 1 | 1314-1 | 1 | Lululemon | -5994.65, 2347.45 | 2.40 | 2.55 | -0.979, -0.206 | automatic leaf |
| 2 | 1314-2 | 1 | MAGNET | -6000.31, 2374.37 | 2.00 | 2.58 | -0.979, -0.206 | automatic leaf |
| 3 | 1314-3 | 1 | Pop Mart | -5996.69, 2395.07 | 1.60 | 2.37 | -0.700, 0.714 | open (no leaf) |
| 4 | 1314-4 | 1 | 銀座コージーコーナー | -5988.18, 2397.04 | 5.00 | 2.60 | -0.092, 0.996 | open (no leaf) |
| 5 | 1695-1 | 1 | マツモトキヨシ | -6093.71, 2386.04 | 3.60 | 2.50 | 0.112, 0.994 | open (no leaf) |
| 6 | 1695-2 | 1 | 西村フルーツパーラー | -6086.20, 2385.20 | 1.80 | 2.47 | 0.112, 0.994 | automatic leaf |
| 7 | 1695-3 | 1 | もんじゃ | -6074.83, 2383.92 | 1.40 | 2.24 | 0.112, 0.994 | swing leaf |
| 8 | 1695-4 | 1 | 三千里薬品 | -6071.40, 2383.53 | 2.70 | 2.52 | 0.112, 0.994 | open (no leaf) |
| 9 | 1695-5 | 1 | 大盛堂書店 | -6064.38, 2379.69 | 2.40 | 2.28 | 0.978, 0.211 | open (no leaf) |
| 10 | 2102-1 | 1 | サンドラッグ | -6073.31, 2458.53 | 3.00 | 2.49 | 0.981, 0.194 | open (no leaf) |
| 11 | 2102-2 | 1 | サンドラッグ | -6079.50, 2418.22 | 3.00 | 2.49 | 0.041, -0.999 | open (no leaf) |
| 12 | 2102-3 | 1 | LUSH | -6086.69, 2417.92 | 1.80 | 2.39 | 0.041, -0.999 | automatic leaf |
| 13 | 2102-4 | 1 | L'OCCITANE | -6069.00, 2426.40 | 2.10 | 2.29 | 0.761, -0.648 | open (no leaf) |
| 14 | 2102-4 | 2 | L'OCCITANE | -6071.17, 2423.85 | 2.60 | 2.19 | 0.761, -0.648 | open (no leaf) |
| 15 | 223-1 | 1 | TSUTAYA | -6029.39, 2377.58 | 1.90 | 3.99 | 0.119, 0.993 | open (no leaf) |
| 16 | 223-1 | 2 | TSUTAYA | -6026.89, 2373.70 | 2.00 | 2.58 | 0.979, 0.205 | open (no leaf) |
| 17 | 223-1 | 3 | TSUTAYA | -6057.14, 2367.25 | 4.00 | 2.97 | -0.695, 0.719 | swing leaf |
| 18 | 223-2 | 1 | STARBUCKS | -6026.10, 2369.95 | 4.84 | 2.55 | 0.979, 0.205 | open (no leaf) |

## For the outside worker
- After this branch the check finds no place where the data draws a door that cannot be entered, or wall, glass or a pillar that can be walked through (3,142 points, 8 buildings). What is left is how it LOOKS, which is yours: glass between the doors that does not read as glass looks open and is shut. First of all QFRONT (223): F1 on both sides of doors 16 and 18, F0 west of door 15; then every "glass of a room" stretch below that has no frame.
- Pillars and upright bars before the fronts (parts `column`, and `beam` without a slant, foot lower than 2 m) are solid now, by themselves, from the same data: move one and the walking follows. Do not put one within 0.65 m of the middle line of a door. Slanted bars are not solid: keep their low ends above 2 m, or outside of the doors.
- The columns of QFRONT begin 0.4 m over the base of the model with a foot of 0.17: they float about 0.23 m over the pavement.
- Door 15 (TSUTAYA, corner) is 1.90 m wide because the corner column stands at 16.30 to 17.26 of F0; door 16 is 2.00 m because of the bar at 1.0 to 2.7 of F1. If that bar goes, door 16 can be 1.80 to 4.80 as read from the photograph.
- New in units-shibuya.json: the table `walls` (one entry: 1314 F0, 0 to 5.9 m, the south end of the MAGNET front). units.mjs writes it into the pack as `shut` of the face. If both branches bake, merge the source tables and bake again; do not merge the pack.

## Every stretch of ground-floor front, as drawn by the data and as walked
Building, face (F0 = first face in the pack), metres along the face from its start, what is drawn, what the walker finds. The step is 0.25 m, so the ends are right to about 0.15 m. "DOOR closed" = the outer 0.35 m of a door: half his width. "something else before it" = another house, stairs or a pillar stand before the front.

- 1132 F0 0.00-13.00 wall closed
- 1132 F1 0.00-10.50 wall closed
- 1132 F2 0.00-12.75 wall closed
- 1132 F3 0.00-12.50 wall closed
- 1132 F4 0.00-0.25 wall something else before it
- 1132 F4 0.25-2.00 wall closed
- 730 F0 0.00-18.25 wall closed
- 730 F1 0.00-7.25 wall closed
- 730 F2 0.00-18.25 wall closed
- 730 F3 0.00-7.25 wall closed
- 2102 F0 0.00-0.25 wall closed
- 2102 F0 0.25-2.25 glass of a room closed
- 2102 F0 2.25-2.50 DOOR closed
- 2102 F0 2.50-4.75 DOOR WALKABLE
- 2102 F0 4.75-5.25 DOOR closed
- 2102 F0 5.25-7.00 glass of a room closed
- 2102 F0 7.00-7.50 wall closed
- 2102 F0 7.50-11.50 glass of a room closed
- 2102 F0 11.50-12.00 wall closed
- 2102 F0 12.00-14.50 glass of a room closed
- 2102 F0 14.50-15.50 wall closed
- 2102 F0 15.50-17.75 shut door closed
- 2102 F0 17.75-18.00 wall closed
- 2102 F0 18.00-18.25 frame closed
- 2102 F0 18.25-20.50 dark glass closed
- 2102 F0 20.50-24.50 wall closed
- 2102 F0 24.50-26.75 dark glass closed
- 2102 F0 26.75-29.25 glass of a room closed
- 2102 F0 29.25-29.50 frame closed
- 2102 F0 29.50-31.75 glass of a room closed
- 2102 F0 31.75-32.00 frame closed
- 2102 F0 32.00-34.50 glass of a room closed
- 2102 F1 0.00-1.50 glass of a room closed
- 2102 F1 1.50-1.75 DOOR closed
- 2102 F1 1.75-3.25 DOOR WALKABLE
- 2102 F1 3.25-3.50 DOOR closed
- 2102 F1 3.50-4.25 glass of a room closed
- 2102 F1 4.25-4.50 frame closed
- 2102 F1 4.50-5.00 DOOR closed
- 2102 F1 5.00-6.75 DOOR WALKABLE
- 2102 F1 6.75-7.25 DOOR closed
- 2102 F1 7.25-8.50 glass of a room closed
- 2102 F1 8.50-8.75 window closed
- 2102 F1 8.75-13.00 wall closed
- 2102 F2 0.00-1.25 wall closed
- 2102 F2 1.25-2.25 glass of a room closed
- 2102 F2 2.25-2.50 DOOR closed
- 2102 F2 2.50-4.75 DOOR WALKABLE
- 2102 F2 4.75-5.25 DOOR closed
- 2102 F2 5.25-6.00 glass of a room closed
- 2102 F2 6.00-6.25 frame closed
- 2102 F2 6.25-10.00 glass of a room closed
- 2102 F2 10.00-10.25 DOOR closed
- 2102 F2 10.25-11.50 DOOR WALKABLE
- 2102 F2 11.50-11.75 DOOR closed
- 2102 F2 11.75-15.50 glass of a room closed
- 2102 F2 15.50-15.75 frame closed
- 2102 F7 0.00-23.75 wall closed
- 2102 F8 0.00-18.00 window closed
- 2102 F9 0.00-9.75 wall closed
- 2102 F10 0.00-1.50 frame closed
- 2102 F10 1.50-4.75 window closed
- 2102 F10 4.75-6.00 frame closed
- 2102 F11 0.00-2.25 wall closed
- 2198 F0 0.00-1.25 window closed
- 2198 F0 1.25-1.50 frame closed
- 2198 F0 1.50-4.00 window closed
- 2198 F1 0.00-0.25 frame closed
- 2198 F1 0.25-1.50 window closed
- 2198 F1 1.50-1.75 frame closed
- 2198 F1 1.75-3.00 window closed
- 2198 F2 0.00-1.25 window closed
- 2198 F2 1.25-1.50 frame closed
- 2198 F2 1.50-4.00 window closed
- 2198 F3 0.00-0.25 frame closed
- 2198 F3 0.25-1.50 window closed
- 2198 F3 1.50-1.75 frame closed
- 2198 F3 1.75-3.00 window closed
- 1695 F0 0.00-0.75 glass of a room closed
- 1695 F0 0.75-1.25 DOOR closed
- 1695 F0 1.25-4.00 DOOR WALKABLE
- 1695 F0 4.00-4.50 DOOR closed
- 1695 F0 4.50-5.00 glass of a room closed
- 1695 F0 5.00-5.25 frame closed
- 1695 F0 5.25-7.50 glass of a room closed
- 1695 F0 7.50-7.75 frame closed
- 1695 F0 7.75-9.25 glass of a room closed
- 1695 F0 9.25-9.50 DOOR closed
- 1695 F0 9.50-10.75 DOOR WALKABLE
- 1695 F0 10.75-11.00 DOOR closed
- 1695 F0 11.00-12.50 glass of a room closed
- 1695 F0 12.50-12.75 frame closed
- 1695 F0 12.75-15.25 glass of a room closed
- 1695 F0 15.25-17.50 dark glass closed
- 1695 F0 17.50-17.75 frame closed
- 1695 F0 17.75-20.00 dark glass closed
- 1695 F0 20.00-21.00 glass of a room closed
- 1695 F0 21.00-21.25 DOOR closed
- 1695 F0 21.25-22.00 DOOR WALKABLE
- 1695 F0 22.00-22.25 DOOR closed
- 1695 F0 22.25-23.00 glass of a room closed
- 1695 F0 23.00-23.25 frame closed
- 1695 F0 23.25-23.75 glass of a room closed
- 1695 F0 23.75-24.00 DOOR closed
- 1695 F0 24.00-26.00 DOOR WALKABLE
- 1695 F0 26.00-26.50 DOOR closed
- 1695 F0 26.50-26.75 glass of a room closed
- 1695 F0 26.75-27.00 frame closed
- 1695 F0 27.00-29.00 glass of a room closed
- 1695 F0 29.00-29.25 frame closed
- 1695 F0 29.25-31.50 glass of a room closed
- 1695 F1 0.00-2.00 glass of a room closed
- 1695 F1 2.00-2.25 DOOR closed
- 1695 F1 2.25-4.00 DOOR WALKABLE
- 1695 F1 4.00-4.50 DOOR closed
- 1695 F1 4.50-5.75 glass of a room closed
- 1695 F3 0.00-2.50 dark glass closed
- 1695 F3 2.50-2.75 frame closed
- 1695 F3 2.75-5.25 dark glass closed
- 1695 F3 5.25-5.50 frame closed
- 1695 F3 5.50-10.75 dark glass closed
- 1695 F3 10.75-36.00 wall closed
- 1695 F7 5.25-6.00 wall closed
- 1695 F7 6.00-6.25 wall something else before it
- 1695 F7 6.25-7.00 wall closed
- 1695 F8 0.00-33.00 wall closed
- 1695 F9 0.00-1.75 wall closed
- 1695 F9 1.75-2.00 wall something else before it
- 223 F0 0.00-0.75 glass of a room closed
- 223 F0 0.75-1.00 frame closed
- 223 F0 1.00-5.25 glass of a room closed
- 223 F0 5.25-5.50 frame closed
- 223 F0 5.50-9.75 glass of a room closed
- 223 F0 9.75-10.00 frame closed
- 223 F0 10.00-14.25 glass of a room closed
- 223 F0 14.25-14.75 DOOR closed
- 223 F0 14.75-16.00 DOOR WALKABLE
- 223 F0 16.00-16.25 DOOR closed
- 223 F0 16.25-17.00 pillar closed
- 223 F1 0.00-0.75 pillar closed
- 223 F1 0.75-2.75 glass of a room closed
- 223 F1 2.75-3.00 DOOR closed
- 223 F1 3.00-4.50 DOOR WALKABLE
- 223 F1 4.50-4.75 DOOR closed
- 223 F1 4.75-5.00 frame closed
- 223 F1 5.00-5.25 glass of a room closed
- 223 F1 5.25-5.50 DOOR closed
- 223 F1 5.50-9.75 DOOR WALKABLE
- 223 F1 9.75-10.00 DOOR closed
- 223 F1 10.00-10.75 glass of a room closed
- 223 F1 10.75-12.75 pillar closed
- 223 F1 12.75-13.00 glass of a room closed
- 223 F1 13.00-15.25 dark glass closed
- 223 F1 15.25-17.00 shut door closed
- 223 F1 17.00-17.50 dark glass closed
- 223 F1 17.50-17.75 frame closed
- 223 F1 17.75-19.25 dark glass closed
- 223 F2 0.00-0.50 glass of a room closed
- 223 F2 0.50-0.75 DOOR closed
- 223 F2 0.75-4.25 DOOR WALKABLE
- 223 F2 4.25-4.50 DOOR closed
- 223 F2 4.50-20.00 glass of a room closed
- 223 F3 0.00-0.25 wall closed
- 223 F3 0.25-0.50 wall something else before it
- 223 F3 0.50-30.50 wall closed
- 223 F4 0.00-17.00 wall closed
- 1964 F0 0.00-2.25 dark glass closed
- 1964 F0 2.25-2.50 frame closed
- 1964 F0 2.50-7.00 dark glass closed
- 1964 F0 7.00-7.25 frame closed
- 1964 F0 7.25-14.00 dark glass closed
- 1964 F0 14.00-14.25 frame closed
- 1964 F0 14.25-18.75 dark glass closed
- 1964 F0 18.75-19.00 frame closed
- 1964 F0 19.00-22.50 dark glass closed
- 1964 F0 22.50-25.50 shut door closed
- 1964 F0 25.50-28.25 dark glass closed
- 1964 F0 28.25-28.50 frame closed
- 1964 F0 28.50-35.25 dark glass closed
- 1964 F0 35.25-35.50 frame closed
- 1964 F0 35.50-40.00 dark glass closed
- 1964 F0 40.00-40.25 frame closed
- 1964 F0 40.25-44.75 dark glass closed
- 1964 F5 0.00-5.25 wall closed
- 1964 F6 0.00-21.25 wall closed
- 1964 F6 21.25-21.50 wall something else before it
- 1964 F7 0.00-23.00 wall closed
- 1964 F13 0.00-0.50 wall closed
- 1964 F13 0.50-0.75 wall something else before it
- 1964 F13 0.75-30.75 wall closed
- 1964 F14 0.00-29.25 wall closed
- 1964 F15 0.00-2.00 wall something else before it
- 1964 F15 2.00-8.00 wall closed
- 1964 F15 8.00-8.50 wall something else before it
- 1964 F15 8.50-9.00 wall closed
- 1964 F15 9.00-21.00 wall something else before it
- 1964 F15 21.00-23.50 wall closed
- 1964 F15 23.50-23.75 wall something else before it
- 1964 F16 0.00-0.75 wall closed
- 1964 F16 0.75-1.25 wall something else before it
- 1964 F16 1.25-1.75 wall closed
- 1964 F16 1.75-3.50 wall something else before it
- 1964 F16 3.50-11.75 wall closed
- 1964 F16 11.75-12.00 wall something else before it
- 1964 F17 0.00-0.25 wall something else before it
- 1964 F17 0.25-8.75 wall closed
- 1964 F17 8.75-9.00 wall something else before it
- 1314 F0 0.00-8.50 wall closed
- 1314 F0 8.50-8.75 frame closed
- 1314 F0 8.75-9.75 glass of a room closed
- 1314 F0 9.75-10.25 DOOR closed
- 1314 F0 10.25-11.75 DOOR WALKABLE
- 1314 F0 11.75-12.25 DOOR closed
- 1314 F0 12.25-13.75 glass of a room closed
- 1314 F0 13.75-14.00 frame closed
- 1314 F0 14.00-21.75 glass of a room closed
- 1314 F0 21.75-22.00 frame closed
- 1314 F0 22.00-27.00 glass of a room closed
- 1314 F0 27.00-27.25 frame closed
- 1314 F0 27.25-29.75 glass of a room closed
- 1314 F0 29.75-31.25 wall closed
- 1314 F0 31.25-31.50 frame closed
- 1314 F0 31.50-31.75 pillar closed
- 1314 F0 31.75-36.25 glass of a room closed
- 1314 F0 36.25-36.75 pillar closed
- 1314 F0 36.75-37.50 glass of a room closed
- 1314 F0 37.50-37.75 DOOR closed
- 1314 F0 37.75-39.25 DOOR WALKABLE
- 1314 F0 39.25-39.50 DOOR closed
- 1314 F0 39.50-40.75 glass of a room closed
- 1314 F0 40.75-41.00 frame closed
- 1314 F0 41.00-43.75 glass of a room closed
- 1314 F0 43.75-44.25 pillar closed
- 1314 F0 44.25-50.00 glass of a room closed
- 1314 F0 50.00-50.25 pillar closed
- 1314 F0 50.25-50.50 frame closed
- 1314 F0 50.50-52.75 wall closed
- 1314 F1 0.00-2.00 dark glass closed
- 1314 F3 0.00-3.50 shut door closed
- 1314 F3 3.50-5.25 dark glass closed
- 1314 F3 5.25-5.50 frame closed
- 1314 F3 5.50-6.50 glass of a room closed
- 1314 F3 6.50-6.75 DOOR closed
- 1314 F3 6.75-7.75 DOOR WALKABLE
- 1314 F3 7.75-8.00 DOOR closed
- 1314 F3 8.00-9.00 glass of a room closed
- 1314 F3 9.00-9.25 frame closed
- 1314 F4 0.00-2.50 glass of a room closed
- 1314 F4 2.50-4.25 shut door closed
- 1314 F4 4.25-4.75 glass of a room closed
- 1314 F4 4.75-5.00 DOOR closed
- 1314 F4 5.00-9.25 DOOR WALKABLE
- 1314 F4 9.25-9.75 DOOR closed
- 1314 F4 9.75-10.00 frame closed
- 1314 F4 10.00-11.50 wall closed
- 1314 F4 11.50-11.75 pillar closed
- 1314 F4 11.75-15.75 dark glass closed
- 1314 F11 0.00-52.50 wall closed
- 1314 F12 0.00-2.00 wall closed
- 1314 F12 2.00-2.25 wall something else before it
- 1314 F12 2.25-3.00 wall closed
- 1314 F12 3.00-3.25 wall something else before it
- 1314 F12 3.25-8.00 wall closed
- 1314 F12 8.00-8.25 wall something else before it
- 1314 F12 8.25-8.50 wall closed
- 1314 F13 0.00-8.25 wall closed
- 1314 F14 0.00-0.50 wall something else before it
- 1314 F14 0.50-5.00 wall closed
