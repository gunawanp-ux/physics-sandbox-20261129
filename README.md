[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/gunawanp-ux/physics-sandbox-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/gunawanp-ux/physics-sandbox-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Wreckyard — Physics Sandbox

A 2D physics sandbox game that runs entirely offline in a desktop browser.
Build towers, beams and carts out of wood blocks, steel blocks, bouncy
balls, wheels, ropes and balloons, then smash them with the wrecking ball,
shake the yard, or blow wind through it — and watch the whole thing collapse,
roll, or fly.

Built for the [make.fun best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

## How to play

Open `game/index.html` (or run `node serve.ts` and open http://localhost:8080).
No network, no build step — every file the game loads is under `game/`.

| Tool | What it does |
| --- | --- |
| Wood Block / Beam / Steel Block | Click the yard to place building parts |
| Bouncy Ball | Drops a ball that bounces and rolls |
| Wheel | Drop it on a block and it bolts on with an axle — build a cart |
| Balloon | Floats up; lifts light loads |
| Rope | Click an anchor point, drag to a part, release to tie it |
| Pin / Unpin | Freeze a part in place, or free it again |
| Eraser | Remove a part |
| Grab / Drag | Drag parts around and fling them |
| Wrecking Ball (Space) | Swing the crane's steel ball into your build |
| Shake (S) / Wind (W) | Jolt the yard / blow a gust through it |

**Keys:** `1`–`0` pick tools, `R` rotates the part being placed, `Space`
swings the wrecking ball, `S` shakes, `W` toggles wind, `T` demo tower,
`C` demo cart, `X` clears the yard.

## Goals

The HUD tracks your build live: tower height (in metres), best height,
standing time, and part count. Four challenges are ticked off as you play:

1. Build a tower 4 m tall
2. Keep it standing for 10 seconds
3. Roll a wheel past the flag on the right
4. Smash your own tower with the wrecking ball

## The physics

An original engine written for this game (`game/js/physics.js`): gravity,
circle and oriented-box bodies, SAT box–box collisions, circle–box
collisions, impulses with friction and restitution, and distance constraints
for ropes, chains and wheel axles. No physics library is used.

## Layout

- `game/index.html` — the page, HUD and toolbar
- `game/style.css` — toolbar and HUD styling
- `game/js/main.js` — game loop, input, tools, scoring
- `game/js/physics.js` — the rigid-body engine
- `game/js/parts.js` — part catalog, ropes, wrecking ball, demo scenes
- `game/js/renderer.js` — canvas drawing: sky, yard, materials, effects
- `game/js/ui.js` — toolbar, HUD, challenges, banners
- `main.ts` — hands the game in (copies `game/` and `screenshots/`, writes `dossier.json`)
- `screenshots/` — real renders of the game running in Chrome

## License

MIT — see [LICENSE](LICENSE).
