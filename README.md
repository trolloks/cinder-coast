# Cinder Coast

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/trolloks/cinder-coast/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/trolloks/cinder-coast/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Cinder Coast is a 3D coastal circuit racer in the browser: six cars, three laps, and destructible bodywork that dents, tears off and changes how the car drives. Pick the VX-9 Comet, Grizzly RS or Kite R, brake late into the lighthouse hairpin, and keep the field behind you.

## Run it

```sh
node serve.ts
```

Open http://localhost:8080. The game is static files under `game/`; any static server that serves that folder works too.

Controls: `WASD` or arrow keys to drive, `Space` handbrake, `C` camera, `R` restart, `Esc` pause, `M` mute. Click a car card, then **Start Engine**. The mouse can steer toward the pointer and hold throttle; the keyboard is the primary control.

## Entry

This repository is the entry for [make.fun's “Make the best racing game” bounty](https://make.fun/bounty/best-racing-game-20261202-2000). `main.ts` copies `game/` and the real screenshots in `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun dossier library. The game makes no network request: every texture is generated in canvas, every sound is synthesised with Web Audio, and three.js is vendored under `game/vendor/`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=22pw7tmq&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
