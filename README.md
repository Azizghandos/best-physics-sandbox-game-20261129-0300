# best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Azizghandos/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Azizghandos/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

TumbleYard is an original physics sandbox game: build towers, bridges and wheeled carts from beams, crates, balls, wheels, ropes and springs on a hand-written 2D verlet physics engine, then watch your creations hold, sag, snap and tumble. Three challenges (Tower, Bridge, Cart) give free play a goal, with gravity modes, wind, undo and synthesized sound effects to keep experiments quick and fun.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=660zm28c&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

## Play

Keyboard + mouse, desktop Chrome. No network requests, no build step: `game/` is plain static files. Eight build tools cover every part — beams, crates, balls, wheels, ropes and springs — plus a test ball to stress your structures. Gravity modes, wind, undo and synth sound (thuds, snaps, pops) round out the sandbox.

## Layout

- `game/index.html` — page, toolbar, side panel, styles
- `game/src/config.js` — world constants, terrain, materials, tools
- `game/src/random.js` — seeded RNG for deterministic scenes
- `game/src/physics.js` — verlet point-mass engine (points, links, circles)
- `game/src/parts.js` — part factories (beam, crate, ball, wheel, rope, spring)
- `game/src/world.js` — world state, challenges, scoring, undo, demo yard
- `game/src/input.js` — mouse + keyboard, all eight build tools
- `game/src/render.js` — canvas drawing, materials, stress colour, particles
- `game/src/sound.js` — synthesized WebAudio (thuds, snaps, pops)
- `game/src/shots.js` — staged screenshot scenes (`?shot=tower|bridge|cart|play`)
- `game/src/main.js` — boot, fixed-step loop, HUD, shot mode
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `shots.json` — the four screenshots and their scene queries

## Screenshots

Taken from the game's own code in headless Chromium at 1280x800:

1. `1-tower.jpg` — a tall beam tower mid-collapse
2. `2-bridge.jpg` — a beam bridge over the pit, sagging under rolling balls
3. `3-cart.jpg` — a wheeled cart launched off a beam ramp, mid-flight
4. `4-play.jpg` — free play: crates, balls and beams tumbling in the wind

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
