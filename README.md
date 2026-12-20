# aurora-rescue-wing

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/taichiino2012-prog/aurora-rescue-wing/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/taichiino2012-prog/aurora-rescue-wing/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Aurora Rescue Wing** — a night flight game about one rescue sortie
under the northern lights. You fly an orange ski-plane (chase view or a
lit cockpit, press C) over a snow heightfield valley with a frozen
lake, pine forest, lit cabins, hot springs and a lamp-lit ice strip,
and work three jobs before the fuel runs out:

1. **Aurora Gates** — thread four glowing rings over the north ridge.
2. **Supply Drops** — slow down over each sled team's red flare and
   drop a crate (SPACE); it falls under a parachute and drifts with
   the valley wind, so lead the target.
3. **Ice Strip** — line up with the amber lamps, flare gently and
   land on the skis.

Fuel and hull carry across the whole sortie: steep banks bleed speed,
slow flight stalls, and the hot-spring thermals — visible steam
spirals — are the only free altitude in the valley. The HUD shows a
compass tape, speed and altitude tapes, AGL, vertical speed,
fuel/hull/throttle bars, a valley minimap and an objective arrow;
the cockpit has an artificial horizon and lit gauges. Sound is
synthesised with WebAudio — a puttering engine, wind, and chimes —
and the whole game is static files with no network requests and no
build step.

Controls: ↑↓ / W S pitch, ←→ / A D bank, Shift / Ctrl throttle,
SPACE drop, C camera, P pause, M mute, H help. Mouse-drag steering
works too.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

To hand the entry in (copies `game/` and `screenshots/` out and writes
`dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
