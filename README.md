# Ridgeline Rush — a pocket grand prix

[![bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/helloworld-x3/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/helloworld-x3/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original 2D top-down racing game, built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Three laps of a hand-shaped ridge circuit against three AI rivals — Mara, Juno and Kai — with a countdown start, lap timing, live positions, drifting with skid marks, and a synthesised engine hum. No libraries, no network requests, no build step: plain Canvas 2D from static files.

## Play

Serve `game/` with any static server (or `node serve.ts`) and open
`http://localhost:8080` in a desktop browser. Or open `game/index.html`
directly — everything is offline and self-contained.

- **↑ / W** accelerate · **↓ / S** brake & reverse · **← → / A D** steer
- **SPACE** handbrake — slide the tail through the hairpin
- **ENTER** start the race, and race again after the finish

You start at the back of a 2-by-2 grid. The first corner rewards braking
early; the grass is slow and the tyre wall is slower, so stay on the grey.

## Layout

- `game/index.html` — the page, one canvas
- `game/src/track.js` — the circuit: a closed Catmull-Rom loop with a hairpin and an S-bend
- `game/src/cars.js` — the four drivers, each with their own paint and handling
- `game/src/physics.js` — the driving model: grip, drift, off-road drag, tyre-wall contact
- `game/src/race.js` — countdown, laps, timing, positions, AI racing lines
- `game/src/render.js` — grass, asphalt, kerbs, cars, HUD, minimap, title and results
- `game/src/input.js` — keyboard state
- `game/src/audio.js` — WebAudio engine hum, skid noise, countdown beeps
- `game/src/main.js` — bootstrap, frame loop, camera, `?shot=` presets for screenshots

## Screenshots

`?shot=title` shows the circuit from above with the title card,
`?shot=race` drops into lap two mid-battle, and `?shot=finish` shows the
results after a full three laps. The three screenshots in `screenshots/`
were taken from these presets with Playwright.

## License

MIT — see [LICENSE](LICENSE).
