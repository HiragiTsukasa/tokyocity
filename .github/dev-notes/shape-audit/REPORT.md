# Audit of shapes: one list

Code looked at: /tmp/claude-0/s/543019230490/scratchpad/audit/v5. Three rounds joined: air (sweep of 800 places, 650 of them stations), rail (42 stations, bridges, arcades by eye), city (56 places by eye). 31 kinds, ordered by how much they spoil the picture: how often (1 to 5) times how visible (1 to 5). The points are a judgement, the counts are measured unless marked.

Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault.

What to take from it: the plate the owner saw is the worst kind, and it stands at about 240 of 650 stations. Together with tracks that run into closed buildings (about 120 to 150 stations) and into invented blocks (55 to 60) it makes stations the weakest part. Outside the stations flat house roofs, the repeated roof pattern, the cut-off skyline and missing piers and walls spoil most.

Picture paths are relative to /tmp/claude-0/s/543019230490/scratchpad/audit/ . What is wrong in detail, the data that exist, the real thing and the check stand in the for-files.

## The list

**1. Roof plate in the air (station roof, platform shed, concourse, low arcade)** (J01, class C, 4x5=20) → roofs
- Seen: 484 plates, 217,929 m2, at 269 places (240 of 650 stations) with nothing under them; 31 more (19,466 m2) with hardly anything; by eye at 18 of 42 stations
- All Tokyo: about 240 stations. Tracks between stations are not measured, so this is a lower bound
- Cause: js/plateau.js `_survey` (constants in line 111: CANOPY_SHED_H 11.6, CANOPY_ROAD_H 8.4, CANOPY_SLAB 0.45, CANOPY_CLEAR 4.6): a model with tracks under 25 % of it that is lower than 11.6 m, or a low long roof over a street, is given cut kind 2 = "whole". Everything below the roof is dropped, `lines` stays empty: no posts, no collision; `_raise` lifts all lower vertices to one height.
- Note: Being worked on now: branch wt-roofs. The owner's own picture is owner_kugayama.png. The small petrol-station and shelter roofs (7 cases, 230 m2, `_passages`) belong here too.
- Places: 久我山 35.68798,139.59946 air/pics/x/x_kuga.png; 東村山 35.76010,139.46560 air/pics/all/whole_1.png; 上中里 35.74715,139.74674 air/pics/all/whole_4.png

**2. Ordinary houses with a flat lid** (J02, class C, 5x4=20) → roadmap-6
- Seen: 466 of 466 low buildings in 文京 関口, 67 of 69 in 永山, 46 of 46 at 明治神宮, 216 of 628 in 浅草 (city probe)
- All Tokyo: every ward and city that PLATEAU has only as LOD1: by the places looked at the larger part of the land; share of all Tokyo not measured
- Cause: data/plateau.json lists LOD1 tiles for these districts; js/plateauworker.js draws LOD1 as the outline pulled up to one height with a generated facade. The generated houses of js/meshers.js have pitched roofs, the LOD1 models do not get them.
- Places: 京島 橘銀座 35.71635,139.82162 city/sheets/kyojima.jpg; 文京 関口 35.71265,139.72314 city/sheets/bunkyo.jpg; 永山 35.62586,139.44789 city/sheets/tamanew.jpg

**3. Track runs into the wall of a closed real building** (J05, class C, 4x4=16) → roofs
- Seen: 209 cases, 24.4 km of track: elevated 175 cases at 134 places (117 stations, 20.3 km), at ground level 34 cases at 34 places (30 stations, 4.1 km)
- All Tokyo: about 120 to 150 stations
- Cause: js/plateau.js `_survey`: the opening is planned from the ground (ground + 4.6 m) and only for tracks at ground level; tracks on a viaduct are not used, so a cut model (kind 3) stays closed at deck height. Models higher than 32 m (CANOPY_MAX_H) over ground tracks stay uncut.
- Note: wt-roofs has opened the high buildings over ground tracks (恵比寿, 立川, 大井町, 大森 …). The elevated tracks need the heights of struct-heights first: agree on the order. The "floating equipment" pictures of 新宿, 新宿南口 and 品川 are this error seen from inside the closed model.
- Places: 葛西 35.66362,139.87292 air/pics/all/eltrackreal_1.png; 浮間舟渡 35.79117,139.69134 air/pics/all/eltrackreal_2.png; 高尾山口 35.63245,139.26928 rail/p/takaosanguchi_3.png

