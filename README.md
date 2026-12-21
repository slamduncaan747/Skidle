# Skiddle

A daily ski race in the browser. Every day there are three new tracks, easy, medium and hard, the same for everyone. Find the fastest line down each one, take a medal, and see where you rank on that track's board. New tracks arrive at local midnight. Play at [skidle.vercel.app](https://skidle.vercel.app).

There are no gates. Anywhere inside the piste counts, so the course is the puzzle: trees, rocks, jumps, crevasses, shortcuts and the odd secret line. You can also race Glider, an AI skier trained with reinforcement learning on the game's own physics (the "Race the AI" button). How it was trained is in [rl/](rl/README.md).

| Action | Keyboard | Touch |
| --- | --- | --- |
| Turn | A / D or ← / → | ‹ › |
| Tuck | W or ↑ | Tuck |
| Brake | S or ↓ | Brake |
| Hop | Space | Hop |
| Pause | Escape or P | Ⅱ |
| Retry | R | Retry |

Hold a turn and the edge builds pressure; release briefly, then turn the other way to link carves and carry speed.

## Run it

Serve the repository root (`python3 -m http.server 8000`) and open [localhost:8000](http://localhost:8000/). `npm run dev` serves the game with the run API and leaderboard. `npm test` runs the tests with Node 20 or later. `python3 build.py` writes `Skiddle.html`, a single offline file, and checks that every module still bundles.

## How it fits together

- [Main](src/main.mjs) is the whole player experience: the menu with the day's three tracks, the race, the result card and sharing. [index.html](index.html) and [style.css](style.css) are its page.
- [Tracks](src/tracks) holds the tracks as plain data, the builder that turns one into a level, and [Daily](src/tracks/Daily.mjs), which picks each day's easy, medium and hard track. Day 1 is 20 December 2026.
- [Percentile](src/daily/Percentile.mjs) says how a finish compares with the day's field. Until there are enough real runs it uses a modelled field anchored to each track's medals; pass real times to switch.
- [Daily](src/daily/Daily.mjs) gives each course a date key and id for the server. Each tier has its own board; a run's `mode` is its tier.
- [Run](src/race/Run.mjs) steps the race at 60 Hz. [Ski controller](src/player/SkiController.mjs) and [Edges](src/player/Edges.mjs) are the physics. Finished runs record their inputs, and the server replays them ([Replay](src/race/Replay.mjs)) before they count.
- [View](src/view) draws the race; [gfx](src/gfx) draws every level's scenery from data (see [level art](#level-art)). [Character](src/character) builds the skier.
- [Opponents](src/opponents) has the AI rival, the bots and the policy runner. [rl/](rl/README.md) is the reinforcement-learning gym and training code.
- [api](api), [server](server), [supabase](supabase) and [pipeline](pipeline) are the run API, the database and the daily video. See [Infrastructure](docs/INFRASTRUCTURE.md).
- [admin.html](admin.html) is the unlisted admin console (schedule, player data, videos, bots and RL tools). [arena.html](arena.html) is a spectator mode for recording races.

Comet Pass and Sunridge (src/levels) are the original prototype courses. They are no longer in the game, but the RL gym and arena still use them.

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
