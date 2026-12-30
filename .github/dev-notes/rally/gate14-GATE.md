# Gate of findings 1 and 4 (published b8c7422 = ref, candidate 9233484 = me), begun 2026-12-30 01:28 UTC
Scratch: this folder. n/ = Node results (n1.sh, n2.sh, n3.sh), b/ = browser results (drive.sh, j1.txt = the commands), pic/ = pictures, c_* = cost (chain.sh).

## 1. Without a browser
- d) 90 js files parse (node --check); hints.mjs "ok: 42 hints, v=10"; EXPECT=v=10 vercheck.js PASS; 355 x ?v=10, no other version.
- a) Wire test (stress.mjs of the seat job with v=10; 60 cells made again/taken away/back, three qualities, ground shifted, houses on poles; at スクランブル, 桜丘, 恵比寿, 祖師ヶ谷大蔵, 東京駅): with all cells there: 0 poles without wire, 0 wires without a pole, 0 off the pole. While a cell is missing altogether (127 of the steps) up to 4 poles alone and up to 42 open ends at that cell's border: 0 such states with all cells there (stress2.mjs counts it). Poles 204 / 191 / 295 / 469 / 0.
- a) Small things (seatprops.mjs, same five places, 300 m, mid): hanging: vending machines 64 of 254 published -> 0 of 256; every other kind 0 -> 0. Poles 1,873 -> 1,159, trees 758 -> 822.
- b) models.mjs at 東京駅, 新宿, 渋谷, 恵比寿, 上野, 有楽町 (LITE=1 AGAIN=1): all 460 lines (tile x mesh) the same, triangles per building in the same order.
- b) boom.mjs, six places, standing: changes of direction 888 published -> 0 (30 pictures/s), 0 (60/s); jumps 435 -> 0. Walking (30/s): turns 153 -> 90, jumps 195 -> 118, own eyes 38 -> 36.
- c) sweep.mjs, 192 cells (tiles 14549/6453, 14552/6451, 14528/6448), DROP=faces: candidate = seat branch in 192 of 192; camera branch = published in 192 of 192. Candidate against published: 161 differ: raised structures 132, roads 29, buildings 7, record 6, mask 1; ground, surface heights, houses 0. So what differs is the seat job's change exactly, the camera's merge adds only the new field.
- a) seat.mjs over the seat job's 112 tiles, candidate (n/seat_me.txt): 98 tiles give exactly the numbers of its log (seat2/out/n_now.txt); 12 of the 14 tiles at the map's south-western edge differ only because more elevation tiles have come into the local cache since (e.g. 14545/6442: 12 missing then, 8 now). Kinds without such tiles are identical: stairs 526 / 536 m, lifts 2 / 2, houses 31 / 59, foot of a stair without floor 95, head 141.
- b) cam.mjs, nine places, faces of the cells between player and camera (standing, 4,032 views): published 480 to the middle + 206 to a corner of the lens; candidate 67 + 14; camera branch alone 24 + 24. The candidate's 46 more are ONE seeded spot at 秋葉原 (550.2,-1939.7: a landing 5.4 m up with a second flight 1.5 m above it); the faces and floors there are the same in the published tree (t/at.mjs), the spot is only drawn by lot in one tree and not in the other. At her five places + 有楽町, 日本橋: 0 to the middle; 上野 9 (published 42).
- a) correction, published counted again with today's cache on the 14 edge tiles (n/seat_ref14.txt; table n/seat_table.txt), 112 tiles, bodies/m, published -> candidate: stairs 1509/4847 -> 526/536, lifts 122/1053 -> 2/2, houses 61/78 -> 31/59, walls and fences 17281/42550 -> 5357/11602, railway 442/6186 -> 177/3047, footways 1232/8340 -> 1055/7940, roads 1040/9381 -> 981/9127, motorway 85/193 -> 70/169. No kind is higher in total. In single tiles the railway kind is higher than published, already so in the seat job's own final file: 14533/6442 (far west) 0 -> 277 m, 14537/6446 14 -> 71 m, 14538/6445 0 -> 33 m, 14552/6452 near parts 49 -> 85 m (whole there 445 -> 279).