**4. Decks and bridges without piers, girders, arches, towers** (J07, class B, 4x4=16) → struct-shapes
- Seen: 315 decks without a pier within 15 m at 163 places (140 stations), 171,479 m2; 3 of 3 big bridges (永代橋, 清洲橋, レインボーブリッジ) are flat slabs
- All Tokyo: known item 5, counted only
- Cause: js/meshers.js (from line 2070) builds elevated ways as a slab with a pier every 28 m, moved along the deck where a street or a track is below and left out where no free place is found; bridges get a slab and railing only (line 1877 says so itself: the real structure is not known yet).
- Places: 有明 35.63393,139.79385 air/pics/all/deck_1.png; 赤羽 35.77726,139.72093 air/pics/all/deck_3.png; 永代橋 35.67630,139.78750 rail/sheets/eitai.jpg

**5. Grass cliffs instead of retaining walls, earth bowls, tilted lots** (J08, class C, 4x4=16) → struct-walls
- Seen: 618 steps beside streets at 160 places (130 stations); tilted or bowl-shaped lots by eye at 永山, 都庁 都民広場, 新宿西口, 国立競技場, 羽田
- All Tokyo: known item 5; all cuttings, expressway ramps and hill districts
- Cause: js/terrain.js: elevation tiles with 3.9 m cells smear walls into slopes; js/tileworker.js levels only the streets; there are no walls and no levelled lots. Open issues 10e, 16, 18.
- Places: 新宿駅西口広場 35.69160,139.69873 join/p_shinwest_N.png; 浜離宮 35.66421,139.76458 air/pics/x/x_step2.png; 永山の校庭 35.62586,139.44789 city/deep/tama_school.png

**6. Station stairs, lifts, subway entrances and kiosks drawn as mini towers or closed huts** (J09, class A, 4x4=16) → struct-levels
- Seen: 新宿西口 17 guessed small footprints over 6 m, 汐留 4, 銀座 5, 新宿南口 1, 赤羽 shelters; probably also the row of 6 to 8 slabs at 毛利庭園; elsewhere 0 to 7 per place, many of them real small houses
- All Tokyo: practically all of the several hundred subway entrances; towers at most big station squares
- Cause: js/tileworker.js guessHeights: under 16 m2 → 3 to 4.2 m, larger → height guessed from the neighbourhood (up to 26 m). The map tile has no building type. js/meshers.js then adds doors, shutters, windows.
- Note: I attribute the slabs at 毛利庭園 to this kind because they carry generated windows also when the photos of PLATEAU are shown; not proved. What stands there really was not checked.
- Places: 新宿駅西口広場 35.69091,139.69813 rail/p/shinjukuwest_2.png; 汐留駅 35.66305,139.75989 rail/p/shiodome_0.png; 銀座四丁目 35.67153,139.76521 rail/p/ginza4_0.png

**7. Track or street runs into a block invented from the map** (J06, class A, 3x5=15) → roofs
- Seen: track: 94 cases, 9.4 km, at 43 places on viaducts and 25 at ground level; streets 21 cases, 540 m; expressway 8 cases, 833 m
- All Tokyo: about 55 to 60 stations; expressway: 水天宮前 / 箱崎 and a few more
- Cause: js/tileworker.js building loop with `guessHeights`: every footprint is pulled up from the ground; long thin footprints without a height are only kept low (5.2 m, line 823) and strips narrower than about 1.5 m over a street are lifted (line 1318); the rest stands closed on the ground. Nothing asks whether a track or a carriageway passes. The opening code works on PLATEAU models only.
- Note: Without PLATEAU data (network failure, plateau=0) nearly every ground station looks like this: 久我山 becomes 6-storey flats over both tracks. The same rule fixes both.
- Places: 中野 35.70573,139.66443 air/pics/all/trackgen_1.png; 亀有 35.76613,139.84682 rail/p/c_kame_deck.png; 八幡山 35.66991,139.61545 air/pics/all/eltrackgen_1.png

