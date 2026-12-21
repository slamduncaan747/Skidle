# Skiddle · Powder Surf

An alpine time trial built around carrying speed through turns. Sunridge runs 1,120 metres through slalom, ice, rollers, a powder glade and a steep finish. Slalom Sprint repeats the opening 400 metres with its own best time.

## Play

Run `python3 -m http.server 8000` from the repository root and visit [localhost](http://localhost:8000/). For offline play, download [Skiddle.html](Skiddle.html) and open it in a WebGL browser. Regenerate it with `python3 build.py` after editing the source. Three.js r128 is bundled under its [MIT license](vendor/LICENSE). No package install or network requests are needed to play.

| Action | Keyboard |
| --- | --- |
| Turn | A / D or left / right |
| Tuck | W or up |
| Brake | S or down |
| Hop | Space |
| Pause or resume | Escape or P |
| Retry | R |

On touchscreens hold a turn and tuck together. Release the turn to hold your heading. Countersteer to straighten out. Pass to the left of red flags and right of blue flags. Each miss costs two seconds. Tuck on green roller lines for a speed boost. Race your best ghost on the next attempt. Records stay in local browser storage when available.

## Tracks

Five tracks, ordered easiest to hardest. The menu lists all five and features one as today's track. The five rotate one per day from 20 December 2026, and every other lap runs mirrored. Today's track keeps its own best time and ghost, as does each track in practice. Old courses are still reachable at `#comet`, `#full` and `#sprint`.

There are no gates. Each track is a race to the bottom, and anywhere inside the piste counts, so the course itself is the challenge: find the fastest line. Riding into the wall scrubs speed, grazing a tree costs a third of it, a boulder stops you almost dead, and a gap jump taken too slowly drops you into the pit.

| Level | Track | Look | Idea |
| --- | --- | --- | --- |
| 1 Green | Fox Run | Sunny day | A wide valley of big sweeping turns. Cut the inside without touching the wall. The Fox Hole skips the big bend. Rollers and a last kicker. |
| 2 Blue | Larch Glade | Dusk | Tree skiing. Larch glades fill the piste, so you pick gaps. The Needle is a short, tight tree line; the Cat Track goes round the deep glade. Hip jump and bumps. |
| 3 Red | Kicker Canyon | Golden hour | A jump line. Three rhythm kickers, a step-down cliff, a gap you must clear at speed, then Big Line (a 30 m gap) or Chicken Run (bumps and boulders). |
| 4 Black | Moonlight Gully | Night | A 12 m bobsled gully with banked turns and black ice. Boulders guard the apexes, so you can't just cut every corner. The Ice Cave is a slick straight shortcut. Night gap, then the Moon Jump. |
| 5 Double black | Widowmaker | Storm | Steep and narrow. Cornice drop, hairpins or the rocky Goat Path, an icy boulder field, a tree choke, the Widow Gap, the Step cliff with a pit, knife esses, bumps, then the crevasse. |

Each level narrows the piste and steepens the pitch, and the hazards get denser. Tucking through moguls bleeds speed, so stand up. Bends are banked.

Tracks are plain data in [Tracks](src/tracks/Tracks.mjs), which also has `scatterRows`, a seeded generator for tree glades and boulder fields that always leaves a way through. [Track](src/tracks/Track.mjs) turns a definition into a level: a main lane plus branch lanes that leave and rejoin it, with ridges between them, trees and rocks, kickers, side hits, cliff drops, gap jumps, mogul fields, banked berms, ice caves, rollers, ice and powder. Gates and bonus gates are still supported for older courses but the daily tracks don't use them. It throws on authoring mistakes such as a branch that doesn't start inside another lane. [TrackArt](src/tracks/TrackArt.mjs) generates the scenery, and [Daily](src/tracks/Daily.mjs) picks the day's track. [tests/tracks.test.mjs](tests/tracks.test.mjs) has a racer plan its own line around every obstacle down every route of every track in both directions, and checks it can ride clean.

## Other skiers

Players get the plain game. [admin.html](admin.html) holds the computer skiers and the RL gym. The game does not link to it, and it changes only the browser that opens it. Its tabs show:

- today's track and the schedule
- each day's board of thirty bots
- a bot lab
- RL policies to add, evaluate and race
- a training command builder
- the arena for videos
- this browser's settings

To record a race against rivals, turn them on in the admin page's **This browser** tab, or add `?rivals=3` to the game's URL for one visit. They then appear on the menu board and race next to you with name tags and live standings. They press the same keys you do on the same physics. [Opponents](src/opponents/README.md) explains how they drive, `arena.html` races them for videos, and [rl/](rl/README.md) trains reinforcement-learning skiers on the same tracks.

## Develop

- [Ski controller](src/player/SkiController.mjs) owns movement and the frozen Powder Surf values. It needs only a terrain sampler, player state, input and a time step. Positive X is right. Downhill is negative Z.
- [Input](src/player/Input.mjs) maps keyboard and pointer events to actions.
- [Sunridge](src/levels/Sunridge.mjs) defines terrain, surfaces, gates, splits, trees and rollers.
- [Run](src/race/Run.mjs) steps at 60 Hz and handles penalties, tree grazes, pumps, splits and the 20 Hz ghost.
- [Character](src/character) builds the skier. `Pose.mjs` turns controller state into joint angles with no Three.js dependency, `Rig.mjs` builds the joint hierarchy, `Parts.mjs` holds the cosmetic part catalogue and `Loadout.mjs` validates and stores loadouts. The Skier button on the start menu edits the saved loadout.
- [View](src/view) contains the chase camera, rider and snow effects. [Main](src/main.mjs) manages screens, input, storage and the frame loop.
- [Graphics library](src/gfx) draws every level from plain data. See [level art](#level-art) below.
- [Design notes](GAME_PLAN.md) outline what to playtest next.

- [Daily](src/daily/Daily.mjs) maps calendar dates to the daily track. Runs record their inputs for [replay](src/race/Replay.mjs), and [Telemetry](src/net/Telemetry.mjs) submits daily runs to the [API](api).
- [Infrastructure](docs/INFRASTRUCTURE.md) covers the run API, player data and the daily video pipeline in [pipeline](pipeline).

Run `npm run dev` to play with the API and leaderboard on [localhost](http://localhost:8000/). Run `node --test tests/*.test.mjs` with modern Node.js. Edit source files, then regenerate the offline version. The small Python packer handles this project's named imports with unique top-level names. Use a standard bundler if adding package imports or aliases.

## Powder Surf technique

All three courses use Powder Surf. Each course has its own new best-time and ghost slot so earlier experiments remain separate. Try the opening of Sprint to practise an edge change.

- **Carve.** Hold a turn. Pressure builds progressively. A short tap makes a correction. Releasing holds your current heading.
- **Link.** As the skis bite, listen for the short rising tone and watch the spray. Release for 3–10 simulation ticks (about 50–167 ms), then turn the other way. Hold the new turn for at least five ticks. A split snow plume, bright tracks and a rising tone confirm the link. Longer pauses start a fresh turn.
- **Speed.** A link only recovers speed lost since entering the previous turn, up to 0.36 m/s (0.81 mph). A downhill turn that already gained speed still gets the visual and sound feedback.
- **Sound.** Toggle the speaker on the course picker or pause screen. The browser generates the edge hiss, rough skid and rising link tone locally. With sound off, watch the snow and tracks.
- **Skid.** Reverse a loaded turn immediately for a faster correction at a speed cost. Brake while steering for a stronger pivot. Tuck widens turns.

[Edges](src/player/Edges.mjs) contains the timing and pressure rules. [FollowCamera](src/view/FollowCamera.mjs) filters position on physics ticks. The camera and skier are interpolated together at render time. The racing view has fixed orientation and field of view within each viewport. Boosts change the dial colour.

On Comet Pass, ski through the timber arches hung with bunting, aim for the groomed lanes between green wands and line up before the two kickers. Take either side of the tree island. Each missed arch costs two seconds. The ice gorge rewards starting the turn early.

Graphics use a 3.6 megapixel target with a floor of one render pixel per CSS pixel and a maximum scale of 2.5. Sustained slow frames shorten the view distance. Normal distance returns when frame times recover.

## Level art

Each level carries an `art` description that the [graphics library](src/gfx) turns into scenery. The data lives beside the level in [SunridgeArt](src/levels/SunridgeArt.mjs) and [CometPassArt](src/levels/CometPassArt.mjs). It is JSON-safe, so a level designer can write it directly.

```js
{
  theme: 'alpineDay',                  // or { base: 'alpineDay', fog: { far: 200 } }
  terrain: { width: 64, pisteHalf: 18 },
  scatter: [{ prop: 'pine', count: 30, offset: [24, 44], vary: { h: [5, 15] } }],
  placements: [{ prop: 'slalomGate', d: 165, x: -5.5, side: 'LEFT', color: 'red' }],
}
```

- `d` is the distance downhill in metres. `x` is the lateral position, or use `offset` to place relative to the course centre line. Ranged props such as `trackBarrier` take `from` and `to` instead of `d`.
- [Themes](src/gfx/Themes.mjs) set the sky, sun, fog, snow colours and a named palette. Prop colours can be palette names or hex numbers.
- [Props](src/gfx/Props.mjs) is the catalog: pine, bush, rock, spire (tree island), cabin, crystal (ice serac), pistePole, slalomGate, ringArch (bunting arch), tunnelArch (snow bridge), boostPad (groomed lane), jumpRamp, trackBarrier (rope fence), chevronSign (trail sign), startGate, finishArch and crestLine. Everything is drawn in natural materials (timber, rope, cloth, granite, spruce) for a quiet backcountry look. Register new ones with `defineProp(name, build, defaults)`.
- [Level](src/gfx/Level.mjs) streams scenery in 80 m chunks. Each chunk is one terrain mesh plus at most three merged meshes: sunlit props, unlit race markings and soft shadows.
- [Terrain](src/gfx/Terrain.mjs) builds the lit snow surface from the level's height, normal and surface samplers. [Sky](src/gfx/Sky.mjs) paints the backdrop once per resize.

To review visual changes, serve the repository root on port 8123, then run `node tools/shots.mjs <folder>` with Playwright available. [The harness](tools/shots.html) renders any course at any distance.
