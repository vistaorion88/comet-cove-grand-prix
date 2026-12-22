# comet-cove-grand-prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/vistaorion88/comet-cove-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/vistaorion88/comet-cove-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Comet Cove Grand Prix** — a top-down kart racer on a sunset island circuit,
drawn entirely with canvas code: no image files, no libraries, fully offline.
Five karts (you plus Pip, Zara, Bruno and Yuki) race 3 laps past a lighthouse,
kerbed hairpins and a hand-signposted dirt shortcut that skips the north loop
at the price of loose-surface grip.

Drift a corner to charge a boost and release it on the straight. Glowing `?`
boxes hand out three items, weighted so trailing karts draw more turbos:
**TURBO** for a burst of speed, **PEEL** to drop a banana that spins a rival
exactly once, and **SHIELD** to block one hit. The HUD shows place, lap,
race clock, best lap, live standings, a minimap with the shortcut dashed in,
your item slot and a drift-charge meter. Countdown start, wrong-way warning,
results podium, synthesized engine and jingles — mouse, keyboard and touch
pedals all drive the same race.

## Run it

Serve `game/` with any static server and open `index.html`, or open the file
directly in a desktop browser:

```sh
python3 -m http.server --directory game 8080
# then visit http://localhost:8080
```

Controls: arrows / WASD drive, SHIFT drifts, SPACE uses your item, P pauses,
R restarts, M mutes. On touch screens, on-screen steering and pedals appear.
Add `?demo` to watch the AI field race itself.

## Layout

- `game/src/track.js` — circuit spline, shortcut, scenery anchors
- `game/src/race.js` — kart physics, drift, items, rival AI (pure, seeded)
- `game/src/render.js` — canvas art, HUD, minimap, podium
- `game/src/audio.js` — synthesized WebAudio engine and effects
- `game/src/main.js` — input, fixed-step loop, demo scenes
- `main.ts` — replays a seeded full race, then writes the make.fun dossier

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
