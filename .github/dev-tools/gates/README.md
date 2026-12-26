# Test programs of the release gates (copies)

Scratch programs of the agents that built, reviewed and checked roadmap items 1 to 4, kept here because the scratch area
of the build machine can be lost. Nothing in this folder is deployed or used by the game.

- Folder name = place in the scratch area: `gate_tools` was `<scratch>/gate/tools`, and so on. The programs contain absolute paths of
  the scratch area; put them back there, or change the paths.
- `tools` shot.js (one picture), live3.js (touch walk on the published site)
- `gate_tools` boot matrix, controls, ramming, street bot, travel by list and map, train ride, saving, outages, memory (`g.js` = harness)
- `tv_tools` last release gate (2026-12-25): `env.sh` first, `ROOT` chooses the checkout, `a3.sh` boots, `a4.sh` street bot, `a6.sh` regression, `pics.js` pictures, `xp.sh` crossings
- `tw_tools` water, decks, tracks; `tg_tools` ground; `tb_tools` real buildings; `td_tools` cars, trains, people, props
- `fg_tools` streets and banks, `fxt_tools` tracks, fences, clearances, piers, `fm_tools` opened models, camera, `fl_tools` + `fl_prof` loading, start cost, longest steps
- `rf_tools`, `rw_tools` the reviewers' own measurements (fidelity, walking)

- `air-sweep` part of every release gate from 2026-12-25 on: does anything hang in the air? See its README (usage and baseline numbers)

Run with `NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)`.
