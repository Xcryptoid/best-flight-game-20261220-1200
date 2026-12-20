# Kestrel Cove

[![Competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261220-1200/Xcryptoid/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261220-1200/Xcryptoid/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

**Lantern Mail Run** — a golden-hour flight game over a hand-built archipelago.
You are the cove's mail pilot in a cream-and-teal piston single. Take off from
the coastal strip, thread eight glowing lantern rings over harbour, pine
islands and mountain saddles, then bring her home and grease the landing
before daylight and fuel run out.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080). No network, no build step, no libraries — the whole
world is projected and painted by the game's own canvas code.

- **W / S** (or Shift / Ctrl) — throttle
- **Arrow keys / mouse** — pitch and bank · **A / D** bank · **Q / E** rudder
- **B** brake · **C** chase/cockpit camera · **P** pause · **H** help
- **M** mute · **R** restart

Centre hits on a ring score most. Hard arrivals strain the hull, the sea is
unforgiving, and below 52 knots the wing stalls — nose down, add power.

## What's inside

- A deterministic heightfield archipelago: islands, snow peaks, beaches,
  forests, villages with lit windows, a rotating lighthouse, sailboats,
  gulls, drifting clouds and sun glitter on the water.
- Two cameras: a chase view of the detailed mail plane (prop blur, nav
  lights, vapour trails, ground shadow) and a cockpit view over the nose
  with a lit six-pack — airspeed, attitude, altimeter, heading, VSI, fuel.
- A full HUD: compass tape, speed/altitude tapes, throttle quadrant,
  mission card with ring pips, daylight/fuel/hull bars and a target marker.
- An arcade flight model with energy coupling: pitch trades speed for
  climb, bank turns the nose, stalls drop it, ground roll and landing
  quality are judged.
- Procedural WebAudio engine, ring chimes and touchdown thumps — no audio
  files.

## Architecture

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` via the vendored
`vendor/makefun-game.ts`. The game itself is split into single-job ES
modules under `game/src/`: `config` (course and palette), `terrain`
(heightfield and scenery data), `physics` (flight model), `missions`
(rings, scoring, landing judgement), `render` (3D projection and scene),
`aircraft` (the Kestrel and cockpit frame), `hud` (instruments and
screens), `input`, `audio`, `random` (seeded determinism) and `shots`
(deterministic screenshot scenes behind `?shot=cover|cockpit|coast|landing`).

## License

MIT — see [LICENSE](LICENSE).