## 2c camera view, browser (cam.js; frames with something between camera and player: middle / corner of the lens)
place | published standing (432) | candidate | published walking (480) | candidate
東京駅 | 148/26 | 0/3 | 134/26 | 0/2
恵比寿 | 80/16 | 0/1 | 94/8 | 0/0
有楽町 | 50/4 | 0/0 | 64/14 | 0/3
上野 | 40/9 | 0/1 | 29/11 | 0/1
桜丘側高架下 | 2/2 | 0/0 | 0/0 | 0/0
スクランブル | 0/1 | 0/0 | 0/0 | 0/0
祖師ヶ谷大蔵 | 0/0 | 0/0 | 0/0 | 0/0
日本橋 | 8/13 | 1/7 | 2/7 | 2/1
Sum middle: published 328 + 323, candidate 1 + 2 (all three at the bridge ornaments of 日本橋, where published has more or as many). 0 page errors.
Side effect: more frames in which the camera sits in the player's own eyes. Walking, published -> candidate: 恵比寿 18 -> 50, 有楽町 36 -> 98, 上野 60 -> 105, 桜丘 9 -> 35, スクランブル 28 -> 56, 祖師ヶ谷大蔵 51 -> 91, 日本橋 39 -> 61 of 480; standing 有楽町 29 -> 80, 上野 8 -> 20, else the same. Direction changes of the camera walking are fewer or equal nearly everywhere (恵比寿 30 -> 19, 有楽町 17 -> 13, 上野 24 -> 20, 桜丘 18 -> 12, スクランブル 12 -> 11, 祖師ヶ谷 19 -> 10, 日本橋 19 -> 12).

## 3 pictures (390x844, scale 1, mid; ref left, me right; page errors 0). "Moment" = same waiting time after the player is put there; cars and walkers are never at the same place in two runs.
01 pier in 渋谷三丁目 (own closer spot): published pier ends about 1 m above the ground, candidate stands on a foot. Complaint gone, nothing new.
02 stairs beside the 桜丘 overpass: the stair and the post stand on the ground in both; from here nothing to tell apart. Nothing new.
03 / 03t box shops and full turn at the crossing: second strip of sign under the shops gone, dark base to the ground; the poles and the wires ending in the air over the crossing gone. Nothing new.
04 恵比寿 square: the poles standing alone and wires leading nowhere are gone; those left in the side street carry through-going wires. Nothing new.
05 tree beds: brown bed at the trunk, tree clear of the tactile strip. Complaint gone, nothing new.
06 祖師ヶ谷大蔵: the pole without wire at the left has its wires; all in view are joined. Gone, nothing new.
07 東京駅 square: tree stands in a bed (published: straight out of the paving), no poles. Gone, nothing new.
08 arriving back at 東京駅 (first picture, half turn): view free in both; the published fault does not show from this very spot.
09 under the tracks at 東京駅: published draws the brick wall huge with its underside and a cut-open upper side (camera outside/in the wall); candidate stays inside the room. Gone. In its place the camera comes so near that the player is not seen in four of six headings (published two of six).
10 under the railway at 有楽町: published shows the player's legs under a wall in front of the camera, and a cut-open vault; candidate stays in the room and in front of the wall. Gone. Player not visible in all three (published in one of three).
11 along the station at 恵比寿: camera 4.9 / 5.3 m instead of 6.3 m behind, clear of the roof edge above; view good, nothing new.

