# Opponents

Computer-controlled skiers for Skiddle. They fill a daily leaderboard, can ski next to you as live rivals, and race each other for videos. Players start with the plain game and turn rivals on with the menu's **Rivals** button; the tools are on [admin.html](../../admin.html). They press the same five keys as a player and run on the unchanged game physics, so they move like people. They ride every level the game has: the gate-free daily tracks (curving lanes, walls, branch lanes, tree glades, rock gardens, kickers, cliff drops and gap jumps), Comet Pass, Sunridge and the gated Sprint.

| Module | Use it for |
| --- | --- |
| `Rivals.mjs` | The in-game feature, off until the player asks: today's board on the menu, live rivals and the AI in each race, rank at the finish |
| `Settings.mjs` | Whether this browser shows rivals and the AI, the menu button's modes, and where boards are cached. No DOM, so admin.html and tests share it. |
| `Personas.mjs` | Names, regions, outfits and riding styles derived from a skill value in [0, 1] |
| `BotDriver.mjs` | A scripted human-like driver: reaction lag, key-tap rhythm, a wandering line, linked or skidded turns, tucks wherever the line runs straight enough, stands up in moguls, nervous braking, and the occasional late, tight, frozen or blown gate (or, on tracks without gates, a clipped tree or rock) |
| `RacingLine.mjs` | The line a bot aims for: route choice, corridor, gate windows, jumps, trees and rocks, pads, bonus gates, then projected smoothing |
| `Field.mjs` | `simulateRun` (headless), `Racer` (live), `dailyField` / `dailyFieldSteps`, `entryPersona`, board helpers |
| `Courses.mjs` | Course catalogue (every daily track both ways, Comet, Sunridge, Sprint), `trainingTrack(seed)` and `trainingCourse(seed)` procedural maps |
| `Observation.mjs` | What an RL skier sees. Shared by training (`rl/`) and the browser. |
| `PolicyDriver.mjs` | Races a trained RL policy exported by `rl/train.py`; `loadPolicy` reads a path or a policy added on the admin page |
| `../admin/` | `admin.html`: today's track and schedule, daily boards, bot lab, RL policies, training commands, arena links, this browser's settings |
| `arena/` | `arena.html`: multi-racer spectator mode with TV cameras and an auto-director |

## In the game

Rivals start off. The menu's **Rivals** button cycles **Solo → 3 skiers → 3 + AI → AI only**, and the choice is kept in this browser (`skiddle.admin.rivals` for the count, `skiddle.admin.rivalsAI` for the AI). admin.html's **This browser** sets any count from 0 to 6, and `?rivals=N&ai=1` in the URL overrides both for one visit (`?rivals=0&ai=0` turns them off again). With nothing on, the board is never built and nothing is drawn.

`main.mjs` calls `createRivals(course, view)` once and then `rivals.menu(best)`, `rivals.start(best)`, `rivals.tick()` after each physics tick, `rivals.finish(run, best)` for a line on the result card, and `rivals.setMode({ count, ai })` when the Rivals button is pressed. `World.mjs` runs a list of draw hooks just before it renders (`view.hooks`), which is where the rivals are posed and their name tags placed. That is the whole footprint in game files.

- **The board.** Thirty skiers per course per day, each with up to three real attempts (best counts). The first time a course opens each day the board is simulated in 12 ms slices (about half a second in total for a daily track), then cached in `localStorage`. A cached board is checked by re-skiing its leader; if the physics or the bots have changed, it is rebuilt. Runs "happen" through the day (morning, lunch and evening peaks), so the board fills up; it always shows at least five.
- **The rivals.** Three entries near your level: one just ahead of your best, one just behind and one from the top three (a spread around the middle if you have no best yet). Each skis next to you live, in its own outfit, with its own carve trail and spray. Because a board entry stores the seed of its best attempt, the live rival skis that exact run again, frame for frame: the times you race are the times on the board. Rivals hide when you overlap them, like the ghost.
- **The AI.** "Glider", tagged AI, skis with the trained RL policy `rl/policies/allround.json` (fetched only when the AI is on). It races live on the same physics; its time is worked out once, headless, when the policy loads, so the result card can say whether you beat it. If the file can't be fetched (say, Skiddle.html opened from disk) the race goes on without it.
- **Options.** Up to 6 rivals. The admin page's **Daily boards** tab shows any day's board without opening the game, and the same date and course always give the same board.
- **Labelling.** Every board entry keeps `bot: true`, and the AI is tagged AI on the hill and in the standings. Whether and how to label the board's skiers as computer players is still a product decision; the data always records it.

## How bots compare

Twelve bots per skill level, median times, 60 Hz simulation:

| Skill | Sprint (400 m) | Sunridge (1,120 m) | Fox Run (1,300 m, green) | Larch Glade (1,400 m) | Widowmaker (1,650 m, double black) | Gates missed (Sprint, Sunridge) | Trees and rocks hit (Larch Glade, Widowmaker) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.0 (ace) | 17.2 s | 39.1 s | 45.4 s | 47.3 s | 48.0 s | 0% | 0.3, 0.3 |
| 0.8 | 18.1 s | 40.1 s | 46.4 s | 48.7 s | 50.8 s | 1.0% | 0.5, 0.4 |
| 0.6 | 21.1 s | 43.7 s | 47.3 s | 52.9 s | 57.4 s | 1.0% | 1.4, 1.8 |
| 0.4 | 23.5 s | 48.5 s | 51.3 s | 58.8 s | 66.0 s | 6.3% | 2.5, 3.0 |
| 0.2 | 27.5 s | 55.9 s | 62.9 s | 69.9 s | 80.1 s | 10.4% | 3.7, 3.4 |
| 0 (first day) | 33.9 s | 66.4 s | 82.6 s | 88.8 s | 101.0 s | 14.6% | 2.8, 3.3, plus lots of braking |

Times are the clock the board shows. The daily tracks have no gates: anywhere on the piste counts, walls scrub speed, a tree costs a third of your speed and a rock nearly stops you. The scripted test racer in `tests/bot.mjs` plans its own line with dynamic programming and tucks almost everywhere. It does Fox Run in 45.8 s, Larch Glade in 45.4 s and Widowmaker in 48.0 s. An ace with no mistakes rides every daily track both ways on any route without landing in a pit. Across many seeds it touches a tree or rock in about 1 run in 6, mostly in Widowmaker's rock garden (`tests/opponents.test.mjs` checks this). A branch lane saves an ace 0.9 to 2.5 s; better skiers take them more often, and few below 0.45 dare a gap jump. `sampleSkill` puts about 7% of a field at ace level, 38% in the middle and the rest casual. Change it once real player times exist.

### How a bot drives

1. **Route.** `pickRoute` decides which branch lanes to ride from the persona's skill and seed.
2. **Corridor.** The lane edges at every metre (or, on older courses, the groomed snow found by probing), less a margin that shrinks with skill.
3. **Gates** (Sprint, Sunridge, Comet and the procedural trails). Each gate becomes a window: a ring (pass within r of its centre), an arch, or the clean side of a flag. Rings and arches narrow the corridor; flags pin the line just outside the pole.
4. **Jumps.** Nobody steers in the air. When a gate sits just past a jump, the line is on that gate from 15 m above the lip and runs straight to it.
5. **Obstacles.** Trees, rocks (and Comet's twin spire) narrow the corridor on the side the line is already on.
6. **Bonus gates.** Bots that know the hill (most aces, few beginners) pin the line through each bonus gate on their route. For an air bonus they ride the jump's ramp straight at it. They skip any bonus that would leave the gate before or after it too far across to make.
7. **Projected smoothing.** Smooth the line, clamp it back into the corridor, repeat. Aces run about 30 passes, which pulls the line tight through every bend; beginners run 2 and follow the lane centre.
8. **Driving.** Each decision aims along the line's direction a little ahead, plus a pull back onto the line, from where the skis will be once the delayed keys take effect. Skilled bots let the skis run flat for 4–7 ticks between turns to link them (Edges.mjs); others reverse straight away and skid. Bots tuck wherever the line ahead changes direction gently enough for their nerve: aces almost everywhere, beginners rarely. In the last half second before a lip every bot squares up, aiming at the line 20 m past it.
9. **Moguls.** Bots that know the hill stand up through mogul fields where the line runs straight. Before a turn they absorb the bumps in a tuck instead, because standing up at speed pops a rider into the air, where nobody can steer. The others tuck straight through and lose speed ("Too stiff for the bumps").
10. **Mistakes.** As each gate comes into view a bot may plan a late, tight, wide, frozen or blown approach, more often the less skilled it is. On a track without gates the same dice roll for each tree or rock the line passes close to, so casual skiers clip trees and aces rarely do.
11. **Recovery.** A bot carried past a branch entrance, or into a branch it did not plan, rides on down the lane it is in. A new run starts from the original plan.

## Arena (for videos)

Serve the repo root with `python3 -m http.server 8000` and open the links below, or build one on the admin page's **Arena** tab:

- `arena.html` races the top 7 of today's board on today's track.
- `arena.html?course=widowmaker/mirror&bots=8&field=spread` picks eight riders from the whole board.
- `arena.html?course=fox-run&bots=5&policy=rl/policies/allround.json` adds an RL racer. `policy=local:<name>` races a policy added on the admin page in the same browser.
- `arena.html?course=trail:42&bots=6` races a procedural track.
- `arena.html?play=1&bots=5` puts you on the start line with the field.
- `arena.html?cam=trackside&hud=0` gives a fixed shot with no UI, for clean capture.

Courses are any name `courseByName` accepts: `daily`, `daily:2026-12-24`, a track id such as `larch-glade` or `larch-glade/mirror`, `comet`, `sunridge`, `sprint`, `trail:<seed>`, `training:<seed>`. Keys: 1–9 follow a racer, Tab next, C cycle camera (chase, trackside, front, heli, finish), V toggle the auto-director, R restart, N new field, H hide UI, T hide name tags, `[` `]` slow motion and fast-forward, P pause.

## Bundling

The modules use only named imports and unique top-level names, so `build.py` can inline them into `Skiddle.html`. `tests/opponents.test.mjs` bundles the game with every opponent module, and the arena on its own, and checks the result parses. The admin page is not bundled: it loads its modules directly, so serve the repo root to use it.
