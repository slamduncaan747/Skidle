# Skidle RL: teaching a skier to race

A reinforcement-learning project built on a real game. A PPO agent learns to race [Skiddle](../index.html)'s daily ski tracks from 98 numbers and nine buttons, trained on the game's own physics and raced live in the browser as the game's "Race the AI" opponent. **[The showcase page](../ai.html)** has a live demo, the experiments and the results; this README is the hands-on guide.

**Highlights**

- **No sim-to-game gap.** Python never gets a copy of the physics. A Node bridge serves the game's own modules to a Gymnasium environment; the trained network is exported to JSON and runs in the browser through the same observation code. Tests check that PyTorch, NumPy and JavaScript pick the same actions.
- **PPO from scratch** in one commented file (`train.py`, CleanRL-style), with a Stable-Baselines3 version for comparison. About 7,000 decisions a second on a 4-core laptop CPU.
- **Reward hacking, found and fixed.** Plain PPO learned to skip half the gates on purpose. A curriculum (missed gate ends the run, early on) and behaviour cloning from scripted expert bots both fix it; the showcase compares the three over three seeds each.
- **Generalisation and continual fine-tuning.** Procedural tracks in every batch teach it to read the hill rather than memorise; each time the game changed (gates removed, walls replaced by a rough verge, new track lists), the policy was fine-tuned from the last instead of retrained.

It rides everything the game has: the nine daily tracks (three easy, three medium, three hard) in both directions, with curving lanes, branch lanes, tree glades, rock gardens, kickers, gap jumps, crevasses and boost strips, plus Comet Pass, Sunridge and the gated Sprint, and endless procedural tracks for practice.

```
 Python (you train here)                   Node (the game's own code)
┌──────────────────────────┐  JSON lines  ┌──────────────────────────────────┐
│ train.py  (PyTorch PPO)  │ ───actions──▶ │ rl/bridge.mjs                    │
│ train_sb3.py (SB3)       │ ◀──obs, reward│  src/player/SkiController.mjs    │
│ skidle_gym (Gymnasium)   │               │  src/race/Run.mjs (gates, time)  │
└────────────┬─────────────┘               │  src/opponents/Observation.mjs   │
             │ policy.json                 └──────────────────────────────────┘
             ▼
 src/opponents/PolicyDriver.mjs runs the same network in the game and arena.html
```

The physics are never ported to Python. The bridge imports the game modules directly, so a policy always trains on the physics the game ships. When the game changes, retrain.

## Set up on a Mac

```bash
brew install node
```

```bash
python3 -m venv rl/.venv && source rl/.venv/bin/activate
```

```bash
pip install -r rl/requirements.txt
```

```bash
python -m pytest rl/tests
```

The tests check that the gym's clock matches the game's to the frame, that PyTorch, NumPy and the browser compute the same policy output, and that a tiny training run works end to end.

## Train your first skier

Run these from the repository root. A sprint specialist takes about two minutes:

```bash
python rl/train.py --name sprint --courses sprint --steps 2e6 --demos 200 --seed 2
```

It first copies elite scripted bots for a few seconds (`--demos 200`), then PPO takes over. Watch the `run` column (total seconds including penalties) fall and `misses` go to zero. RL depends on luck, and PyTorch on a Mac won't replay a Linux run exactly even with the same seed. Leave out `--demos 200` to see pure RL: with the current physics, seed 2 settles on skipping 3 gates every run (see "What we learned" below).

Then one daily track, with practice on procedural tracks so it learns to read the hill rather than memorise it:

```bash
python rl/train.py --name corduroy --courses "corduroy*2,trail" --steps 4e6 --demos 200 --seed 2
```

Measure the greedy policy, which is what races in the game:

```bash
python rl/evaluate.py rl/runs/corduroy/policy.json --courses corduroy,corduroy/mirror,hairpin-wall --unseen 30
```

Race it against twenty bots through the browser's own code:

```bash
node rl/race.mjs --policy rl/runs/corduroy/policy.json --course corduroy --bots 20
```