## 2a walking and camera (behave.js mid)
東京駅: ways sum -9327 = -9327, 90 of 98 arrive in both; 渋谷: -883825 = -883825, 246 of 266 in both. Camera sum 9106.62 -> 8766.14 and 10774.86 -> 10611.30: NOT equal, and cannot be, since finding 4 changes the length of the camera's arm; exactly the camera job's own figures. Camera in a wall 7 -> 2 and 6 -> 4, in a house 0, below ground 0. 0 errors.
## 2b suites on the phone (candidate 9233484, all after the last commit)
controls 19/19, travel list 23/23, train 24/24, save 24/24, failing data 89/89 single lines (boot, travel, play 24; plateau 17; maplib 35; maptile, mapgl 13; console clean). Map travel, two parts, 53 + 44 lines pass and in each part the same ONE line fails: "opening the map fetches its two modules, the library and its style sheet, all with ?v=9 [mapview.js?v=10, mapstyle.js?v=10, maplibre-gl.css?v=10, maplibre-gl.js?v=10]". The suite has v=9 written into it (t_map.js line 135, no VQ); all four files do come with v=10, which is right here. No fault of the candidate.
## 2c her case: away from 東京駅 and back
arrival, first 6 s and full turn (210 frames, standing 96 headings): 0 with anything between camera and player; earlier run 84 frames: 0. 0 errors.

