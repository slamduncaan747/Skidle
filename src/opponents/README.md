# Opponents

Computer-controlled skiers for Skiddle, and the RL skier that players can race. Players get one optional opponent: the **AI** ("Race the AI" on the menu), a trained reinforcement-learning policy racing live next to them. The scripted bots are tools: they race the AI and each other in the arena (for videos and the [RL showcase](../../ai.html)), provide expert demonstrations for imitation learning, and fill test fields on [admin.html](../../admin.html). Everyone presses the same five keys as a player on the unchanged game physics, so they move like people.

| Module | Use it for |
| --- | --- |
| `AiRival.mjs` | The in-game AI opponent: `createAiRival(course, view)` returns `{ menu, start, tick, finish(run), dispose }` |
| `PolicyDriver.mjs` | Runs a trained policy exported by `rl/train.py`; `loadPolicy` reads a path or a policy added on the admin page |
| `Observation.mjs` | What an RL skier sees and which actions it has. Shared by training (`rl/`) and the browser. |
| `Personas.mjs` | Names, regions, outfits and riding styles derived from a skill value in [0, 1] |
| `BotDriver.mjs` | A scripted human-like driver: reaction lag, key-tap rhythm, a wandering line, linked or skidded turns, tucks wherever the line runs straight enough, nervous braking, and the occasional clipped tree or blown gate |
| `RacingLine.mjs` | The line a bot aims for: route choice, corridor, gate windows, jumps, trees and rocks, pads, then projected smoothing |
| `Field.mjs` | `simulateRun` (headless), `Racer` (live), `dailyField` / `dailyFieldSteps` (a deterministic field of bots for a date), `entryPersona` |
| `Courses.mjs` | Course catalogue (every daily track both ways, Comet, Sunridge, Sprint), `trainingTrack(seed)` and `trainingCourse(seed)` procedural maps |
| `../admin/` | `admin.html`: today's tracks and schedule, simulated fields, bot lab, RL policies, training commands, arena links |
| `arena/` | `arena.html`: multi-racer spectator mode with TV cameras, an auto-director and an "inside the AI" panel |

## In the game

`main.mjs` creates the AI only when the player turns it on (stored as `skiddle.ai`), then calls `menu()`, `start()`, `tick()` after each physics tick and `finish(run)` for a line on the result card ("You beat Glider (AI) by 0.84 s"). `World.mjs` runs a list of draw hooks just before it renders (`view.hooks`); that is where the AI is posed and its name tag placed.

The policy file (`rl/policies/allround.json`, about 600 KB) is fetched once, lazily. The policy is greedy and the physics deterministic, so the AI skis the same run every time on a course; its time is worked out once, headless, when the policy loads, so the result card can compare even if the player finishes first. If the file can't be fetched (say, Skiddle.html opened from disk) the race goes on without it.

## Bots

`sampleSkill` spreads a field from first-day skiers to aces. An ace with no programmed mistakes rides every daily track both ways on every route without a fall or a pit (`tests/opponents.test.mjs` checks this), which is what makes them useful as expert demonstrations for imitation learning and as the yardstick on the showcase page. The admin page's **Bot lab** times any skill level on any course.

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

- `arena.html` races the top 7 of a simulated field on today's track.
- `arena.html?course=hairpin-wall/mirror&bots=8&field=spread` picks eight riders from the whole field.
- `arena.html?course=corduroy&bots=5&policy=rl/policies/allround.json` adds an RL racer. Add `brain=1` for the "inside the AI" panel (its view of the snow ahead and its action probabilities), `focus=rl` to start the cameras on it and `loop=1` to restart after each race, as the showcase page does. `policy=local:<name>` races a policy added on the admin page in the same browser.
- `arena.html?course=trail:42&bots=6` races a procedural track.
- `arena.html?play=1&bots=5` puts you on the start line with the field.
- `arena.html?cam=trackside&hud=0` gives a fixed shot with no UI, for clean capture.

Courses are any name `courseByName` accepts: `daily`, `daily:2026-12-24`, a track id such as `larch-woods` or `larch-woods/mirror`, `comet`, `sunridge`, `sprint`, `trail:<seed>`, `training:<seed>`. Keys: 1–9 follow a racer, Tab next, C cycle camera (chase, trackside, front, heli, finish), V toggle the auto-director, R restart, N new field, H hide UI, T hide name tags, `[` `]` slow motion and fast-forward, P pause.

## Bundling

The modules use only named imports and unique top-level names, so `build.py` can inline them into `Skiddle.html`. `tests/opponents.test.mjs` bundles the game with every opponent module, and the arena on its own, and checks the result parses. The admin page is not bundled: it loads its modules directly, so serve the repo root to use it.