Watch it on screen. Serve the repo root with `python3 -m http.server 8000`, then open
`http://localhost:8000/arena.html?course=corduroy&policy=rl/runs/corduroy/policy.json`.

Live curves: `tensorboard --logdir rl/runs`. Every run also writes `rl/runs/<name>/progress.csv`.

### Or use the admin page

With the server running, `http://localhost:8000/admin.html` covers the same loop in the browser:

- **Training** builds the `train.py` command from a form: presets, course weights, reward overrides and an Apple Silicon switch. It also gives the follow-up commands and the first-time Mac setup. Training itself still runs in your terminal.
- **RL policies** takes `rl/runs/<name>/policy.json` (kept in that browser only) and charts `progress.csv`, even while the run is still going. It evaluates a policy on any courses plus unseen tracks, as `evaluate.py` does, and races it against a bot field, as `race.mjs` does.
- **Arena** builds the link to watch your policies race. An added policy goes in the link as `policy=local:<name>`.

`train.py` records the exact command behind each policy in its `meta.command`. The admin page shows it with a copy button.

## Recipes

| Goal | Command |
| --- | --- |
| Sprint specialist | `python rl/train.py --name sprint --courses sprint --steps 2e6 --demos 200 --seed 2` |
| One policy for every map | see `meta.base.command` in `policies/allround.json`: the daily layouts of the time both ways, `trail*10`, Comet, Sunridge, Sprint, `training*2`; 15M steps, 600 demos. Then fine-tune it on new tracks: `meta.base.stages` and `meta.command` are the two fine-tunes it has had. |
| Tomorrow's tracks too | weight `trail` up: a fresh procedural daily-style track every run |
| Fine-tune for a new level | `python rl/train.py --name newmap --courses "newmap*3,training" --init rl/policies/allround.pt --steps 3e6` |
| Pure RL, no bot help | `--demos 0 --strict 0.25` (the default) |
| Compare with a library | `python rl/train_sb3.py --algo ppo --courses sprint --steps 2e6` (also `a2c`, `dqn`) |
| Faster on Apple Silicon | `--workers 6 --envs 96` (one Node process per worker; the small network is faster on CPU than on `--device mps`) |

Copy a policy you want to keep from `rl/runs/` (git-ignored) into `rl/policies/`. Checked-in policies:

| File | Trained with | Greedy result | Best scripted bot |
| --- | --- | --- | --- |
| `policies/sprint.json` | The sprint-specialist recipe: 2M steps, about 2 minutes on 4 cores | Sprint 15.95 s clean. Sunridge 64.4 s clean but slow. Misses 57% of gates on unseen tracks. | Sprint 17.1 s |
| `policies/allround.json` | The every-map recipe (15M steps, about 25 minutes on 4 cores), then four fine-tunes: the five-track pack (5M), the gate-free daily tracks (6M), the ten-track pack (6M), and all fifteen tracks with the wall slowdown (8M, about 20 minutes) | All 33 courses (the 15 daily tracks both ways, Comet, Sunridge, Sprint) finished with no falls or penalties. Medals on all 30 daily layouts: 2 gold, 20 silver, 8 bronze. Fox Run 45.2 s, Knife Edge 49.3 s, Hairpin Wall 55.0 s, The Long Traverse 58.3 s. | Fox Run 45.1 s, Knife Edge 48.8 s, The Gauntlet 48.6 s |

Each `.json` has a matching `.pt` checkpoint for `--init` fine-tuning. The file's `meta` records the command that trained it and, for a fine-tune, the one that trained its base (`meta.base`) and any fine-tunes in between (`meta.base.stages`). Older commands name tracks that have since been replaced.

