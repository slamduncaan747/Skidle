# Make the fastest line the interesting line

The first playtest should answer one question. After a miss, can a player tell where they should start the next turn? Start with the sprint, then race the ghost down Sunridge. Watch whether the player recognises a loaded edge, releases it and links two turns without looking away from the course. Compare the speed carried through the next gate with a direct reversal.

## What the clock rewards

At 60 simulation ticks per second, a scripted tuck down the middle finishes the sprint in 14.50 seconds. Eight misses bring it to 30.50. A scripted line that releases tuck before the slalom and aims ahead through alternating gates clears all eight in 17.52 seconds. These are reproducible simulation references. Set medals after timing humans on both touch and keyboard.

| Feature | Decision for the player | Next experiment |
| --- | --- | --- |
| Slalom sprint | Trade tuck speed for enough steering to make the next flag | Mark the turn entry with a faint arc on the snow. Compare gate counts on attempts one and three. |
| Ice | Cross the low-drag centre or hold the grippier shoulder | Place one exit gate beyond the ice. Compare splits for both lines. |
| Rollers | Stay tucked for a pump or hop for air | Put an optional airborne token above the second crest. Award a separate challenge badge so time trials stay comparable. |
| Powder glade | Choose a route through trees | The current powder lane adds drag without shortening the course. Bend the groomed lane around the grove and measure whether a clean tree line can win. |
| Finish | Carry speed through the last pitch | Try a sweeping last turn with a visible exit and enough room to recover. |

## Build order

1. **Readability.** Observe five first-time players. Record missed gates, accidental braking, and whether players learn to countersteer. Change markers and camera framing before changing grip.
2. **A second mountain.** Prototype a 650 m dusk run with two broad S-turns, a ridge jump and a split path. Author the route first. Move remaining hardcoded hints and gate counts from the HUD to course definitions when introducing it.
3. **Reasons to return.** Add clean-run and triple-pump badges, then bronze, silver and gold targets based on player times. Keep equipment cosmetic. Give each course version its own record key.
4. **Presentation.** Blend wind with speed, ice scrape with slip and powder hiss with drag. Add an audio toggle. Test a warm sunset palette and a new skyline before adding detailed models.

## Performance checks before release

Target 60 fps on an integrated-graphics laptop and at least 30 fps on a midrange phone. These are goals, not measured device results. Record median and 95th percentile frame times during three consecutive runs on iOS Safari, Android Chrome and a laptop. Check landscape and portrait, pause/resume, thermal slowdown and repeated retries.

The renderer batches trees and signs in 80 m sections, hides distant sections, paints a static skyline on resize, reuses snow particles and reduces pixel density and draw range under sustained load. Watch for fog popping on the steep finish and camera clipping at the banks. Profile these before adding moving shadows or post-processing.