**8. Far view and skyline cut off at 425 m** (J04, class B, 5x3=15) → struct-dependents
- Seen: 3 famous views probed (東京スカイツリー from its own foot, レインボーブリッジ from お台場, 丸の内 towers)
- All Tokyo: everywhere; the middle quality shows nothing beyond 425 m (low 325 m, high 565 m)
- Cause: js/config.js QUALITY.mid: viewRadius 380, fogNear 225, fogFar 425; js/sky.js measures the fog in three dimensions (`length(vFogP)`), so height is fogged like distance.
- Places: 東京スカイツリー 35.71009,139.81051 city/sheets/skytree.jpg; お台場海浜公園 35.62930,139.77531 city/deep/od_bridge.png; 東京駅 丸の内 35.68080,139.76500 city/deep/gst_front.png

**9. Far buildings as sky-blue cut-outs in front of clouds** (J12, class D, 5x3=15) → roadmap-10
- Seen: 4 places in the city round; also in the rail pictures of 東京, 品川, 汐留
- All Tokyo: wherever a tower 300 to 425 m away stands before a cloud: the whole centre
- Cause: js/sky.js: the fog mixes to `twSky()`, the sky WITHOUT clouds; the dome adds the clouds afterwards (line 72). Far buildings cover the clouds with clear-sky blue.
- Note: A few lines of shader; could be pulled forward. Goes together with J04.
- Places: 増上寺 → 東京タワー 35.65722,139.74974 city/deep/zojo_tower.png; 東京駅 丸の内 35.68080,139.76500 city/deep/gst_front.png; 東京駅 ホーム 35.68126,139.76670 rail/sheets/tokyo.jpg

**10. White rectangles all over every flat roof** (J03, class A, 5x3=15) → roadmap-6
- Seen: in every picture from above where the photo textures of PLATEAU are missing (own observation; not counted by the finders): 明治神宮, 東京ドーム, 大橋, 品川, 滝本, 京島
- All Tokyo: all of Tokyo wherever the roof is generated
- Cause: js/textures.js, about line 613: layer ROOF_FLAT is an 8 m tile with four painted "rooftop units"; js/meshers.js and js/plateauworker.js use it for every flat roof whatever its size or use.
- Note: Small change with a large effect; could be pulled forward.
- Places: 明治神宮 35.67534,139.69941 city/deep/meiji_r5.png; 大橋ジャンクション 35.65108,139.68797 join/p_ohashi.png; 品川駅 (above) 35.62867,139.73917 rail/sheets/shinagawa.jpg

**11. Eaves, gates and overhangs of big buildings filled down to the ground** (J11, class C, 3x4=12) → roadmap-9
- Seen: 浅草寺 宝蔵門 and 本堂, 増上寺 三解脱門 and 大殿, 大円寺, 築地本願寺, 東京ビッグサイト, 都庁 colonnade
- All Tokyo: every temple, shrine and hall with a LOD2 model: some hundred
- Cause: PLATEAU LOD2 (made from the air) has no undersides: every roof edge goes straight down. js/plateau.js opens only where a street crosses.
- Places: 浅草寺 宝蔵門 35.71386,139.79668 city/deep/senso_mon.png; 増上寺 三解脱門 35.65704,139.75040 city/deep/zojo_sanmon.png; 東京ビッグサイト 35.62991,139.79414 city/sheets/bigsight.jpg

