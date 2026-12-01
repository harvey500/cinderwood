# Cinderwood — Keep the Fire Alive

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/harvey500/cinderwood/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/harvey500/cinderwood/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete, original survival game that plays offline in a desktop browser from its own files. You are the keeper of the last fire in the Wildwood: gather wood and stone by day, build campfires, walls and torches, eat berries and hunted meat to stay fed, and hold off the wolves that come with the night. Survive 5 dawns to be rescued.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network requests: `game/index.html` plus its ES modules under `game/src/` is the whole game.

## Play

- **WASD / arrows** — move
- **Click / Space** — swing the axe: chop trees, mine rocks, pick berries, fight wolves
- **1 / 2 / 3** — choose Campfire / Wall / Torch, then click to place it
- **E** — eat (berries first, then meat — raw meat fills you up but costs a little health)
- **M** — mute

Day and night run on a 150-second cycle. Hunger drains constantly and faster at night; standing near a lit campfire heals you; wolves will not step into firelight. Wolves drop meat and fiber when beaten. Berries grow back at dawn.

## Files

- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to the output and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `game/index.html` — the page; `game/src/` is the game, one job per file:
  - `config.js` — all tuning numbers
  - `random.js` — seeded RNG (the world is reproducible from `?seed=`)
  - `world.js` — terrain generation, gathering, building placement
  - `input.js` — keyboard and mouse
  - `entities.js` — player, wolves, particles, floating labels
  - `audio.js` — synthesized WebAudio sound effects, no audio files
  - `render.js` — all drawing: world, day/night light, HUD
  - `shots.js` — deterministic screenshot scenes (`?shot=start|play|night|end`)
  - `main.js` — game loop and rules

## Screenshots

`?shot=start&seed=1` (title over the morning camp), `?shot=play&seed=1` (midday gathering), `?shot=night&seed=1` (night, campfire and wolves), `?shot=end&seed=1` (rescued at dawn).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
