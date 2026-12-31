# Review of round-2 cars (1d8f298) and camera (d277a4f)  -- started Thu Dec 31 01:39:11 UTC 2026
- Both diffs read. Paper risk (cars): a car held for lack of room has no time-out at a junction without signals ('inside' branch in _way) and c.stuck does not count it, so a ring could never clear. To test by long node runs.
- Tool: review/rv.mjs = copy of stand.mjs + extra counts
- both branches merge on 116e3dd without conflict (own worktree review/m, removed at the end); browser runs use the merged tree
## cars, own runs (rv.mjs, seeds 31-33 x 600 s, 18 cars; 41 x 1800 s, 28 cars; base rally-13 / changed)
== scramble 18  rally-13
{'walk': 105.7, 'stop': 162.5, 'dark': 0, 'onRed': 115, 'late': 112, 'cleared': 0, 'cars': 17.7, 'mean_v': 4.32, 'standing': 0.395, 'km_min': 4.593, 'linesPerMin': 20.9, 'tripsPerMin': 47.4, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 310, 'jerk4': 177, 'maxdrop': 11.6, 'longest': 36.03333333333385, 'where': '31 1200 15 -5850 2392', 'over60': 0, 'over180': 0, 'clash': 42.5}, 'PLrun': None, 'ms': 0.0312}
== scramble 18  rally-r2-cars
{'walk': 0, 'stop': 18.4, 'dark': 0, 'onRed': 1, 'late': 0, 'cleared': 0, 'cars': 17.8, 'mean_v': 3.97, 'standing': 0.427, 'km_min': 4.231, 'linesPerMin': 21.3, 'tripsPerMin': 47.3, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 126, 'jerk4': 41, 'maxdrop': 11, 'longest': 42.73333333333347, 'where': '33 12982 4 -6114 2406', 'over60': 0, 'over180': 0, 'clash': 27}, 'PLrun': None, 'ms': 0.0453}
== showadori 18  rally-13
{'walk': 0, 'stop': 21.8, 'dark': 0, 'onRed': 20, 'late': 19, 'cleared': 0, 'cars': 17.8, 'mean_v': 4.93, 'standing': 0.294, 'km_min': 5.254, 'linesPerMin': 14.5, 'tripsPerMin': 36.6, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 151, 'jerk4': 73, 'maxdrop': 13.3, 'longest': 36.03333333333385, 'where': '32 1142 8 6 1310', 'over60': 0, 'over180': 0, 'clash': 53.5}, 'PLrun': None, 'ms': 0.0309}
== showadori 18  rally-r2-cars
{'walk': 0.9, 'stop': 11.4, 'dark': 0.5, 'onRed': 28, 'late': 24, 'cleared': 0, 'cars': 17.7, 'mean_v': 4.88, 'standing': 0.297, 'km_min': 5.201, 'linesPerMin': 14.1, 'tripsPerMin': 35, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 127, 'jerk4': 55, 'maxdrop': 13.6, 'longest': 35.433333333333884, 'where': '33 10021 7 -112 1526', 'over60': 0, 'over180': 0, 'clash': 6.5}, 'PLrun': None, 'ms': 0.0389}
== setagaya 18  rally-13
{'walk': 9.7, 'stop': 38, 'dark': 1.6, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.8, 'mean_v': 4.8, 'standing': 0.303, 'km_min': 5.124, 'linesPerMin': 14.4, 'tripsPerMin': 32.1, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 182, 'jerk4': 35, 'maxdrop': 8.4, 'longest': 36.03333333333385, 'where': '31 6198 12 -10331 3805', 'over60': 0, 'over180': 0, 'clash': 8}, 'PLrun': None, 'ms': 0.031}
== setagaya 18  rally-r2-cars
{'walk': 0, 'stop': 31.7, 'dark': 0.7, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.8, 'mean_v': 4.67, 'standing': 0.326, 'km_min': 4.989, 'linesPerMin': 13.9, 'tripsPerMin': 31.2, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 139, 'jerk4': 19, 'maxdrop': 8.2, 'longest': 35.433333333333884, 'where': '33 14826 15 -10533 4009', 'over60': 0, 'over180': 0, 'clash': 9}, 'PLrun': None, 'ms': 0.0396}
== yanaka 18  rally-13
{'walk': 0, 'stop': 0, 'dark': 0, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.4, 'mean_v': 5.67, 'standing': 0.082, 'km_min': 5.907, 'linesPerMin': 0, 'tripsPerMin': 0, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 52, 'jerk4': 14, 'maxdrop': 7.5, 'longest': 35.700000000000536, 'where': '33 4650 11 -308 -5076', 'over60': 0, 'over180': 0, 'clash': 8}, 'PLrun': None, 'ms': 0.0453}
== yanaka 18  rally-r2-cars
{'walk': 0, 'stop': 0, 'dark': 0, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.3, 'mean_v': 5.62, 'standing': 0.074, 'km_min': 5.846, 'linesPerMin': 0, 'tripsPerMin': 0, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 32, 'jerk4': 8, 'maxdrop': 7.5, 'longest': 35.700000000000536, 'where': '33 4650 11 -308 -5076', 'over60': 0, 'over180': 0, 'clash': 10.5}, 'PLrun': None, 'ms': 0.0476}
== ebisu 28  rally-13
{'walk': 263, 'stop': 300.9, 'dark': 0.9, 'onRed': 28, 'late': 26, 'cleared': 0, 'cars': 27.6, 'mean_v': 4.53, 'standing': 0.317, 'km_min': 7.509, 'linesPerMin': 30.3, 'tripsPerMin': 70.1, 'still': {}, 'stuck': 2, 'RV': {'jerk2': 545, 'jerk4': 273, 'maxdrop': 13.7, 'longest': 36.03333333333385, 'where': '41 16177 14 -5078 3591', 'over60': 0, 'over180': 0, 'clash': 167}, 'PLrun': None, 'ms': 0.0459}
== ebisu 28  rally-r2-cars
{'walk': 8.4, 'stop': 29, 'dark': 4.6, 'onRed': 89, 'late': 4, 'cleared': 84, 'cars': 27.7, 'mean_v': 4.57, 'standing': 0.306, 'km_min': 7.593, 'linesPerMin': 30.2, 'tripsPerMin': 70.2, 'still': {}, 'stuck': 2, 'RV': {'jerk2': 349, 'jerk4': 141, 'maxdrop': 12.2, 'longest': 35.40000000000055, 'where': '41 27811 18 -5033 3808', 'over60': 0, 'over180': 0, 'clash': 39.5}, 'PLrun': None, 'ms': 0.0567}
== scramble 28  rally-13
{'walk': 236, 'stop': 309, 'dark': 0, 'onRed': 166, 'late': 161, 'cleared': 0, 'cars': 27.5, 'mean_v': 4.25, 'standing': 0.394, 'km_min': 7.02, 'linesPerMin': 31.4, 'tripsPerMin': 70.3, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 501, 'jerk4': 276, 'maxdrop': 11, 'longest': 36.03333333333385, 'where': '41 11556 22 -5878 2155', 'over60': 0, 'over180': 0, 'clash': 60}, 'PLrun': None, 'ms': 0.0523}
== scramble 28  rally-r2-cars
{'walk': 0, 'stop': 51.2, 'dark': 0, 'onRed': 2, 'late': 0, 'cleared': 0, 'cars': 27.6, 'mean_v': 4.01, 'standing': 0.412, 'km_min': 6.63, 'linesPerMin': 29.7, 'tripsPerMin': 66.5, 'still': {}, 'stuck': 2, 'RV': {'jerk2': 243, 'jerk4': 74, 'maxdrop': 11.4, 'longest': 44.63333333333336, 'where': '41 17781 27 -6003 2625', 'over60': 0, 'over180': 0, 'clash': 68.5}, 'PLrun': None, 'ms': 0.0637}
== setagaya 28  rally-13
{'walk': 0, 'stop': 53, 'dark': 3, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 27.7, 'mean_v': 4.59, 'standing': 0.319, 'km_min': 7.618, 'linesPerMin': 21.5, 'tripsPerMin': 47.2, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 294, 'jerk4': 44, 'maxdrop': 9.4, 'longest': 36.03333333333385, 'where': '41 6836 6 -10320 4155', 'over60': 0, 'over180': 0, 'clash': 11.5}, 'PLrun': None, 'ms': 0.0306}
== setagaya 28  rally-r2-cars
{'walk': 0, 'stop': 74.9, 'dark': 4.7, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 27.7, 'mean_v': 4.58, 'standing': 0.322, 'km_min': 7.599, 'linesPerMin': 20.9, 'tripsPerMin': 45.8, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 344, 'jerk4': 44, 'maxdrop': 9.3, 'longest': 36.03333333333385, 'where': '41 16816 14 -10278 3826', 'over60': 0, 'over180': 0, 'clash': 20.5}, 'PLrun': None, 'ms': 0.0412}
ALLDONE
- soshigaya (no signals), base/changed:
== soshigaya 18  rally-13
{'walk': 0, 'stop': 0, 'dark': 6.9, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.5, 'mean_v': 6.32, 'standing': 0.001, 'km_min': 6.625, 'linesPerMin': 0, 'tripsPerMin': 9.6, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 38, 'jerk4': 21, 'maxdrop': 9.4, 'longest': 1.466666666666668, 'where': '32 2110 6 -14342 4047', 'over60': 0, 'over180': 0, 'clash': 4.5}, 'PLrun': None, 'ms': 0.0435}
== soshigaya 18  rally-r2-cars
{'walk': 0, 'stop': 0, 'dark': 5, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.5, 'mean_v': 6.29, 'standing': 0.004, 'km_min': 6.596, 'linesPerMin': 0, 'tripsPerMin': 9.8, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 37, 'jerk4': 20, 'maxdrop': 9.4, 'longest': 30.566666666667345, 'where': '31 3501 0 -13996 4391', 'over60': 0, 'over180': 0, 'clash': 2.5}, 'PLrun': None, 'ms': 0.0368}
== soshigaya 28  rally-13
{'walk': 0, 'stop': 0, 'dark': 29.8, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 27.1, 'mean_v': 6.25, 'standing': 0.001, 'km_min': 10.154, 'linesPerMin': 0, 'tripsPerMin': 14.3, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 188, 'jerk4': 79, 'maxdrop': 9.5, 'longest': 2.533333333333334, 'where': '51 80970 13 -14057 4129', 'over60': 0, 'over180': 0, 'clash': 28}, 'PLrun': None, 'ms': 0.0451}
== soshigaya 28  rally-r2-cars
{'walk': 0, 'stop': 0, 'dark': 33.4, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 27.1, 'mean_v': 6.22, 'standing': 0.003, 'km_min': 10.101, 'linesPerMin': 0, 'tripsPerMin': 14.2, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 207, 'jerk4': 95, 'maxdrop': 9.3, 'longest': 29.633333333333965, 'where': '51 4701 7 -13996 4391', 'over60': 0, 'over180': 0, 'clash': 15}, 'PLrun': None, 'ms': 0.0521}
ALLDONE
- one arm of 221 with a painted line is unknown to the cars (showa-dori world 148,1439: way ends in a ramp 3.7 m before the junction, junction is no point of it): 24 late passes in 1800 s, base 19 too => old gap, not a regression
- player standing on a crossing 60-240 s (scramble, ebisu; 3 seeds): never touched, cars wait at the line, queue clears after he leaves (both trees). 60-car setting (tool caps ~27): no car over 60 s. No lock found anywhere.
== scramble 18 5,60,240 rally-13
{'walk': 157, 'stop': 271.7, 'dark': 0, 'onRed': 53, 'late': 52, 'cleared': 0, 'cars': 17.7, 'mean_v': 4.56, 'standing': 0.372, 'km_min': 4.842, 'linesPerMin': 16.7, 'tripsPerMin': 37.3, 'still': {'over90': 6}, 'stuck': 0, 'RV': {'jerk2': 114, 'jerk4': 70, 'maxdrop': 10.9, 'longest': 160.79999999999345, 'where': '63 7201 15 -6049 2435', 'over60': 6, 'over180': 0, 'clash': 7}, 'PLrun': {'hit': 0, 'min': 2.4610203903391423}, 'ms': 0.0777}
== scramble 18 5,60,240 rally-r2-cars
{'walk': 4.2, 'stop': 26, 'dark': 0, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 17.8, 'mean_v': 3.57, 'standing': 0.49, 'km_min': 3.803, 'linesPerMin': 14.9, 'tripsPerMin': 34.3, 'still': {'over90': 15}, 'stuck': 0, 'RV': {'jerk2': 68, 'jerk4': 20, 'maxdrop': 10.8, 'longest': 222.49999999998994, 'where': '61 7668 7 -6053 2448', 'over60': 18, 'over180': 4, 'clash': 3}, 'PLrun': {'hit': 0, 'min': 9}, 'ms': 0.0752}
== ebisu 18 5,60,240 rally-13
{'walk': 35.8, 'stop': 47.8, 'dark': 0, 'onRed': 9, 'late': 9, 'cleared': 0, 'cars': 17.8, 'mean_v': 4.39, 'standing': 0.334, 'km_min': 4.698, 'linesPerMin': 17.7, 'tripsPerMin': 40.7, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 130, 'jerk4': 58, 'maxdrop': 12.4, 'longest': 36.03333333333385, 'where': '63 2700 1 -5392 3633', 'over60': 0, 'over180': 0, 'clash': 9.5}, 'PLrun': {'hit': 0, 'min': 0.518253495139357}, 'ms': 0.0933}
== ebisu 18 5,60,240 rally-r2-cars
{'walk': 0, 'stop': 7, 'dark': 0, 'onRed': 30, 'late': 2, 'cleared': 28, 'cars': 17.8, 'mean_v': 4.46, 'standing': 0.329, 'km_min': 4.765, 'linesPerMin': 16.7, 'tripsPerMin': 39, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 70, 'jerk4': 26, 'maxdrop': 12.1, 'longest': 35.900000000000524, 'where': '62 6145 13 -5147 3649', 'over60': 0, 'over180': 0, 'clash': 5}, 'PLrun': {'hit': 0, 'min': 0.6055421007234446}, 'ms': 0.0699}
== ebisu 60  rally-13
{'walk': 84.6, 'stop': 119.9, 'dark': 0, 'onRed': 14, 'late': 14, 'cleared': 0, 'cars': 27.7, 'mean_v': 4.34, 'standing': 0.347, 'km_min': 7.199, 'linesPerMin': 30.6, 'tripsPerMin': 71.3, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 273, 'jerk4': 157, 'maxdrop': 13.2, 'longest': 35.60000000000054, 'where': '71 15055 17 -5180 3661', 'over60': 0, 'over180': 0, 'clash': 39.5}, 'PLrun': None, 'ms': 0.0658}
== ebisu 60  rally-r2-cars
{'walk': 1.5, 'stop': 13.9, 'dark': 0, 'onRed': 38, 'late': 4, 'cleared': 33, 'cars': 27.6, 'mean_v': 4.49, 'standing': 0.33, 'km_min': 7.438, 'linesPerMin': 30.1, 'tripsPerMin': 70.7, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 159, 'jerk4': 66, 'maxdrop': 13.3, 'longest': 36.03333333333385, 'where': '71 18655 24 -5148 3649', 'over60': 0, 'over180': 0, 'clash': 17}, 'PLrun': None, 'ms': 0.074}
== yanaka 60  rally-13
{'walk': 0, 'stop': 0, 'dark': 0, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 27, 'mean_v': 5.57, 'standing': 0.075, 'km_min': 9.012, 'linesPerMin': 0, 'tripsPerMin': 0, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 46, 'jerk4': 13, 'maxdrop': 8.9, 'longest': 35.53333333333388, 'where': '71 12670 6 -190 -4792', 'over60': 0, 'over180': 0, 'clash': 19}, 'PLrun': None, 'ms': 0.0477}
== yanaka 60  rally-r2-cars
{'walk': 0, 'stop': 0, 'dark': 0, 'onRed': 0, 'late': 0, 'cleared': 0, 'cars': 26.9, 'mean_v': 5.62, 'standing': 0.078, 'km_min': 9.07, 'linesPerMin': 0, 'tripsPerMin': 0, 'still': {}, 'stuck': 0, 'RV': {'jerk2': 39, 'jerk4': 7, 'maxdrop': 6.4, 'longest': 34.70000000000059, 'where': '71 4927 27 -361 -4850', 'over60': 0, 'over180': 0, 'clash': 16.5}, 'PLrun': None, 'ms': 0.0617}
ALLDONE
- FOUND: ebisu 1800 s seed 41 28 cars: ~70 passes over a painted stop line on red with walkers green ('own' rule, 20-35 m after first light), nodes -5282,3794 / -5268,3760 (rvc.mjs CL=1)
## camera, node (boomp.mjs = boom.mjs + pitch step per frame), joined then merged, aspect 0.46 / 2.16
== /tmp/claude-0/s/543019230490/scratchpad/rally/light13/review/cam_j13.js 0.46
PITCH n 11472 over .05/.1/.17: 99/37/2 reversals 42 steepest 1.15
   0.277 tokyo 0 154 -0.24 0.04 0 0 1.56
   0.206 soshigaya-okura 3 42 -0.24 -0.03 0 0 1.74
   0.167 ueno 4 159 0.2 0.37 1 0 0.54
   0.167 ebisu 7 217 0.2 0.37 1 0 0.97
   0.167 ebisu 0 43 -0.27 -0.1 1 0 2.06
