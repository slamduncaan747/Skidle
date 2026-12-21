# Opponents

Computer-controlled skiers for Skiddle. They fill a daily leaderboard, can ski next to you as live rivals, and race each other for videos. Players get the plain game: everything here is reached from [admin.html](../../admin.html). They press the same five keys as a player and run on the unchanged game physics, so they move like people. They ride every level the game has: the daily tracks (curving lanes, ring gates, branch lanes, tree runs, kickers and gap jumps), Comet Pass and Sunridge.

| Module | Use it for |
| --- | --- |
| `Rivals.mjs` | The in-game feature, off unless asked for: today's board on the menu, live rivals in each race, rank at the finish |
| `Settings.mjs` | Whether this browser shows rivals, and where boards are cached. No DOM, so admin.html and tests share it. |
| `Personas.mjs` | Names, regions, outfits and riding styles derived from a skill value in [0, 1] |
| `BotDriver.mjs` | A scripted human-like driver: reaction lag, key-tap rhythm, a wandering line, linked or skidded turns, tucks on straights, stands up in moguls, nervous braking, and the occasional late, tight, frozen or blown gate |
| `RacingLine.mjs` | The line a bot aims for: route choice, corridor, gate windows, trees, pads, bonus gates, then projected smoothing |
| `Field.mjs` | `simulateRun` (headless), `Racer` (live), `dailyField` / `dailyFieldSteps`, `entryPersona`, board helpers |
| `Courses.mjs` | Course catalogue (every daily track both ways, Comet, Sunridge, Sprint), `trainingTrack(seed)` and `trainingCourse(seed)` procedural maps |
| `Observation.mjs` | What an RL skier sees. Shared by training (`rl/`) and the browser. |
| `PolicyDriver.mjs` | Races a trained RL policy exported by `rl/train.py`; `loadPolicy` reads a path or a policy added on the admin page |
| `../admin/` | `admin.html`: today's track and schedule, daily boards, bot lab, RL policies, training commands, arena links, this browser's settings |
| `arena/` | `arena.html`: multi-racer spectator mode with TV cameras and an auto-director |

## In the game

Rivals are off for players. They show only in a browser that turns them on in admin.html (**This browser**, stored as `skiddle.admin.rivals`) or for a visit with `?rivals=N` in the URL (the URL wins, so `?rivals=0` turns them off again). Off, `createRivals` returns a stub that does nothing, so the game is exactly as it would be without this folder.

`main.mjs` calls `createRivals(course, view)` once and then `rivals.menu(best)`, `rivals.start(best)`, `rivals.tick()` after each physics tick, and `rivals.finish(run, best)` for a line on the result card. `World.mjs` runs a list of draw hooks just before it renders (`view.hooks`), which is where the rivals are posed and their name tags placed. That is the whole footprint in game files.

- **The board.** Thirty skiers per course per day, each with up to three real attempts (best counts). The first time a course opens each day the board is simulated in 12 ms slices (about half a second in total for a daily track), then cached in `localStorage`. A cached board is checked by re-skiing its leader; if the physics or the bots have changed, it is rebuilt. Runs "happen" through the day (morning, lunch and evening peaks), so the board fills up; it always shows at least five.
- **The rivals.** Three entries near your level: one just ahead of your best, one just behind and one from the top three (a spread around the middle if you have no best yet). Each skis next to you live, in its own outfit, with its own carve trail and spray. Because a board entry stores the seed of its best attempt, the live rival skis that exact run again, frame for frame: the times you race are the times on the board. Rivals hide when you overlap them, like the ghost.
- **Options.** Up to 6 rivals. The admin page's **Daily boards** tab shows any day's board without opening the game, and the same date and course always give the same board.
- **Labelling.** Every board entry keeps `bot: true`. Players never see the board today. If rivals are ever turned on for players, deciding whether and how to tell them is a product decision; the data always records it.

## How bots compare

Twelve bots per skill level, median times, 60 Hz simulation:

| Skill | Sprint (400 m) | Sunridge (1,120 m) | Fox Run (1,260 m, green) | Widowmaker (1,600 m, double black) | Gates missed |
| --- | --- | --- | --- | --- | --- |
| 1.0 (ace) | 17.2 s | 39.1 s | 40.5 s | 48.5 s | 0.8% |
| 0.8 | 18.2 s | 40.3 s | 43.6 s | 52.3 s | 2.7% |
| 0.6 | 20.9 s | 43.5 s | 49.8 s | 61.3 s | 8.4% |
| 0.4 | 23.1 s | 49.5 s | 55.5 s | 76.2 s | 11.4% |
| 0.2 | 27.0 s | 55.8 s | 68.3 s | 90.3 s | 14.5% |
| 0 (first day) | 34.1 s | 67.7 s | 87.2 s | 114.9 s | 21.9% + lots of braking |