The all-round policy races with the best bots. Against twenty of them it comes 2nd, behind only the top ace, on Fox Run (0.1 s back), Knife Edge (0.4 s), Avalanche Alley, Crevasse Field and The Gauntlet. It is also the "AI" rival players can race from the game menu (Rivals → 3 + AI or AI only). When the walls changed from a hard stop to a rough strip that bleeds speed, and five expert tracks arrived, the previous policy still finished everything but took up to 78 s on Hairpin Wall, and the ten-track fine-tune fell off Knife Edge's exposed edges 8 times in one run. 8M steps weighted 3× towards the new tracks (`meta.command`) brought every layout to a medal with no falls, and Summit Line from 63.7 s to 51.2 s. That is the "Fine-tune for a new level" recipe above. It still sees trees only through a coarse 4×5 grid and cannot see which lane edges are exposed; observation features for both, and a retrain, are the next step. The sprint specialist beats every bot on the sprint and nothing else, which is the point of the "generalise" lesson below. For believable leaderboards use the bots. For a "pro" rival in a video, use a policy, or sample it more loosely (`new PolicyDriver(course, policy, { greedy: false, temperature: 1.5 })`).

## The environment

Each skier steps 3 game ticks per decision (20 decisions per second, `--frame-skip`). That is about a human's tapping rate.

**Actions** (`Discrete(9)`): steer {left, straight, right} × stance {glide, tuck, brake}. Index = `stance * 3 + steer + 1`. Hop is left out.

**Observation** (98 floats, roughly in [-1, 1], defined once in `src/opponents/Observation.mjs`, version 2):

| Features | Count |
| --- | --- |
| Speed, heading, slip, grounded, vertical speed, tuck, brake | 7 |
| Edge state: pressure, carve energy, edge direction, how long the skis have run flat, skidding | 5 |
| Position in the lane, lane half width, distance to finish, slope near and far, next roller crest, on ice, in powder | 8 |
| Where the lane goes: its centre 10, 25 and 45 m ahead, relative to you | 3 |
| Next branch lane: distance to the fork, which way it goes, whether it holds a gap jump | 3 |
| Next 3 gates: present, distance ahead, offset to the window, window width (rings, arches) or side (flags), clearance | 18 |
| Next jump: distance, is it a gap, offset to the lip, ramp width (side hits are narrow), is it a cliff drop | 5 |
| Next bonus gate not yet passed: distance, offset, radius, air only | 4 |
| Moguls: in a mogul field, distance to the next one on your lane, can standing up launch you here | 3 |
| Next boost pad: distance, offset | 2 |
| Snow grid 4 ahead × 5 across: is it ice, is it rough (powder, off the lane, trees and rocks) | 40 |

The edge features let a policy time linked turns: hold a turn, let the skis run flat for 3–10 ticks, then turn the other way (see `src/player/Edges.mjs`).

The skier never sees the course name, so the same policy can run any map. If you change a feature, bump `OBS_VERSION`. Old policy files are then refused, not silently misread.

**Reward**, in seconds, defaults in `DEFAULT_REWARD` in `bridge.mjs`, override with `--reward '{"steer_change": 0.01}'`:

```
r = Δdistance / 25 m/s  -  Δtime  -  2 × missed gates  +  1 × bonus gates  +  shaping
```