SUM {"saw":0,"sjump":0,"turn":68,"jump":110,"eyes":2,"sside":0,"sup":0,"side":27,"up":65,"leap":53,"swing":7,"not":8,"thin":806,"n":11520,"ms":0.132,"tside":59,"tup":112,"tleap":112,"tplace":181,"tnot":46,"inn":5238,"feet":1999,"low":513,"feet0":979,"feet1":1020,"feet2":0,"down":346} feet by the length of the boom, 0.5 m each, by pitch [[0,0,160,267,325,222,5,0,0,0],[1,47,453,246,264,9,0,0,0,0]]
== /tmp/claude-0/s/543019230490/scratchpad/rally/light13/review/cam_j13.js 2.16
PITCH n 11472 over .05/.1/.17: 94/24/1 reversals 27 steepest 1.25
   0.201 tokyo 0 154 -0.26 -0.05 0 0 1.47
   0.167 ueno 4 164 1.03 1.2 1 0 0.85
   0.167 ueno 4 159 0.2 0.37 1 0 0.85
   0.167 ebisu 7 217 0.2 0.37 1 0 0.97
   0.167 ueno 4 154 0.47 0.3 1 0 1.97
SUM {"saw":0,"sjump":0,"turn":59,"jump":94,"eyes":2,"sside":0,"sup":0,"side":42,"up":58,"leap":50,"swing":5,"not":6,"thin":813,"n":11520,"ms":0.164,"tside":62,"tup":119,"tleap":96,"tplace":173,"tnot":53,"inn":4899,"feet":3026,"low":502,"feet0":1263,"feet1":1721,"feet2":42,"down":410} feet by the length of the boom, 0.5 m each, by pitch [[0,3,140,323,246,327,116,106,2,0],[1,41,560,364,453,302,0,0,0,0],[0,0,0,42,0,0,0,0,0,0]]
== /tmp/claude-0/s/543019230490/scratchpad/rally/light13/review/m/js/camera.js 0.46
PITCH n 11472 over .05/.1/.17: 157/40/1 reversals 88 steepest 1.15
   0.195 tokyo 0 154 -0.31 -0.11 0 0.08 1.4
   0.167 35.65950,139.70055 3 155 0.09 0.25 1 0.5 1.22
   0.167 ueno 4 159 0.2 0.37 1 0 0.54
   0.167 ebisu 0 219 0.15 0.31 1 0.55 1.16
   0.167 soshigaya-okura 3 107 -0.19 -0.03 1 0.32 1.44
