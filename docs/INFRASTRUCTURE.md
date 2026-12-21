# Daily infrastructure

Everything around the game: recording runs, the leaderboard API, player data and the daily Instagram package.

```
 player's browser                    Vercel                      Supabase
 ───────────────                     ──────                      ────────
 game records the keys held   POST   api/runs.mjs                runs, players,
 on every 60 Hz tick  ──────────────▶ replays the inputs, ──────▶ events tables,
 (~1.5 KB per run)                   checks the claimed time     analytics views
 play events  ──────────────────────▶ api/events.mjs  ─────────▶
 finish screen rank  ◀────────────── standing for the day

 GitHub Actions, daily 12:20 UTC
 pipeline/daily.mjs: load yesterday's runs ▶ replay and re-verify ▶ stats + caption
   ▶ render reel.mp4 (every best run at once) + lines.png ▶ reels bucket ▶ studio.html
   ▶ optionally post to Instagram
```

## Why runs are stored as inputs

`stepSkier` is deterministic, so a run is fully described by the keys held on each tick. [Inputs](../src/race/Inputs.mjs) run-length encodes them: one letter per key combination and a repeat count. That gives three things at once:

- **Verification.** The server replays every submission and compares frames and penalties with the claim ([Replay](../src/race/Replay.mjs)). `verified` matches exactly. `drift` means penalties match and the finish is within 3 ticks, allowing for floating-point differences between JS engines; the replayed time is used. `mismatch` and `stale` are stored but never ranked. Malformed or unfinished runs are refused.
- **The video.** The pipeline re-simulates every player's run, so it can draw them all on one mountain.
- **Re-analysis.** Any new metric (where people brake, which shortcut pays off) can be computed later from stored inputs.

`simFingerprint()` hashes a scripted run on the launch-day track plus the data of every track in the rotation. It changes whenever physics, terrain or any track change. Clients send it with each run, and the pipeline warns when a day mixes fingerprints.

> **Changing physics splits a day.** Runs recorded before a rules change replay differently afterwards. The pipeline drops them from the video with a warning. Ship physics or terrain changes rarely, ideally together with a new course, and expect that day's reel to show only post-change runs.

## Daily courses

The game owns the rotation: [tracks/Daily.mjs](../src/tracks/Daily.mjs) cycles the tracks in [Tracks.mjs](../src/tracks/Tracks.mjs) (five at the moment, green to double black), mirrored on alternate laps, from puzzle #1 on 20 December 2026. Days roll over at each player's local midnight, like Wordle.

[daily/Daily.mjs](../src/daily/Daily.mjs) is the infrastructure's view of the same thing. `dailyCourse(dateKey)` builds the track for a calendar date and tags it with `day`, `courseId` (for example `fox-run/mirror@2026-12-27`), `dateKey` and `title`. The server, the pipeline and the client all go through it. A test checks it agrees with the game's own `dailyTrack()` for every date. `LAUNCH_DATE` there must match `FIRST_DAY` in the game.

Only today's daily track is submitted and ranked. Practice routes (`#full`, `#sprint`, `#comet`, `#track/…`) stay on the device.

The same layout comes back every two laps of the rotation (10 days with five tracks), so inputs saved from a run on its last appearance would verify again on the repeat. Doing that takes custom tooling and only replays a run that was once really skied; see hardening below.

## What is tracked

All anonymous: a random player id in local storage, no accounts, no personal data.