Summed over a run, the first four terms equal *(course length / 25) - (your total time)*. Return is how many seconds you beat a 25 m/s reference skier by, so the reward agrees exactly with the leaderboard. Shaping adds two small terms:
- `gate_shaping` is a potential-based pull into the clean window of the next gate (inside the ring, or on the correct side of a flag) ([Ng et al. 1999](https://people.eecs.berkeley.edu/~pabbeel/cs287-fa09/readings/NgHaradaRussell-shaping-ICML1999.pdf)). It speeds up learning without changing which policy is best.
- `steer_change` is a tiny cost per left↔right flip, so trained skiers look smoother and more human on video.

A run ends at the finish line, or is truncated at `length / 6 + 20` seconds. Truncated runs are bootstrapped with the critic's value, not treated as dead ends.

## What we learned training it (worth reproducing)

These experiments each ran 1.5M steps on the sprint, about 90 seconds each, on the first version of the physics (before edge pressure and linked turns). The lessons carried over to the daily tracks.

1. **Plain PPO found a loophole.** One seed learned to tuck straight down the left edge at x ≈ −20 m. That passes every red gate (they only require being left of the flag), misses every blue one, and finishes in 22 s. Another seed skipped the same 3 gates every run. Both are local optima: switching to a real slalom line costs more in the short term than the policy can see. More entropy (`--ent-coef 0.03`) did not get it out.
2. **Stronger gate shaping helped** (0.5 → 2.0, now the default): down to one habitual miss.
3. **A harsher miss penalty that eases back to 2 s** (`--miss-start 6`) made things *worse*: the skier learned to crawl and brake. It is kept as an option so you can see this for yourself.
4. **Strict mode fixed the loophole** (`--strict 0.25`, now the default). For the first quarter of training a missed gate ends the run, and the rest of the course is charged at reference pace, so crashing out on purpose never pays. The edge-hugging seed then learned a clean 15.8 s sprint, faster than any bot. Over four seeds at 2M steps, two learned clean runs (15.43 and 15.45 s) and two kept one skipped gate. RL results depend on the seed, so try two or three.
5. **Behaviour cloning is the most reliable** (`--demos 200`). The policy first copies elite scripted bots (supervised learning on their key presses, about 78% agreement). PPO then improves on them. It is clean from the first update, and all three seeds tried ended clean (15.55, 15.95 and 16.57 s). The trade-off: the policy starts near the bots' style and has to un-learn some of it to go faster.
6. **A sprint specialist does not generalise.** It misses about half the gates on unseen procedural maps. Training on `training` (a new random course every run) is what teaches it to read gates in general.

Ideas to try next: add a recurrent layer or frame stacking and compare; train a "cautious" persona with a larger `steer_change`; add the bots as visible obstacles and give the observation their positions; replace behaviour cloning with DAgger; search reward weights with Optuna.

## Files

| File | What it does |
| --- | --- |
| `bridge.mjs` | Node server: batched envs, reward, strict mode, bot demonstrations, level discovery. `node rl/bridge.mjs --selftest` benchmarks it. |
| `skidle_gym/` | `SkidleEnv` (`gymnasium.make("Skidle-v0")`), batched `SkidleVecEnv`, SB3 adapter, policy network and JSON export |
| `train.py` | PPO from scratch in one commented file (CleanRL style), plus strict curriculum and behaviour cloning |
| `train_sb3.py` | The same task with Stable-Baselines3 PPO, A2C or DQN, exported to the same JSON |
| `evaluate.py` | Greedy runs on named and unseen maps |
| `showcase.mjs` | Builds `showcase.json`, the numbers and training curves behind [ai.html](../ai.html) |
| `race.mjs` | Headless race of policies against bots through the browser code path. `--ghost` saves a ghost the game can load. |
| `../admin.html` | The same evaluate, race and arena steps in the browser, plus a training command builder and curves from `progress.csv` |
| `policies/` | Trained policies kept in git |

**Courses.** Every daily track by id, plain or mirrored (`corduroy`, `corduroy/mirror`, `larch-woods`, `bobsled`, `hairpin-wall`, …), `daily` (today's) or `daily:2026-12-24`, `comet`, `sunridge`, `sprint`, any new level in `src/levels/` (found automatically when its exported function returns a course), `trail` (a fresh procedural daily-style track each run), `trail:<seed>` (one fixed one), and `training` / `training:<seed>` (the older slalom-style procedural maps). New tracks added to `src/tracks/Tracks.mjs` join the list on their own. Weight them with `*`, e.g. `"corduroy*2,trail"`. `node rl/bridge.mjs --selftest` lists nothing but benchmarks; Python's `skidle_gym.list_courses()` lists them all.

**Troubleshooting.** "Node.js 18+ is required" means Node is missing or not on `PATH`: install it or set `SKIDLE_NODE=/path/to/node`. "Policy was trained on observation vN" means the policy needs retraining or re-exporting after an observation change. If training is slow, raise `--workers`. If a run stalls at a fixed number of misses, see the lessons above.