Times are the clock the board shows: penalties added and bonus seconds taken off. The scripted test racer in `tests/bot.mjs`, which stays on the main lane and ignores bonus gates, does Fox Run in 41.6 s and Widowmaker in 48.3 s. An ace with no mistakes rides every daily track clean in both directions on any route for the test seeds (`tests/opponents.test.mjs` checks this). Across many seeds about 1 run in 75 still clips a ring, mostly on Widowmaker at around 80 mph. A branch lane saves an ace up to 3 s, though Widowmaker's Stairs cost 1.9 s. Bonus gates on the main run are worth up to 1.8 s. Better skiers take both more often, and few below 0.45 dare a gap jump. `sampleSkill` puts about 7% of a field at ace level, 38% in the middle and the rest casual. Change it once real player times exist.

### How a bot drives

1. **Route.** `pickRoute` decides which branch lanes to ride from the persona's skill and seed.
2. **Corridor.** The lane edges at every metre (or, on older courses, the groomed snow found by probing), less a margin that shrinks with skill.
3. **Gates.** Each gate becomes a window: a ring (pass within r of its centre), an arch, or the clean side of a flag. Rings and arches narrow the corridor; flags pin the line just outside the pole.
4. **Jumps.** Nobody steers in the air. When a gate sits just past a jump, the line is on that gate from 15 m above the lip and runs straight to it.
5. **Obstacles.** Trees (and Comet's twin spire) narrow the corridor on the side the line is already on.
6. **Bonus gates.** Bots that know the hill (most aces, few beginners) pin the line through each bonus gate on their route. For an air bonus they ride the jump's ramp straight at it. They skip any bonus that would leave the gate before or after it too far across to make.
7. **Projected smoothing.** Smooth the line, clamp it back into the corridor, repeat. Aces run about 30 passes, which pulls the line tight through every bend; beginners run 2 and follow the lane centre.
8. **Driving.** Each decision aims along the line's direction a little ahead, plus a pull back onto the line, from where the skis will be once the delayed keys take effect. Skilled bots let the skis run flat for 4–7 ticks between turns to link them (Edges.mjs); others reverse straight away and skid. In the last half second before a lip every bot squares up, aiming at the line 20 m past it.
9. **Moguls.** Bots that know the hill stand up through mogul fields where the line runs straight. Before a turn they absorb the bumps in a tuck instead, because standing up at speed pops a rider into the air, where nobody can steer. The others tuck straight through and lose speed ("Too stiff for the bumps").
10. **Recovery.** A bot carried past a branch entrance, or into a branch it did not plan, rides on down the lane it is in. A new run starts from the original plan.

## Arena (for videos)

Serve the repo root with `python3 -m http.server 8000` and open the links below, or build one on the admin page's **Arena** tab:

- `arena.html` races the top 7 of today's board on today's track.
- `arena.html?course=widowmaker/mirror&bots=8&field=spread` picks eight riders from the whole board.
- `arena.html?course=fox-run&bots=5&policy=rl/policies/allround.json` adds an RL racer. `policy=local:<name>` races a policy added on the admin page in the same browser.
- `arena.html?course=trail:42&bots=6` races a procedural track.
- `arena.html?play=1&bots=5` puts you on the start line with the field.
- `arena.html?cam=trackside&hud=0` gives a fixed shot with no UI, for clean capture.

Courses are any name `courseByName` accepts: `daily`, `daily:2026-12-24`, a track id such as `larch` or `larch/mirror`, `comet`, `sunridge`, `sprint`, `trail:<seed>`, `training:<seed>`. Keys: 1–9 follow a racer, Tab next, C cycle camera (chase, trackside, front, heli, finish), V toggle the auto-director, R restart, N new field, H hide UI, T hide name tags, `[` `]` slow motion and fast-forward, P pause.

## Bundling

The modules use only named imports and unique top-level names, so `build.py` can inline them into `Skiddle.html`. `tests/opponents.test.mjs` bundles the game with every opponent module, and the arena on its own, and checks the result parses. The admin page is not bundled: it loads its modules directly, so serve the repo root to use it.