SUM {"saw":0,"sjump":0,"turn":65,"jump":109,"eyes":2,"sside":0,"sup":0,"side":27,"up":69,"leap":54,"swing":4,"not":5,"thin":835,"n":11520,"ms":0.186,"tside":54,"tup":123,"tleap":111,"tplace":180,"tnot":31,"inn":5217,"feet":177,"low":62,"feet0":47,"feet1":130,"feet2":0,"down":519} feet by the length of the boom, 0.5 m each, by pitch [[0,0,31,12,3,1,0,0,0,0],[1,47,71,11,0,0,0,0,0,0]]
== /tmp/claude-0/s/543019230490/scratchpad/rally/light13/review/m/js/camera.js 2.16
PITCH n 11472 over .05/.1/.17: 192/32/0 reversals 80 steepest 1.25
   0.167 ueno 4 164 1.03 1.2 1 0 0.85
   0.167 ueno 4 160 0.37 0.53 1 0 0.85
   0.167 ebisu 7 218 0.4 0.56 1 0.03 0.98
   0.167 35.65950,139.70055 3 155 0.04 0.21 1 0.49 1.21
   0.167 ueno 4 158 0.37 0.2 2 0 0.12
SUM {"saw":0,"sjump":0,"turn":58,"jump":91,"eyes":2,"sside":0,"sup":0,"side":42,"up":59,"leap":50,"swing":3,"not":6,"thin":839,"n":11520,"ms":0.114,"tside":61,"tup":125,"tleap":96,"tplace":172,"tnot":4,"inn":4812,"feet":1453,"low":10,"feet0":600,"feet1":811,"feet2":42,"down":1088} feet by the length of the boom, 0.5 m each, by pitch [[0,3,167,277,95,50,4,2,2,0],[1,41,554,141,28,46,0,0,0,0],[0,0,0,42,0,0,0,0,0,0]]
DONE
- passes on red with walkers green, 2 seeds x 900 s, 18 cars (p5.out): ebisu 45 of 55 (trial own<18 m: 16 of 23, no lock, longest stand 36 s, lines/min 21.1->19.4); shimbashi, ginza, shinjuku 0; harumi 2; fuchu 0
## browser b1.log (merged tree): scramble feet 51->4, not shown walk 0/480, still 1/432; yurakucho feet 76->7, not shown walk 3->2, still 1/432; middle-of-lens covered 0/480+1/432, 1/480 (joined 2)+1/432; page errors 0
- walkin.js merged tree, rooms 2102-1 and 1314-2: 12 of 12 ways in and out, camera 3,200 places: behind wall/ceiling/thing 0; look ok; errors 0
## Verdict: no blocker. F1 own-light rule runs a painted red line at Ebisu (repair: 45 -> 18 m, tried); F2 showa-dori arm unknown to cars (old gap); F3 short stands on red (walkers red); F4 pitch steps lying doubled
worktree removed; scripts rv*.mjs, boomp.mjs and *.out/log kept in review/