**12. Utility poles and wires where the cables lie underground** (J13, class A, 3x4=12) → roadmap-8
- Seen: 9 places: 羽田, 丸の内, 都庁, お台場, 晴海, 汐留, 天王洲, 青山霊園, 東京タワー前; doubtful 歌舞伎町
- All Tokyo: the small streets of 千代田, 中央, 港 and the bay area: some hundred km (guess)
- Cause: js/props.js about line 1427: poles for every street of class minor or tertiary, no exception.
- Places: 羽田空港 第2ターミナル 35.55078,139.78620 city/sheets/haneda2.jpg; お台場 35.62790,139.77170 city/sheets/odaiba.jpg; 天王洲 35.62240,139.74900 city/sheets/tennozu.jpg

**13. Opened station is a tunnel between blank walls** (J14, class C, 3x4=12) → roofs
- Seen: 7 of 42 stations: 町田, 下高井戸, 東京, 上野, 駒込, 国分寺, 三鷹
- All Tokyo: 50 to 100 stations
- Cause: js/cutout.js `closings` / `planOpening`: the opening is cut along each track and every cut face is closed with a plain liner; platforms between the tracks stay solid.
- Places: 下高井戸駅 35.66614,139.64160 rail/sheets/shimotakaido.jpg; 町田駅 35.54207,139.44543 rail/sheets/machida.jpg; 東京駅 35.68126,139.76670 rail/sheets/tokyo.jpg

**14. Pavement roofs and raised walkways are solid walls** (J16, class C, 4x3=12) → struct-shapes
- Seen: pavement roofs: 3 blocks probed on 雷門通り; walkways: 品川セントラルガーデン, 都庁, 天王洲
- All Tokyo: pavement roofs in the order of a hundred streets, walkways some hundred (guesses)
- Cause: PLATEAU pulls every roof and deck down to the ground; js/plateau.js `_survey` opens a low roof only with 55 % street or footway under it. Pavements are not ways of their own in the map.
- Note: The pavement roofs need the post builder of wt-roofs (js/roofs.js): take it from there.
- Places: 浅草 雷門通り 35.71073,139.79669 city/deep/kaminari_ar.png; 品川セントラルガーデン 35.62741,139.74144 city/deep/shinagawa_r0.png; 都庁 都民広場 35.69010,139.69267 city/sheets/tocho.jpg

**15. Part of a building hangs in the air over the way** (J17, class C, 3x4=12) → roofs
- Seen: 47 cases without support, 10,289 m2, at 54 places; 19 more hardly carried; small boxes over the tracks of 東京 (3)
- All Tokyo: about 60 stations
- Cause: js/plateau.js cut kind 3 with js/cutout.js: everything below the clearance is removed over the whole strip, no column is left at its edges.
- Note: The boxes at 東京 stand over sheds that are all cut (kind 3); that they are left-over roof pieces of these is likely, not proved.
- Places: 新橋 35.66555,139.75949 air/pics/all/cutpart_1.png; 立川南口 35.69611,139.41227 air/pics/all/cutpart_3.png; 有明 35.63454,139.79333 air/pics/all/cutpart_2.png

**16. Landmarks as plain boxes** (J10, class C, 2x5=10) → roadmap-9
- Seen: 12 famous ones: 明治神宮 (and its 大鳥居 as a brick house), 東京ドーム, 安田講堂, 日本武道館, 代々木第一体育館, 江戸東京博物館, 皇居 gate, 浅草寺 五重塔, 自由の女神, 東京タワー, 国会議事堂 (top), 大橋ジャンクション (ring)
- All Tokyo: every landmark in LOD1 districts, and every tower, torii, statue and dome also in LOD2: some hundred
- Cause: data/plateau.json has LOD1 there, js/plateauworker.js puts a generated facade on it; LOD2 closes everything that is lattice, arch or round. 大橋: PLATEAU has no model for the ring (roof share 0.03 of 9,710 m2, measured), so js/meshers.js builds the map outline as offices 19.5 m high.
- Note: 大橋 was reported as "two buildings in one footprint": measured, it is not.
- Places: 明治神宮 大鳥居 35.67375,139.70012 city/deep/meiji_ootorii.png; 東京ドーム 35.70560,139.75189 city/deep/dome_air.png; 東京タワー 35.65858,139.74542 city/sheets/tower.jpg

