# Aurora Sheet — Championship Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/zqzqzq68/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/zqzqzq68/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match in the browser: you skip the teal Aurora stones
against the Ember club's planning skip. Static files only, no network,
no build step — open `game/index.html` in desktop Chrome and play.

## The game

- **Full match structure** — 4, 6, 8 or 10 ends, eight stones a side,
  hammer passing to the team that did not score, blank ends keeping the
  hammer, steals, and an extra end when tied.
- **Real stone physics** — rolling friction, handle-driven curl that
  sharpens as the stone slows, elastic stone-on-stone collisions with
  rolls and thin hits, hog-line and out-of-play removal, and the
  free-guard-zone rule for the first five stones of an end.
- **Sweeping that matters** — hold S or the mouse while your stone
  travels: the brush trail melts the pebble, carrying the stone farther
  and holding it straighter, exactly when a draw is dying or curling
  too much.
- **A planning opponent** — the Ember skip generates draws, guards,
  takeouts, taps, freezes and raises, simulates each through the same
  physics you play under, scores the resulting position, and throws the
  best idea with human error scaled by difficulty (rookie / club / pro).
- **Skip's tools** — a true-path aim predictor showing the curling line
  and resting spot, shot presets (guard / draw / takeout / freeze) with
  a suggested-weight tick, handle control, and a live counting readout.
- **Arena presentation** — pebbled ice, painted house, granite stones
  with team handles, sweepers and skips, crowd banks under aurora
  ribbons, and fully synthesised WebAudio sound (granite rumble, stone
  clacks, brush swishes) with no audio files.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Aim the delivery line |
| Q / E | Counter-clockwise / clockwise handle |
| Hold Space or mouse, release | Charge weight and deliver |
| Hold S or mouse while sliding | Sweep |
| 1–4 | Guard / draw / takeout / freeze presets |
| Arrow keys | Fine aim and weight |
| M | Mute · R restart |

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` modules:
  config, physics, AI planner, renderer, audio, match flow)
- `screenshots/` — real renders of the game
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

Run the hand-in locally with Node 22.18+:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. An original game: its own name, art, sounds and code.
