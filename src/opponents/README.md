# Opponents

Computer-controlled skiers for Skidle. Use them to fill the daily leaderboard, give players ghosts to chase, and shoot race videos. They press the same five keys as a player and run on the unchanged Powder Surf physics, so they move like people. Nothing in this folder changes game files.

| Module | Use it for |
| --- | --- |
| `Personas.mjs` | Names, jacket colours and riding styles derived from a skill value in [0, 1] |
| `BotDriver.mjs` | A scripted human-like driver: reaction lag, key-tap rhythm, a wandering line, tucks on straights, nervous braking, and the occasional late, tight, frozen or blown gate |
| `RacingLine.mjs` | The line a bot aims for, built from any course's gates, trees and powder |
| `Field.mjs` | `simulateRun` (headless), `Racer` (live, one tick at a time), `dailyField` and `boardAt` for leaderboards |
| `Courses.mjs` | Course catalogue plus `trainingCourse(seed)`, procedural maps with the Sunridge interface |
| `Observation.mjs` | What an RL skier sees. Shared by training (`rl/`) and the browser. |
| `PolicyDriver.mjs` | Races a trained RL policy exported by `rl/train.py` |
| `arena/` | `arena.html`: multi-racer spectator mode with TV cameras and an auto-director |

## How bots compare with the reference lines

Twelve bots per skill level, on 60 Hz simulation:

| Skill | Sprint (400 m) median | Sunridge (1,120 m) median | Misses per run |
| --- | --- | --- | --- |
| 1.0 (ace) | 16.4 s | 38.1 s | 0.2 |
| 0.8 | 17.2 s | 39.1 s | 0.4 |
| 0.6 | 18.0 s | 39.9 s | 0.5 |
| 0.4 | 20.3 s | 42.5 s | 0.8 |
| 0.2 | 23.6 s | 49.0 s | 1.0 |
| 0 (first day) | 31.2 s | 63.7 s | 0.8 + lots of braking |

For reference, GAME_PLAN.md's scripted clean line is 17.63 s and a straight tuck is 30.50 s. `sampleSkill` puts about 7% of a field at ace level, 38% in the middle and the rest casual. Change it once real player times exist.

## Wiring it into the game

The modules use only named imports and unique top-level names, so `build.py` can inline them. `tests/opponents.test.mjs` checks this.

**A daily leaderboard that fills up through the day:**

```js
import { dailyField, boardAt } from './opponents/Field.mjs'
const entries = dailyField(course, '2026-12-20', { count: 30, ghosts: 5 }) // ~0.1 s sprint, ~0.2 s Sunridge
const board = boardAt(entries, Date.now()) // only runs "played" by now
```

Each entry has `name, region, color, total, time, penalty, passed, playedAt, attempts, rank, bot: true`. The top `ghosts` entries also carry `ghost` and `splits`. The field depends only on date and course name, so every visitor sees the same board. To avoid blocking the frame loop, compute it at load time or in a worker and cache it in `localStorage` by date.

**Race a bot's ghost** using the existing ghost code, unchanged:

```js
const rival = entries[2]
run = new Run(course, rival) // rival has { total, ghost, splits }
```

**Live opponents on the slope next to the player:**

```js
import { botRacer } from './opponents/Field.mjs'
import { makeField } from './opponents/Personas.mjs'
const rivals = makeField(seed, 3).map((p, i) => botRacer(course, p, (i - 1) * 2))
// each 60 Hz tick, alongside run.advance(keys):
for (const r of rivals) r.tick()
```

To draw them, call `createSkierMesh(scene)` once per rival and pose it from `r.player` the same way `World.mjs` poses the ghost. `arena/Arena.mjs` shows how, including jacket recolouring (`paintJacket`). `world()` does not currently expose its scene; returning `scene` and `pose` from it would be the smallest change.

**RL racers.** Load a policy with `fetch('rl/policies/sprint.json')`, then use `new Racer(course, new PolicyDriver(course, policy), { name, color, kind: 'rl' })`.

**Labelling.** Every generated entry keeps `bot: true`, so the UI can mark computer players. Whether and how to show that is a product decision, but the data always records it.

## Arena (for videos)

Serve the repo root with `python3 -m http.server 8000` and open:

- `arena.html?course=sprint&bots=7` has today's field (the same riders as `dailyField`).
- `arena.html?course=sunridge&bots=5&policy=rl/policies/allround.json` adds an RL racer.
- `arena.html?course=training:42&bots=6` races a procedural map.
- `arena.html?play=1&bots=5` puts you on the start line with the field.
- `arena.html?cam=trackside&hud=0` gives a fixed shot with no UI, for clean capture.

Keys: 1–9 follow a racer, Tab next, C cycle camera (chase, trackside, front, heli, finish), V toggle the auto-director, R restart, N new field, H hide UI, T hide name tags, `[` `]` slow motion and fast-forward, P pause. The director cuts between the leader, close battles and a finish-line shot, which makes unattended screen recordings watchable.