**17. Covered shopping streets are open to the sky** (J15, class B, 2x5=10) → roofs
- Seen: 5 of 5: 中野サンモール, ハッピーロード大山, 吉祥寺サンロード, 阿佐ヶ谷パールセンター, 武蔵小山パルム
- All Tokyo: a few dozen arcades (from memory)
- Cause: Neither PLATEAU nor the map tile holds them, and nothing builds one. Only a few exist as models (大森ミルパ 13111:263#395, 新御徒町 佐竹 13106:315#66, 蒲田 13111:64#344).
- Note: アメ横 is open in reality: no error.
- Places: 中野サンモール 35.70700,139.66575 rail/p/c_arc_sunmall.png; ハッピーロード大山 35.74912,139.70002 rail/p/c_arc_happy.png; 武蔵小山パルム 35.61900,139.70650 rail/p/c_arc_palm.png

**18. Monorail and ゆりかもめ as a ballasted railway on a slab** (J18, class C, 2x4=8) → struct-shapes
- Seen: 5 of 5 places (多摩センター, 多摩動物公園, 天王洲アイル, 汐留, 台場)
- All Tokyo: 東京モノレール, 多摩モノレール, ゆりかもめ and probably 日暮里・舎人ライナー: about 60 km
- Cause: js/tileworker.js classifies every track as `rail` or `transit`; js/meshers.js `layTrack` draws the same bed for both.
- Note: The trains on it belong to struct-dependents.
- Places: 天王洲アイル駅 35.62274,139.75079 rail/sheets/tennozu.jpg; 多摩センター駅 35.62394,139.42287 rail/sheets/tamacenter.jpg; 汐留駅 35.66292,139.75998 rail/sheets/shiodome.jpg

**19. Elevated station box without columns and stairs** (J19, class C, 2x4=8) → struct-shapes
- Seen: 3 of 5 stations of these lines: 多摩センター, 台場, 汐留
- All Tokyo: 20 to 35 stations
- Cause: js/plateau.js `_passages` opens the whole street strip under it; the piers of the line are not known to the game today.
- Places: 多摩センター駅 35.62394,139.42287 rail/sheets/tamacenter.jpg; 台場駅 35.62589,139.77141 rail/sheets/daiba.jpg; 汐留駅 35.66292,139.75998 rail/sheets/shiodome.jpg

**20. Shed or shelter as a block of flats or a shop** (J23, class A, 2x4=8) → roofs
- Seen: 3 seen: 福生 (five storeys on the platform), 町屋駅前 (two platforms); shelters at 赤羽; 0 of 14 other tram stops
- All Tokyo: 10 to 40 places
- Cause: js/tileworker.js guessHeights: no height and no type in the map tile, so the height of the neighbours is taken.
- Places: 福生駅 35.74194,139.32769 rail/sheets/fussa.jpg; 町屋駅前 (1) 35.74274,139.78099 rail/p/c_machi_side.png; 町屋駅前 (2) 35.74283,139.78092 rail/p/c_machi_side2.png

**21. Public street runs into a closed real building** (J24, class C, 2x4=8) → roofs
- Seen: 54 cases, 583 m, at 48 places
- All Tokyo: about one per square kilometre of built-up area together with J06, so of the order of 1,000 (rough)
- Cause: js/plateau.js `_survey` / `_passages`: opened only where the map way passes the tests of length and share; heights of ramps are not known (some of these streets run over or under the model).
- Note: Service roads (246 cases) are mostly real garage entrances: only the bus stations of 東京八重洲, バスタ新宿 and 上野 deserve a look.
- Places: 新富町 35.67184,139.77202 air/pics/all/streetreal_2.png; 大森海岸 35.58862,139.73584 air/pics/all/streetreal_3.png; 汐留 35.66175,139.76153 air/pics/all/streetreal_4.png

**22. Vending machines, trees, poles, signals inside real buildings** (J20, class D, 4x2=8) → roadmap-8
- Seen: 556 cases: vending machines 259 at 189 places, trees 147, poles 105, signals 33, station signs 9, lamps 3; 19 trees through a roof
- All Tokyo: some 4 per square kilometre and kind in built-up Tokyo; mostly invisible, i.e. missing from the street
- Cause: js/props.js `makeQueries` / `buildingAt` know only the outlines of the map, not the real models (which arrive later and differ by some metres).
- Note: Most cases are hidden in the walls and cannot be photographed; the picture at 桜橋 shows hardly anything.
- Places: 品川 35.62876,139.74049 air/pics/all/through_1.png; 田町 35.64489,139.74822 air/pics/all/through_2.png; 桜橋 35.71742,139.80437 air/pics/all/tree_1.png

**23. Cemeteries are empty fields** (J21, class B, 2x4=8) → roadmap-8
- Seen: 4 of 4: 青山, 谷中, 雑司ヶ谷, 多摩
- All Tokyo: every cemetery
- Cause: js/tileworker.js LU_KINDS cemetery = 3 gives a ground surface only; js/props.js has nothing for it.
- Places: 青山霊園 35.66558,139.72204 city/sheets/aoyama.jpg; 谷中霊園 35.72500,139.77050 city/deep/yanaka_cem.png; 雑司ヶ谷霊園 35.72200,139.71850 city/deep/zoshigaya_cem.png

**24. Ceiling too low over the rails** (J22, class C, 3x2=6) → roofs
- Seen: 102 cases, 9.7 km of track, 95 places (79 stations); 4 of 9 pictures show it: upper estimate
- All Tokyo: at most 80 stations
- Cause: js/plateau.js clearance = ground + CANOPY_CLEAR 4.6 m, measured from the ground, not from the rails on their viaduct or bed.
- Note: wt-roofs already measures from the rails for ground tracks and decks of bridges.
- Places: 葛西臨海公園 35.64433,139.86169 air/pics/all/low_4.png; 新高島平 35.79024,139.65414 air/pics/y/y_low_5.png; 旗の台 35.60492,139.70236 air/pics/y/y_low_8.png

**25. Straight bright hairlines in dark ground** (J27, class D, 3x2=6) → bug-now
- Seen: 江戸川公園, 明治神宮, 砧公園, 芝公園, 御岳 and 清滝
- All Tokyo: most woods and hillsides
- Cause: Ground mesh of js/meshers.js: the light base surface shows between two pieces of the wood surface. Probably edges that do not share their vertices (T-junctions); not proved. Where the pieces meet at a cell border it is the same.
- Note: Quick help: colour the base surface like the wood on it.
- Places: 江戸川公園 35.71265,139.72314 city/sheets/_line.jpg; 滝本 35.79608,139.16125 rail/p/mitake_5.png; 江戸川公園 (second view) 35.71260,139.72320 city/deep/bunkyo_r4.png

**26. House sunk into the slope** (J25, class C, 2x3=6) → struct-walls
- Seen: 3 places in the hills: 多摩動物公園, 滝本, 清滝
- All Tokyo: common on slopes; not counted
- Cause: js/meshers.js gives a generated house one base height; the hillside is not levelled for it.
- Places: 多摩動物公園駅 35.64911,139.40450 rail/p/tamadobutsu_2.png; 滝本駅 35.79608,139.16125 rail/p/takimoto_5.png; 清滝駅 35.63111,139.26667 rail/sheets/kiyotaki2.jpg

**27. Track or road at the wrong level: hump, viaduct at a ground station** (J29, class C, 2x3=6) → struct-heights
- Seen: 代田橋 (lane lines in zigzag), 千歳烏山 (tracks on a deck 3.5 m up, level crossing lost)
- All Tokyo: street under the 首都高 with a hump of the deck in it: 256 places, 5.6 km by the structure data; 千歳烏山: this section of 京王線 only
- Cause: 代田橋: elevation tiles contain parts of the expressway deck, js/terrain.js and the street heights follow them (open issues 10c, 16). 千歳烏山: the map marks the track as bridge, js/tracks.js lifts it by the rule of 3.5 m.
- Places: 代田橋 35.67232,139.65994 air/pics/y/y_warp2.png; 千歳烏山駅 35.66801,139.60085 rail/sheets/karasuyama.jpg; 代田橋 (car) 35.67247,139.66013 air/pics/x/x_carout.png

**28. Generated building hangs low over the ground** (J26, class A, 1x4=4) → roofs
- Seen: 6 cases, 2,032 m2: 梅屋敷 800 m2 at 1.6 m, 片倉 638 and 531 m2 at 3 m
- All Tokyo: a handful of stations
- Cause: js/tileworker.js lines 769 and 826: `render_min_height` of the map (at least 2.7 m) counts from the ground at the base of the building, not from the viaduct it belongs to; 1.6 m is what is left where the ground rises. Read from the code (these footprints are far too wide for the only other lifting rule, line 1318), not measured on the object.
- Places: 梅屋敷 (from the street) 35.56714,139.72840 air/pics/x/x_ume.png; 片倉 35.63953,139.34047 air/pics/all/genplate_2.png; 梅屋敷 35.56714,139.72840 air/pics/all/genplate_1.png

**29. Wood ends along a dead straight edge** (J28, class D, 2x2=4) → bug-now
- Seen: 2 places: 新宿御苑 (about 100 m), 代々木公園
- All Tokyo: not estimated
- Cause: Not traced. js/tileworker.js takes `landcover` class wood as polygons; the outline there has only 30 points and ends at the border of the map tile, so either the generalised outline or the neighbouring tile without its part is the reason.
- Places: 新宿御苑 35.68530,139.71225 city/deep/gyoen_dark.png; 代々木公園 35.66900,139.70050 city/deep/yoyogi_out.png; 新宿御苑 (sheet) 35.68530,139.71000 city/sheets/gyoen.jpg

**30. Real building ends in the air above a railway cutting** (J30, class D, 1x3=3) → bug-now
- Seen: 日暮里 clearly, 川井 partly; the detector number (120) is an upper bound and mostly not an error
- All Tokyo: a few dozen along cuttings (guess)
- Cause: Found: js/plateau.js line 895 `_ground()` reads the lattice of the cell (`c.lat.heightAt`), not `world.terrainY`, which also knows the cut beds of the tracks (`c.beds`). At 日暮里 13118:3#261 the skirt was measured on 15.6 to 16.4 m, the drawn bank lies at 10.3 to 15.6 m.
- Note: The same reading was corrected by wt-roofs for the rails (`_railsAt`); take care to merge.
- Places: 日暮里 35.72868,139.76936 air/pics/y/y_nip.png; 川井 35.81328,139.16307 air/pics/y/y_kawai.png; 日暮里 (from the street side) 35.72868,139.76936 join/p_nippori_float.png

**31. Building that has been pulled down** (J31, class C, 1x3=3) → roofs
- Seen: 1 certain: 東村山
- All Tokyo: every rebuilt station and building since 2020 to 2023; needs a list
- Cause: PLATEAU data of 2020 to 2023.
- Places: 東村山駅 35.76047,139.46591 rail/sheets/higashimurayama.jpg; 東村山 (sheds) 35.76010,139.46560 air/pics/all/whole_1.png; 東村山 (without PLATEAU) 35.76047,139.46591 rail/sheets/higashimurayama_p0.jpg

## Thrown out

- Floating equipment at 新宿, slab at 新宿南口, bars at 品川 (rail-019, 023, 024): Probe: the camera stood inside the outline of a closed, uncut real model (131 x 87 m, 197 x 141 m, cut kind "uncut"; at 品川 in a partly cut one). From inside, the walls and the roof are not drawn and only the roof fittings remain. The real error is J05: tracks run into a closed building.
- White beams at 晴海フラッグ (city-14): Same: the camera is inside the outline of model 0 (118 x 99 m, 4 m high, uncut). The finder blamed js/cutout.js; the model is not cut. Open: whether this large low outline is right over the park.
- Two buildings in one footprint at 大橋 (rail-074): Measured: PLATEAU covers 3 % of the ring, there is only the generated one. The wrong look stays, in J10.
- "Floating building" at Cocoon Tower, 国立競技場, 歌舞伎座タワー, and generated 56 m2 at めじろ台, 西荻窪, 原宿: True overhangs, and small houses on a roof. Looked at: right.
- Detector kinds "hole", "gap", "pedestrian in water / off", "car off", "sunk" (赤羽, 汐留, 代々木公園): Pictures show nothing wrong or nothing visible.
- Interior views of 江戸東京博物館 and 豊洲: Camera inside a solid.
- Service roads into real buildings (246 + 43 cases): Mostly true garage entrances; a few bus stations noted in J24.
- Doubled houses at 檜原, 奥多摩, 青梅: Only while the real models load.
- アメ横 without a roof: It is open in reality.

## By owner

- roofs: J01, J05, J06, J14, J17, J15, J23, J24, J22, J26, J31
- struct-heights: J29
- struct-shapes: J07, J16, J18, J19
- struct-levels: J09
- struct-walls: J08, J25
- struct-dependents: J04
- bug-now: J27, J28, J30
- roadmap-6: J02, J03
- roadmap-8: J13, J20, J21
- roadmap-9: J11, J10
- roadmap-10: J12

## What the audit did not cover

- Causes were found by reading the code; measured in the running game were only J30 (日暮里), the ring of 大橋 in J10 and the cameras inside closed models (J05, 晴海).
- Tracks and streets between stations: the air sweep covers 300 m squares at 650 stations and 150 other places, 56.8 km2 of about 1,000 km2 built up.
- Station insides and undergrounds; night, rain; walking on decks (nobody checked where one can walk, only what one sees).
- Moving things: trains, buses, people were judged only by chance. Whether they touch structures was not measured, except for cars and people off the ground.
- Hills and islands: 檜原, 奥多摩, 青梅, 高尾 with 1 to 2 places each; islands not at all.
- Quality of the photo walls of PLATEAU at eye level: they are smeared at almost every place with photos (銀座, 赤羽, 晴海, 青梅 green walls). No finder counted it, it is no wrong shape, but it is very visible in the ordinary picture. Belongs to item 6.
- Trees as faceted balls and people as simple figures: known, not an error of shape in the sense of this audit; item 8.
- "Real" descriptions marked by the finders as from memory were not checked again against photographs; where Wikipedia was used, the link is in rail/findings.ndjson.
- Not proved: cause of J27 and J28, the origin of the boxes over the tracks at 東京 (J17), the slabs at 毛利庭園 (J09).
- Estimates for all Tokyo are marked as guesses where they are. The order uses points given by eye: frequency 1 to 5 times visibility 1 to 5; it is a judgement, not a measurement.

## Files

- /tmp/claude-0/s/543019230490/scratchpad/audit/findings.json (the same for machines), /tmp/claude-0/s/543019230490/scratchpad/audit/for-<owner>.md (11 files, with the real thing and the check)
- /tmp/claude-0/s/543019230490/scratchpad/audit/join/: gen.py (writes all of these), probe.js, probe2.js, probe3.js, a.ndjson, p2.json, p_*.png, LOG.md
- structure data notes: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md
