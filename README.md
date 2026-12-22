# Comet Cove Grand Prix

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/algifarri/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/algifarri/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer for the
[make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Eight karts, three laps, two circuits — sunny **Comet Cove** and dusk-lit
**Ember Dunes**. You start fourth on the grid as Pip in the teal kart, behind
Bramble, Sable and Vesper, and everything after the countdown is earned:
racing lines worth learning, drifts that pay out mini-boosts, gold boost
pads on the exits, a cheeky grass shortcut, and `?` crates whose roulette
favours comebacks — leaders draw defence, trailers draw fire.

![The starting grid at Comet Cove](screenshots/1-grid.jpg)
![Lap 2, boosting through the pack](screenshots/2-race.jpg)

## Items

- **Comet Boost »** — a burst of comet fire; best saved for straights.
- **Bubble Shield ◯** — blocks one hit, then pops.
- **Ink Slick ●** — dropped behind you; spins whoever touches it.
- **Seeker Orb ✦** — homes onto the kart ahead and spins it exactly once.

## Play

Static files, no build step, no network. Serve the folder and open the game:

```sh
node serve.ts          # then open http://localhost:8080
```

- **Drive:** W/↑ accelerate, S/↓ brake and reverse, A D or ← → steer
  (or hold the mouse on either side of the road).
- **Drift:** hold Space/Shift while steering; release for a mini-boost.
- **Item:** E or F. **Pause:** P/Esc. **Help:** H. **Mute:** M. **Restart:** R.
- Three difficulties (Rookie / Pro / Legend) set how late the rivals brake;
  gentle rubber-banding keeps every race undecided until the last lap.

## How it is built

Plain ES modules, one job each, no libraries: `config.js` (tracks, racers,
items), `track.js` (Catmull-Rom centreline, arc lengths, curvature),
`state.js` (DOM-free race simulation — physics, laps, items, hazards),
`ai.js` (racing lines, corner braking, item intent), `render.js`
(procedural circuit painting + live layer), `hud.js` (lap counter, position,
minimap, standings, screens), `audio.js` (WebAudio synth engine and effects),
`input.js`, `shots.js` (screenshot staging through real simulated racing),
`main.js` (boot, loop, camera). `main.ts` hands the game in with the
vendored `vendor/makefun-game.ts` dossier builder.

MIT licensed. Every name, colour, track and sound is original to this entry.
