# Kitepost Archipelago — Mail Run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Alhazard29/archipelago-mail-run-flight-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Alhazard29/archipelago-mail-run-flight-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An entry for make.fun's [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200) bounty.
New to make.fun? Join with referral code `4zhb3zrh`.

You are the postie of the archipelago. Fly the little KP-7 "Postie" — chase
view or lit-gauge cockpit — over ten hand-placed islands with coasts, farm
patchwork, a river, towns with lit windows and one very welcoming runway.

## The four postal rounds

1. **Ring Slalom** — thread six sky-rings over Home Island and Riverbend, then land home.
2. **Mail Drop** — drop parachute crates into the marked squares at three towns; low and slow lands true.
3. **Storm Rescue** — reach the flare ring over Stormpeak in gusting wind and bring the crew home.
4. **Precision Landing** — one approach, judged on centreline, sink rate, speed and alignment.

Throttle discipline, a real stall, finite fuel, airframe damage and honest
touchdown verdicts (greased, rough, ditched, bent) run through every round.

## Controls

- `W`/`S` throttle (Shift = full power) · `←`/`→` roll · `↑`/`↓` pitch · `A`/`D` rudder
- `SPACE` drop crate · `C` cockpit/chase · `P` pause · `H` pilot's notes · `M` mute
- `R` restart · `ESC` title board · mouse-drag steering · touch pads on small screens

## Run it

Open `game/index.html` in a browser (or serve `game/` statically). No build
step, no dependencies, no network: every island, gauge and sound is drawn or
synthesised in code (canvas + WebAudio).

For the make.fun grader: `node main.ts` copies `game/` and `screenshots/`
into the output directory (`MAKEFUN_OUTPUT_DIR`, default `/output`) and
writes the canonical `dossier.json`.

## Source layout

`game/src/` splits one job per file: `flight-model.js` (how she flies),
`world-data.js` (the chart), `missions.js` (the rounds), `camera.js`
(projection), `render-world.js` (sky/sea/islands/runway/rings),
`aircraft.js` (the Postie + cockpit), `hud.js` (tapes/compass/minimap),
`screens.js` (title/help/debrief), `input.js`, `audio.js`, `particles.js`,
and `main.js` wiring it together.

MIT licensed — see `LICENSE`.
