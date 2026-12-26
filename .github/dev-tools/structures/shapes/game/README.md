# Checks of the shapes of viaducts, bridges and raised platforms in the game

For `js/spans.js`, `js/platforms.js`, `js/structures.js`. Nothing here is deployed. The paths inside point to the scratch folder they were
written in (the harness `gate/tools/g.js` with its cache of real responses, `ss/out/` for results): set them to yours.

Environment: `export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1`; `ROOT=<checkout>` chooses the tree that is served.
One browser at a time. Every tool writes one line of JSON per place, so a run that is cut off keeps what it has.

## In Node, without a browser

- `probe.mjs <x> <z> [r]`: what the shipped files hold around a place (decks, supports with their columns, source, flags).
  `ll.mjs <lat> <lon>` / `ll.mjs -w <x> <z>`: degrees and world metres.
- `flags.mjs`: census of the columns of all tiles by kind, source and flag. `plat.mjs`: the raised platforms of a station.
- `t_rooms.mjs <x> <z>`: plans and builds the spans of a cell of 248 m around a place and lists the rooms below (`roomsBelow`);
  `WAY=1` lays a street through it.
- `t_line.mjs <x> <z>`: the known answer for the rule that keeps columns off the centre line of a street (`offLine`): a street is laid
  through a column, one way (moved), both ways and narrow (moved), both ways and wide (stays), in a tunnel (stays).
  `t_abut.mjs <x> <z>`: an abutment with a street through it, on ground at the level of the deck (its box stays) and 2.4 m below
  (left out). `t_wall.mjs`: the wall pier of 新宿大ガード with a street through its last metres (trimmed) and through its middle (stays).
- `t_lmbox.mjs <key> <lat> <lon> …`: the pier boxes of a landmark bridge near places.

## In the browser

- `look.js <job.json>`: boots at each place of the job, waits until settled, writes draw calls, triangles, errors and a picture for
  each view. Options of a job: `turn` (eight directions), `still` (traffic hidden), `eval` (an expression run in the page),
  views `[x, y, z, tx, ty, tz]` or `{ "to": [x, y, z], "off": [dx, dy, dz] }` (from the player). Jobs: `boot3.json` (東京, 有楽町,
  日本橋, 中目黒), `set20.json` (the 21 places of the pictures), `m2_new.json` (the five places of the cost limits, eight directions),
  `rb.json` (レインボーブリッジ from the beach of お台場), `who.json` (what pushes a walker around a point: columns or fences).
- `mk.mjs <out.json> <tag> <name:lat:lon[:class[:nameRegexp]]> …`: writes a job with four views (eye level, from below, 60 m beside,
  from above) of the nearest support of that class. `sheet.py`: contact sheet of the pictures of a place.
- `ram.js <name> <lat> <lon> [count]`: runs with the real keyboard into boxes of `cell.columns` from a free side and looks after every
  frame (never deeper than 5 cm inside, free to walk back). `BREAK=1`: the known answer (the boxes taken away: everybody is found
  inside). `LM=1`: the piers of landmark bridges only.
- `pier.js <name> <lat> <lon>`: every column of the shipped files in the loaded cells against the nearest collision box, against the
  carriageways and tracks of the game (`cleared`: moved away or left out; `median`: in the middle of a two-way street; `onLine`: its box
  on the centre line of a one-way or narrow street, which the rule brings to 0).
- `steps.js <tag> <lat> <lon>`: phone profile, CPU four times slower: the longest calls on the main thread (`world._take`,
  `world._tick`, `plateau.update` with its parts, `structures.update` with its parts, `render`) during the start and six jumps of 120 m.
  `prof.py <file.cpuprofile>`: self time by file.
- `air_sweep.js`, `air_measure.js`, `j07.py`, `points_j07_60.json`: the detector of the shape audit for case J07 (decks that nobody
  carries) at its 60 places. Against the audit's own files: the sweep no longer reads fields the world has lost, it waits for the
  landmark bridges and lets them take one step after the camera has been moved (they are shown by where the camera stands); the
  detector counts the landmark meshes as carriers. `python3 -I j07.py <sweep.ndjson>` counts by the rule of the audit.

## Added in the second run

- `runner.sh`: runs the jobs `ss/q/*.sh` one after the other, lowest name first (one browser at a time on a shared machine); output of
  each in `ss/q/done/<name>.out`, `touch ss/q/STOP` ends it. A job that is added with a lower name runs next.
- `mk2.mjs <out.json> <tag> <name:lat:lon[:class[:nameRegexp[:kind]]]> …` and `eye.js <job.json>`: pictures from cameras that are found
  in the running game (places from which the target is really seen: eye level on both sides, from below, 55–70 m beside, from above;
  `extra`: cameras given as `[x, y, z, tx, ty, tz]`). `fx.json`: the two places of the street bots' findings. `sheet2.py`, `sheet3.py`:
  contact sheets.
