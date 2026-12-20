# Skiddle · Powder Surf

An alpine time trial built around carrying speed through turns. Sunridge runs 1,120 metres through slalom, ice, rollers, a powder glade and a steep finish. Slalom Sprint repeats the opening 400 metres with its own best time.

## Play

Run `python3 -m http.server 8000` from the repository root and visit [localhost](http://localhost:8000/). Alternatively, run `python3 build.py` and open the resulting standalone Skiddle.html in a WebGL browser. Three.js r128 is bundled under its [MIT license](vendor/LICENSE). No package install or network requests are needed to play.

| Action | Keyboard |
| --- | --- |
| Turn | A / D or left / right |
| Tuck | W or up |
| Brake | S or down |
| Hop | Space |
| Pause or resume | Escape or P |
| Retry | R |

On touchscreens hold a turn and tuck together. Release the turn to hold your heading. Countersteer to straighten out. Pass to the left of red flags and right of blue flags. Each miss costs two seconds. Tuck on green roller lines for a speed boost. Race your best ghost on the next attempt. Records stay in local browser storage when available.

## Develop

- [Ski controller](src/player/SkiController.mjs) owns movement and the frozen Powder Surf values. It needs only a terrain sampler, player state, input and a time step. Positive X is right. Downhill is negative Z.
- [Input](src/player/Input.mjs) maps keyboard and pointer events to actions.
- [Sunridge](src/levels/Sunridge.mjs) defines terrain, surfaces, gates, splits, trees and rollers.
- [Run](src/race/Run.mjs) steps at 60 Hz and handles penalties, tree grazes, pumps, splits and the 20 Hz ghost.
- [View](src/view) contains the chase camera, rider and snow effects. [Main](src/main.mjs) manages screens, input, storage and the frame loop.
- [Graphics library](src/gfx) draws every level from plain data. See [level art](#level-art) below.
- [Design notes](GAME_PLAN.md) outline what to playtest next.

Run `node --test tests/*.test.mjs` with modern Node.js. Edit source files, then regenerate the offline version. The small Python packer handles this project's named imports with unique top-level names. Use a standard bundler if adding package imports or aliases.

## Comet Pass and Momentum test

The new default pairs Comet Pass with Momentum. Use the two selectors to try any course with either handling model. Each combination has its own best time and ghost. Powder Surf keeps the original steering and speed caps.

On Comet Pass, pass through gold arches, aim for violet turbo strips and line up before the two red jumps. Take either side of the crystal island. Each missed arch costs two seconds. The ice tunnel rewards starting the turn early.

The dial shows MPH and your current maximum heading to either side of downhill. In Momentum, heading ranges from 68° below 16 mph to 22° above 89 mph. Steering also slows from 3.25 to 0.90 radians per second. Release tuck for more steering authority, then tap brake if a bend is still too tight. Coasting preserves excess speed and clean turns lose less speed to slip.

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
- [Props](src/gfx/Props.mjs) is the catalog: pine, rock, crystal, pistePole, slalomGate, ringArch, tunnelArch, boostPad, jumpRamp, trackBarrier, chevronSign, startGate, finishArch and crestLine. Register new ones with `defineProp(name, build, defaults)`.
- [Level](src/gfx/Level.mjs) streams scenery in 80 m chunks. Each chunk is one terrain mesh plus at most three merged meshes: sunlit props, unlit race markings and soft shadows.
- [Terrain](src/gfx/Terrain.mjs) builds the lit snow surface from the level's height, normal and surface samplers. [Sky](src/gfx/Sky.mjs) paints the backdrop once per resize.

To review visual changes, serve the repository root on port 8123, then run `node tools/shots.mjs <folder>` with Playwright available. [The harness](tools/shots.html) renders any course at any distance.