## 4 cost (main thread slowed 4 times; alternating pairs; chain 03:46 to 04:11 in the announcement, all exits 0, no timeouts; load beside every run in chain.log, land2.log, diag.log)
item | published | median | candidate | median | diff | judgement
tokyo start until walkable ms | 10605/10160/10421/11991 | 10513 | 10133/10600/10849/10754 | 10677 | +164 | not worse
tokyo main thread until walkable ms | 4539/4531/4311/4916 | 4535 | 4382/4423/4625/4514 | 4468 | -66 | not worse
tokyo longest task in start ms | 248/217/216/206 | 216 | 187/215/212/210 | 211 | -6 | not worse
tokyo long tasks n | 12/15/12/14 | 13 | 16/12/12/14 | 13 | +0 | not worse
tokyo long tasks sum ms | 1078/1297/1066/1297 | 1188 | 1451/1131/1231/1273 | 1252 | +64 | not worse
tokyo all settled ms | 11759/11952/12203/13630 | 12078 | 11743/11677/12457/12557 | 12100 | +22 | not worse
tokyo workers cpu ms | 5236/5109/5309/6071 | 5272 | 5057/5312/5336/5711 | 5324 | +52 | not worse
tokyo network MB sent | 21.400/21.400/21.400/21.400 | 21.400 | 21.416/21.416/21.416/21.416 | 21.416 | +0.016 | above by 0.016 over the highest published
tokyo requests | 271/271/271/271 | 271 | 271/271/271/271 | 271 | +0 | not worse
tokyo memory page MB | 19.9/19.6/20.6/20.5 | 20.2 | 19.6/19.6/19.6/20.1 | 19.6 | -0.6 | not worse
tokyo page buffers MB | 75.4/75.4/75.4/75.4 | 75.4 | 75.4/75.3/75.3/75.3 | 75.3 | -0.1 | not worse
tokyo memory workers MB | 50.0/50.1/50.0/50.1 | 50.0 | 50.2/50.2/50.3/50.2 | 50.2 | +0.2 | above by 0.1 over the highest published
tokyo geometry MB | 18.10/18.10/18.10/18.10 | 18.10 | 18.06/18.06/18.06/18.06 | 18.06 | -0.03 | not worse
tokyo js total MB | 145.3/145.1/146.0/146.0 | 145.7 | 145.2/145.1/145.2/145.6 | 145.2 | -0.5 | not worse
tokyo total MB | 163.4/163.2/164.1/164.1 | 163.8 | 163.3/163.2/163.3/163.7 | 163.3 | -0.4 | not worse
tokyo rss MB | 434/433/435/436 | 434 | 434/433/433/435 | 434 | -1 | not worse
shinjuku start until walkable ms | 13002/13199/13003/16597 | 13101 | 13376/13457/13552/15217 | 13504 | +404 | not worse
shinjuku main thread until walkable ms | 5901/5991/5767/7194 | 5946 | 5842/6049/5930/6653 | 5990 | +44 | not worse
shinjuku longest task in start ms | 198/213/210/235 | 212 | 220/235/219/206 | 220 | +8 | not worse
shinjuku long tasks n | 19/23/18/20 | 20 | 17/21/22/22 | 22 | +2 | not worse
shinjuku long tasks sum ms | 1614/1776/1577/1757 | 1686 | 1564/1778/1877/1954 | 1828 | +142 | above by 52 over the highest published
shinjuku all settled ms | 14279/14492/14314/17890 | 14403 | 14675/14736/14643/16554 | 14706 | +302 | not worse
shinjuku workers cpu ms | 6896/7058/6999/8864 | 7028 | 7087/7098/7129/8265 | 7114 | +85 | not worse
shinjuku network MB sent | 13.732/13.732/13.732/13.732 | 13.732 | 13.748/13.748/13.745/13.745 | 13.746 | +0.014 | above by 0.014 over the highest published
shinjuku requests | 181/181/181/181 | 181 | 181/181/180/180 | 180 | -0 | not worse
shinjuku memory page MB | 25.9/24.9/24.7/25.3 | 25.1 | 26.2/25.9/26.1/25.7 | 26.0 | +0.9 | above by 0.1 over the highest published
shinjuku page buffers MB | 92.7/92.7/92.7/92.7 | 92.7 | 92.8/92.8/92.8/92.8 | 92.8 | +0.1 | above by 0.1 over the highest published
shinjuku memory workers MB | 66.0/66.0/66.0/66.0 | 66.0 | 66.3/66.3/66.3/66.3 | 66.3 | +0.3 | above by 0.3 over the highest published
shinjuku geometry MB | 27.28/27.28/27.28/27.28 | 27.28 | 27.24/27.24/27.24/27.24 | 27.24 | -0.04 | not worse
shinjuku js total MB | 184.6/183.6/183.4/184.0 | 183.8 | 185.3/185.0/185.2/184.8 | 185.1 | +1.3 | above by 0.5 over the highest published
shinjuku total MB | 211.9/210.9/210.7/211.3 | 211.1 | 212.5/212.2/212.4/212.0 | 212.3 | +1.2 | above by 0.4 over the highest published
shinjuku rss MB | 497/502/499/502 | 500 | 499/499/499/501 | 499 | -2 | not worse
arrive shibuya s | 6.86/6.96/7.08/6.65/6.92/7.15/7.25 | 6.96 | 7.83/7.60/6.93/7.42/7.52/7.13/7.21 | 7.42 | +0.45 | above by 0.16 over the highest published
arrive shibuya longest task ms | 122/117/136/125/126/134/116 | 125 | 127/142/139/167/175/122/134 | 139 | +14 | above by 3 over the highest published
arrive shibuya long tasks sum ms | 221/370/443/431/259/355/425 | 370 | 380/477/417/299/428/235/381 | 381 | +11 | not worse
arrive tokyo s | 3.44/3.12/3.03/3.29/3.25/3.33/3.03 | 3.25 | 3.73/3.29/3.38/3.15/3.53/3.23/3.14 | 3.29 | +0.05 | not worse
arrive tokyo longest task ms | 152/148/167/146/121/144/123 | 146 | 177/160/164/159/197/154/144 | 160 | +14 | not worse
arrive tokyo long tasks sum ms | 512/332/351/341/362/395/322 | 351 | 422/411/422/411/369/410/204 | 411 | +60 | not worse
arrive ebisu s | 3.26/3.28/3.36/3.25/3.11/3.09/3.43 | 3.26 | 3.55/3.40/3.35/3.31/3.38/3.33/3.16 | 3.35 | +0.10 | not worse
arrive ebisu longest task ms | 98/122/111/117/100/84/92 | 100 | 106/117/124/126/123/101/85 | 117 | +17 | not worse
arrive ebisu long tasks sum ms | 151/187/111/191/100/84/155 | 151 | 178/305/175/188/208/160/85 | 178 | +27 | not worse
arrive soshigaya-okura s | 3.54/3.53/3.54/3.47/3.33/3.25/3.25 | 3.47 | 3.63/3.49/3.53/3.59/3.43/3.88/3.37 | 3.53 | +0.06 | not worse
arrive soshigaya-okura longest task ms | 63/74/58/71/59/58/81 | 63 | 77/126/68/55/69/72/62 | 69 | +6 | not worse
arrive soshigaya-okura long tasks sum ms | 63/185/112/71/59/112/133 | 112 | 307/262/121/55/130/174/62 | 130 | +18 | not worse
walk tokyo longest task ms | 57/71 | 64 | 58/65 | 62 | -2 | not worse
walk tokyo long tasks n | 4/4 | 4 | 5/7 | 6 | +2 | above by 2 over the highest published
walk tokyo long tasks sum ms | 214/239 | 226 | 261/381 | 321 | +94 | above by 82 over the highest published
walk tokyo main thread ms | 50440/46341 | 48390 | 49722/48653 | 49188 | +797 | not worse
walk tokyo triangles | 206478/206610 | 206544 | 210472/214916 | 212694 | +6150 | above by 6084 over the highest published
walk tokyo draw calls | 100/100 | 100 | 98/98 | 98 | -2 | not worse
walk tokyo memory after: page MB | 22.9/22.7 | 22.8 | 23.1/23.1 | 23.1 | +0.3 | above by 0.2 over the highest published
walk tokyo memory after: workers MB | 67.4/67.4 | 67.4 | 67.5/67.5 | 67.5 | +0.1 | above by 0.1 over the highest published
walk tokyo memory after: total MB | 184.1/183.9 | 184.0 | 184.1/182.2 | 183.1 | -0.9 | not worse
walk tokyo memory after: geometry MB | 37.90/37.90 | 37.90 | 37.84/37.78 | 37.81 | -0.09 | not worse
walk tokyo network MB sent | 21.400/21.400 | 21.400 | 21.416/21.416 | 21.416 | +0.016 | above by 0.016 over the highest published
walk shibuya longest task ms | 130/108 | 119 | 107/127 | 117 | -2 | not worse
walk shibuya long tasks n | 1/1 | 1 | 2/1 | 2 | +0 | above by 0 over the highest published
walk shibuya long tasks sum ms | 130/108 | 119 | 158/127 | 142 | +24 | above by 12 over the highest published
walk shibuya main thread ms | 46755/44415 | 45585 | 48898/44526 | 46712 | +1127 | not worse
walk shibuya triangles | 277727/277749 | 277738 | 270248/282648 | 276448 | -1290 | not worse
walk shibuya draw calls | 99/100 | 100 | 96/98 | 97 | -3 | not worse
walk shibuya memory after: page MB | 25.8/25.5 | 25.6 | 25.4/26.0 | 25.7 | +0.1 | not worse
walk shibuya memory after: workers MB | 92.0/92.0 | 92.0 | 92.2/92.1 | 92.2 | +0.2 | above by 0.2 over the highest published
walk shibuya memory after: total MB | 249.7/249.4 | 249.6 | 247.4/246.3 | 246.9 | -2.7 | not worse
walk shibuya memory after: geometry MB | 56.23/56.23 | 56.23 | 55.24/55.26 | 55.25 | -0.98 | not worse
walk shibuya network MB sent | 32.212/32.212 | 32.212 | 32.228/32.228 | 32.228 | +0.016 | above by 0.016 over the highest published
arrive shibuya, all 10 pairs, s | 6.859/6.965/7.076/6.653/6.92/7.147/7.253/6.368/8.356/7.068 | 7.02 | 7.829/7.6/6.933/7.415/7.518/7.13/7.212/7.067/6.5/6.993 | 7.17 | +0.15 | not worse (within spread)
longest task | 122/117/136/125/126/134/116/103/216/111 | 123.5 | 127/142/139/167/175/122/134/139/127/146 | 139.0 | +15.50 | not worse (within spread)
sum | 221/370/443/431/259/355/425/326/569/220 | 362.5 | 380/477/417/299/428/235/381/386/427/426 | 401.5 | +39.00 | not worse (within spread)
shinjuku shinjuku start, all 7 pairs, ms | 13002/13199/13003/16597/15498/16600/15302 | 15302 | 13376/13457/13552/15217/16874/16012/14861 | 14861 | -441.00 | not worse (within spread)
shinjuku main thread ms | 5901/5991/5767/7194/6971/7910/6921 | 6921 | 5842/6049/5930/6653/7720/6918/6464 | 6464 | -457.00 | not worse (within spread)
shinjuku longest task | 198/213/210/235/270/297/287 | 235 | 220/235/219/206/243/255/215 | 220 | -15.00 | not worse (within spread)
shinjuku long tasks sum | 1614/1776/1577/1757/1818/2414/1854 | 1776 | 1564/1778/1877/1954/1847/2004/1652 | 1847 | +71.00 | not worse (within spread)
shinjuku memory page | 25.9/24.9/24.7/25.3/25.2/25.7/26.3 | 25.3 | 26.2/25.9/26.1/25.7/25.6/25.8/25.9 | 25.9 | +0.60 | not worse (within spread)
shinjuku memory workers | 66/66/66/66/66/66.1/66 | 66 | 66.3/66.3/66.3/66.3/66.2/66.1/66.1 | 66.3 | +0.30 | above
shinjuku js total | 184.6/183.6/183.4/184/183.9/184.5/185 | 184 | 185.3/185/185.2/184.8/184.6/184.7/184.8 | 184.8 | +0.80 | not worse (within spread)
shinjuku total MB | 211.9/210.9/210.7/211.3/211.2/211.8/212.3 | 211.3 | 212.5/212.2/212.4/212/211.8/211.9/212 | 212 | +0.70 | not worse (within spread)
shinjuku rss | 497/502/499/502/499/500/502 | 500 | 499/499/499/501/501/501/522 | 501 | +1.00 | not worse (within spread)
cost, frames while walking (mean ms per frame, ref -> me): 東京駅 17.6/17.1 -> 17.5/17.3, 渋谷 17.0/16.9 -> 17.3/17.0. followCam share per frame 0.31/0.26 -> 0.47/0.46 and 0.27/0.25 -> 0.42/0.40 ms (slowed 4x).
After the chain, outside the announcement through run.sh: 4 more pairs of arrivals, 3 more of 渋谷 alone, 3 more pairs of starts at 新宿, each with finding 1 alone (d9aad22) beside it. The extra readings are included in the "all pairs" lines.