- `what.js <lat> <lon> "<x,y,z,dx,dy,dz;…>"`: what a ray hits first (mesh, distance, normal, colour).
- `ramwall.js <name> <lat> <lon> [count]`: runs with the real keyboard into the lines that close the rooms under a viaduct, from a side
  with a free run; `INSIDE=n`: puts the walker into n closed rooms and looks whether he gets out, whether `isBlocked` is true there, and
  whether he stays out when he walks backwards (he does not where he left along the viaduct into the half metre between two rooms).
- `ram.js`: a walker that can step back less than 0.4 m is no longer called held at once: eight headings are tried from there
  (`way`: the first that gives 1.2 m).
- `room_probe.js <lat> <lon> <x> <z>`: the room lines and boxes within 9–12 m of a point and a map of 13 × 13 m of what pushes there.
  `stall_probe.js <lat> <lon> <x> <z> [r]`: the same for a place where a street bot stalls, with every line of `cell.barriers` (rooms
  have `bay`, walls and railings of other modules `run` or `y`) and the streets of the map there with their points.
- `room_walk.js <lat> <lon> <x> <z>`: puts the walker at a place (the middle of a closed room) and walks eight headings for 7 s each.
  `rescue_probe.js <lat> <lon> <x> <z> [r]`: the walker on every metre of a square; where he is wedged the rescue of js/player.js is
  called: it must free him to a place outside the closed rooms.
- `bents.js <lat> <lon> <x> <z> [r]`: the supports of the data within r m of a place: kind, source, flags of each column, whether the
  game has a collision box there, the streets of the map at its foot. `whose.js '<[[name, x, z, h], …]>'`: which deck of the game lies
  at a plate the J07 detector found (footway, railway, expressway, street; way or ring) and which mesh a ray from below meets.
  `xsec.js <lat> <lon> <x0> <z0> <x1> <z1> [step]`: a section through what is drawn along a line (rays from above, heights over the
  ground). `mk3.mjs`: the job `j07see` for `look.js` (views given as `{ at: [x, z, dx, dy, dz, h] }`: camera relative to a place and its
  ground, looking at h metres over it).
- `walkway_probe.js <lat> <lon> "x,z;x,z"`: the real models over a place and what the rule for walkways (js/deckcut.js) sees there.
- `plat2.mjs`, `plat3.mjs <x> <z> [r]`: heights along the platforms of the shipped data; every corner of a floor against its axis.
- `t_rooms.mjs`: `ROADS='[{"cls":"minor","width":3.2,"sidewalk":0,"pts":[x,z,x,z]}]'` lays real street lines through the cell (the two
  cases of the bots are in the log). `sum16.sh <root> [x0 z0]`: the triangles of the module over 16 cells (bodies, near part), to compare
  two trees without a browser.
- `m4_new_tokyo.json`: the cost job with 2.2 s of wait per direction (under load 0.9 s was shorter than a frame);
  `cost3.py <old.ndjson> <new.ndjson>`: the table, per direction. `calls.js <tag> <name> <lat> <lon>` and `calls_cmp.py <name> <tagOld>
  <tagNew>`: the draw calls of each direction by the name of the mesh (whose work a difference is).

Run 3:

- `t_signals.mjs`: known answers for js/signals.js in node (the mast beside its track and beyond a neighbouring one, the head towards the
  train that comes, the lit lamp of 3 and of 4, the arm of a signal bridge, the repeater, none in a tunnel or far from a track, the table whole).
- `sigtiles.mjs`: how many signals of the table lie in a map tile with structure shapes (only there the span builder runs).
  `sigcount.js [out.ndjson]`: walks to every signal in the running game and asks the builder, with the cell the game has there, whether it
  builds it. `sigshot.js <name> <x> <z> <heading> [side]`: three pictures of one signal (from the track before it, from beside it, from the ground).
- `t_rooms.mjs`: `POIS='[{"x":..,"z":..,"cls":"bicycle_parking","sub":"bicycle_parking","name":".."}]'` puts points of interest of the map
  into the cell and prints every room with the state `parked`.
- `maskat.js <lat> <lon> <x> <z> [r]`: a map in characters of where the ground is opened around a place (the mask of the cell on the main
  thread), and every record of the cell with a point near it (which stair, deck or wall the opening belongs to).
- The table of the signals itself is made in `../signals/` (`fetch.sh`, `slim.py`, `mk_signals.py`; the two answers of the map are kept there).

The street bot and the start cost are tools of earlier stages (`fxt/tools/pass_all.sh`, `cw/tools/startcost.js`).
