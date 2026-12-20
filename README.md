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

## Develop

- [Ski controller](src/player/SkiController.mjs) owns movement and the frozen Powder Surf values. It needs only a terrain sampler, player state, input and a time step. Positive X is right. Downhill is negative Z.
- [Input](src/player/Input.mjs) maps keyboard and pointer events to actions.
- [Sunridge](src/levels/Sunridge.mjs) defines terrain, surfaces, gates, splits, trees and rollers.
- [Run](src/race/Run.mjs) steps at 60 Hz and handles penalties, tree grazes, pumps, splits and the 20 Hz ghost.
- [Character](src/character) builds the skier. `Pose.mjs` turns controller state into joint angles with no Three.js dependency, `Rig.mjs` builds the joint hierarchy, `Parts.mjs` holds the cosmetic part catalogue and `Loadout.mjs` validates and stores loadouts. The Skier button on the start menu edits the saved loadout.
- [View](src/view) contains the chase camera, rider, snow effects and mountain rendering. [Main](src/main.mjs) manages screens, input, storage and the frame loop.
- [Design notes](GAME_PLAN.md) outline what to playtest next.

Run `node --test tests/*.test.mjs` with modern Node.js. Edit source files, then regenerate the offline version. The small Python packer handles this project's named imports with unique top-level names. Use a standard bundler if adding package imports or aliases.

## Powder Surf technique

All three courses use Powder Surf. Each course has its own new best-time and ghost slot so earlier experiments remain separate. Try the opening of Sprint to practise an edge change.

- **Carve.** Hold a turn. Pressure builds progressively. A short tap makes a correction. Releasing holds your current heading.
- **Link.** As the skis bite, listen for the short rising tone and watch the spray. Release for 3–10 simulation ticks (about 50–167 ms), then turn the other way. Hold the new turn for at least five ticks. A split snow plume, bright tracks and a rising tone confirm the link. Longer pauses start a fresh turn.
- **Speed.** A link only recovers speed lost since entering the previous turn, up to 0.36 m/s (0.81 mph). A downhill turn that already gained speed still gets the visual and sound feedback.
- **Sound.** Toggle the speaker on the course picker or pause screen. The browser generates the edge hiss, rough skid and rising link tone locally. With sound off, watch the snow and tracks.
- **Skid.** Reverse a loaded turn immediately for a faster correction at a speed cost. Brake while steering for a stronger pivot. Tuck widens turns.

[Edges](src/player/Edges.mjs) contains the timing and pressure rules. [FollowCamera](src/view/FollowCamera.mjs) filters position on physics ticks. The camera and skier are interpolated together at render time. The racing view has fixed orientation and field of view within each viewport. Boosts change the dial colour.

On Comet Pass, pass through gold arches, aim for violet turbo strips and line up before the two red jumps. Take either side of the crystal island. Each missed arch costs two seconds. The ice tunnel rewards starting the turn early.

Graphics use a 3.6 megapixel target with a floor of one render pixel per CSS pixel and a maximum scale of 2.5. Sustained slow frames shorten the view distance. Normal distance returns when frame times recover.