### judgement
- start time: not worse. 東京駅 +164 ms, 新宿 first 4 pairs +404 ms (three of four pairs up), with 7 pairs inside the published spread.
- hitches: not worse at the start; arrivals: longest task 6 to 17 ms higher at all four places, 渋谷 seconds +0.45 in 7 pairs; with 10 pairs inside the published spread. Walk 東京駅: sum of long tasks 214/239 -> 261/381 ms per minute (2 pairs, doubtful), longest task not worse.
- memory: 新宿 first 4 pairs +1.2 MB, above the published spread; 7 pairs inside it. Workers +0.1 to +0.3 MB, steady, tiny. Total after walking lower (東京駅 -0.9, 渋谷 -2.7 MB).
- network: +16 kB (21.400 -> 21.416 MB, 0.07 %), steady in every reading: the program text itself (site:script 1085 -> 1101 kB). Requests the same.
### open
- the 16 kB; whether arrivals are really a few hundredths to tenths of a second slower; the camera more often at the player's eyes under tracks; railway edges higher in a few single tiles; camera sum of behave cannot equal published.
- caution: "within the spread" for 渋谷 arrivals and 新宿 starts rests partly on single high published readings (渋谷 8.36 s / 216 ms, 新宿 16.6 s). 渋谷's longest task is above the published median in 9 of 10 candidate readings (+15 ms): I hold a small real rise for likely.

## verdict: do not release, by the letter of the rule
Reason: network is steadily higher by 16 kB (0.07 %), worker memory by 0.1 to 0.3 MB; and the behave camera sum is not equal (meant by finding 4). All other function checks pass, no picture shows a new object fault, no large cost was found. Whether 16 kB of program text counts against her condition is the coordinator's decision, not mine.