| Data | Where | Used for |
| --- | --- | --- |
| Every finished run: inputs, time, penalties and gates missed (gated tracks only), shortcut lanes taken, pumps, grazes (trees and rocks hit), top speed in mph, attempt number | `runs` | Leaderboards, the reel, where people crash, which lines pay off |
| Player: friendly alias, first and last day, days played, streak, device, country (from Vercel's IP header), timezone | `players` | Retention, streaks, audience |
| First-touch attribution: `utm_source`, `utm_medium`, `utm_campaign`, `?ref=` or referrer host | `players.source…` | Is Instagram bringing players? |
| Events: session, start, abandon (with distance reached), share | `events` | Funnel: visit → start → finish → share |

Use `?utm_source=instagram&utm_campaign=bio` on the link in bio (and a different campaign per story or post) to measure what each one brings in.

Aliases such as "Swift Marmot" are derived from the player id, so leaderboards and videos never show user-typed names and need no moderation.

### Analytics views

Run these in the Supabase SQL editor:

```sql
select * from daily_summary order by day desc;   -- track, players, new players, median, clean %
select * from daily_lines order by day desc;     -- % of players whose best run took each shortcut
select * from daily_funnel order by day desc;    -- visitors, starters, abandons, sharers
select * from retention order by cohort_day;     -- D1 / D7 / D30 return rates
select * from acquisition order by day desc, new_players desc;
-- Hardest gate yesterday, from first attempts (gated tracks; today's daily tracks have none):
select i + 1 as gate, round(100.0 * avg((substr(gate_log, i + 1, 1) = '0')::int), 1) as miss_pct
from runs, generate_series(0, 30) i
where day = (select max(day) - 1 from runs) and mode = 'daily' and attempt = 1
  and i < length(gate_log)
group by i order by i;
```

## The daily package

`pipeline/daily.mjs` writes `out/day-N/`:

| File | What |
| --- | --- |
| `reel.mp4` | 1080×1920, 30 fps, about 55–75 s. Every player's best run at once on the day's track, in its own light: a starting corral, a chase camera that follows the pack around the bends and rises overhead when trees or a cliff would block the view, bursts where skiers hit trees (green) and rocks (grey), live "% took it" over each shortcut (and "% missed" over gates, on gated tracks), podium as medalists finish, a results card. |
| `cover.jpg` | The opening frame, for the reel cover. |
| `lines.png` | 1080×1350 poster: the track from above in true geometry, cut into strips, with every line, the shortcuts, kickers and gaps, trees and rocks, a red mark wherever a run crashed (or missed a gate) and the podium's lines. Good as a carousel slide or story. |
| `caption.txt` | Caption with the podium and real stats. |
| `stats.json` | Everything computed for the day, including `cleanPct` (best runs with no tree or rock hit), `crashZones` (players who crashed in each named section, such as "Boulder Field") and `scrapePct` (runs that scraped a side wall). |

Rendering steps headless Chromium frame by frame (WebGL on the CPU) and pipes frames to ffmpeg, so output is identical on any machine. Expect about 8 minutes per reel on a CI runner. Size stays under about 40 MB, inside Supabase's 50 MB free-tier upload limit.

Videos made from synthetic players carry a red "do not post" banner, and posting them is refused.

Instagram's licensed music can't be added through the API. Posting by hand from the studio page lets you pick a trending track, which usually helps reach. Automatic posting is there for days you don't want to.

## Run it locally

```bash
npm run dev                                   # game + API on :8000, runs saved to .data/
node pipeline/simulate.mjs --date 2026-12-20 --players 300   # rehearsal players (the src/opponents bots)
node pipeline/daily.mjs --day 1 --data .data --upload        # render into out/
```

Then open `localhost:8000/studio.html`. `--frames 150` renders a five-second preview. `--no-video` skips rendering. Rendering needs ffmpeg and Playwright (`npm install playwright && npx playwright install chromium`).

## Production setup

Already provisioned:

- **Supabase** project `Skidle` (`https://hzzzwefftulmcxcuoxpr.supabase.co`) with both migrations applied. Schema changes go in a new migration file.
- **Vercel** project `skidle`, linked to this repository. Pushes deploy: `main` to production, other branches to previews. `SUPABASE_URL` is set.

Still to do by hand: copy a secret key from Supabase and add it to Vercel and GitHub (steps 1–3), then step 4 if you want automatic posting. Until `SUPABASE_SECRET_KEY` is set on Vercel, `/api/runs` and `/api/leaderboard` answer 500 and the game keeps finished runs in its local outbox to retry.

From scratch:

1. **Supabase.** Create a project and apply `supabase/migrations/` (SQL editor or `supabase db push`). This makes the tables, views, functions and a public `reels` bucket. Copy the project URL and a secret key (Settings → API Keys → "Publishable and secret API keys", the `sb_secret_...` one; the legacy `service_role` key also works but Supabase retires legacy keys at the end of 2026). Keep the secret key server-side only. The code sends `sb_` keys on the `apikey` header alone, as Supabase requires.
2. **Vercel.** Import the repository with no build command. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as environment variables. The game, `studio.html` and `/api/*` deploy together.
3. **GitHub Actions.** Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as repository secrets. `Daily reel` runs at 12:20 UTC, after the day has ended in every timezone, and can also be run by hand for any day.
4. **Instagram (optional).** With a professional account linked to a Meta app that has `instagram_content_publish`, add `IG_USER_ID` and `IG_ACCESS_TOKEN` secrets. Run the workflow with "Post the reel", or set the repository variable `AUTO_POST=true` to post every day. Long-lived tokens expire after 60 days unless refreshed.

The studio page is public but unlisted (`noindex`). Turn on Vercel deployment protection if it should be private.

## Hardening still to do

- Rate limiting per player and IP on `/api/runs`. Each run takes at least half a minute to play, so limits can be strict.
- Detecting scripted inputs (impossibly regular key timing). Replays prove a run is physically possible, not that a human played it.
- Keeping old simulation versions, so a rules change doesn't drop that day's earlier runs from the reel.
- Flagging a submission whose inputs match an earlier run on the same layout's last appearance (store a hash of `inputs`).
