# Pit Wall build kit

Unofficial Formula One stats site for f1.kvpv.com.au (Cloudflare Pages).

## Build

    node build.mjs --site https://f1.kvpv.com.au

Writes `../public/`: `index.html` (single self-contained page), `version.json`, `_headers`, `og.png`, `apple-touch-icon.png`.
Upload the contents of `public` to Cloudflare Pages. A new build changes `version.json`, which shows visitors the "New version available" notice.

## Source (`src/`)

- `template.html`: page shell, banner, sticky bar, tabs
- `styles.css`: palette (racing red / carbon / grey), light and dark mode
- `core.js`: cache (IndexedDB), polite request queue, Jolpica + OpenF1 data layer, router, tables, glossary, haptics, settings
- `charts.js`: inline SVG charts (line, hbar, vbar, donut, dumbbell, scatter map, heatmap, stints, sparklines)
- `pages-a.js`: Home, Season, Race
- `pages-b.js`: Drivers, Driver, Teams, Team
- `pages-c.js`: Tracks, Track, Records, Glossary, Guide, Settings, hidden Lights Out game (tap the big logo 5 times)

## Data

- Jolpica F1 (`https://api.jolpi.ca/ergast/f1/`): 4 requests/sec burst, 500/hour per visitor IP, max 100 rows per page. The queue spaces requests 300 ms apart and retries 429s.
- OpenF1 (`https://api.openf1.org/v1/`): tyre stints for 2023+.
- Cache: past seasons 30 days, current season 20 minutes, driver/team/circuit histories 3 hours, all-time leaderboards 12 hours.

## Testing

`test/run.mjs` serves `public` and answers every API call from `test/mock.mjs` (synthetic data, not real results), then screenshots each page at 390px and 1280px and reports overflow and console errors:

    cd test && node run.mjs                      # all pages, 390 + 1280
    DARK=1 node run.mjs "/,/race/2025/5" 390     # dark mode, chosen pages

## Track maps (`public/tracks.json`)

Built by `data/build_tracks.py` and copied into `public/` by `build.mjs`. The site loads it only on track pages.

- Outline and official corner numbers/positions: F1 timing data via TracingInsights season repos (Apache-2.0), latest season each layout was raced. The script picks the lap trace that passes closest to every corner, which avoids tunnel/GPS drop-outs (Monaco).
- Corner names: tobi/track-atlas (MIT), whose names come from OpenStreetMap (ODbL) and Lovely Sim Racing (CC BY-NC-SA 4.0, non-commercial). Matched by turn number where counts agree, otherwise by lap position; placeholder names (T5, Curva 4, Chicane) are dropped.
- Madrid and Mugello have no published corner data yet, so they show the outline only.

To rebuild: clone (blob-less) TracingInsights/2019, 2020, 2021, 2025, 2026 as ti2019 … ti2026 in one folder, check out the `corners.json` and `*_tel.json` files the script reads, then run
`python3 -I data/build_tracks.py <folder> <track-atlas>/tracks.jsonl data/tracks.json`.

## Corner speed and gear data

`build_tracks.py` also adds, per corner, the median slowest-point speed (`v`), average speed over ~90 m (`a`), gear at the slowest point (`g`) and average gear (`ga`), plus `b1` (braking point into turn 1, m from the line) and per-path-point speed/gear traces (`sp`, `gr`). They come from the median of up to ~36 race laps per Grand Prix. To fetch those laps, check out `Race/*/*_tel.json` files from the TracingInsights repos (two laps per driver is plenty), then re-run the builder as above.

## Self-hosted history (public/data)
- `kit/data/build_hist.py <csv dir> public` turns the TracingInsights RaceData CSVs (Ergast schema) into `public/data/core.json`, `public/data/laps/<year>-<round>.json` and `public/data/version.json`.
- `.github/workflows/refresh-data.yml` runs this twice a day (06:17 and 18:17 UTC) and commits only when the data changed, which redeploys the site. It can also be run by hand from the Actions tab.
- In the browser, `kit/src/local.js` (LOCAL.query) answers the same Ergast-style paths the site used to ask Jolpica for. Jolpica is still used for `current.json`, schedules of seasons with races to come, and any season where a finished race isn't in the hosted copy yet; if Jolpica fails, the hosted copy is used anyway.

## Tyre guide (public/tyre.json)
- `kit/data/build_tyre.py <tracing_insights_root> kit/data/pirelli.json public/tyre.json`
- Telemetry scores (braking, traction, lateral, tyre stress, downforce, track evolution) are scaled 1-5 across the current calendar. Hungaroring uses 2025 laps because the 2026 position data is degraded.
- `kit/data/pirelli.json` holds Pirelli's compound choices and the asphalt levels read from Pirelli's race-preview text. Update it each season.
- `public/data/pits.json` (built by build_hist.py): per circuit, median pit-stop loss under green and under neutralised laps, plus the share of recent races with a safety car, VSC or red flag (detected from lap times: field median ≥ 20% slower than normal).
- Tyre load per corner of the car (`tyres` in tyre.json): braking 40/40/10/10 front/rear, slow-corner traction on the rears, cornering 80% on the outside pair (acc_y > 0 is a left-hander), front/rear 55/45.

## Trends and gap map
- `pages-d.js`: Trends page. Per rules era (`ERAS`), compares each team/driver's qualifying and race positions with their own era average, then correlates with the tyre-guide track scores. Add a new era by appending to `ERAS` and keep eras apart.
- `world.js`: Natural Earth 110m land outline (half-degree, delta-encoded) for the circuit map.
- `DRAW.qgap` (charts.js): qualifying gap map on race pages, with a Bars toggle.

## Download all data (Settings)
`offline.js` (`DL`) stores every `data/laps/<year>-<round>.json` in IndexedDB one at a time (about 3s apart), resumes on later visits and tops up after new races. Lap cache keys are `local:laps2:<year>-<round>` (not tied to the data version, since finished races don't change); bump `LOCAL.LK` if lap file contents ever change.

## Race lab, stories and games
- `data/build_tel.py <public> <work> <year>`: downloads TracingInsights telemetry one race at a time and writes `public/data/tel/<y>-<rd>-{q,r,s}.json` (qualifying laps and circuit line, replay, lap times and tyres) plus `data/style/<y>-<rd>.json`. Skips races already done; `--force`, `--only <round>`, `--qonly`.
- `data/build_models.py <public>`: win probability, ratings, title odds, retirements, tyre models, driving styles. `wp_features.py`, `ratings.py` and `season_odds.py` hold the maths; `wp_model.json` holds the trained win-probability weights and their cross-validated accuracy.
- `data/next_season.json`: next season's calendar and line-ups for the season simulator and tipping. Update it by hand when seats or dates change, and each December.
- The GitHub Action runs both scripts after each race.
- Pages: `lab.js` (hub, loader, player), `ghost.js`, `replay.js`, `track3d.js`, `models.js` (win probability, ratings, styles), `whatif.js` (season, strategy, alternate history), `stories.js`, `games.js`.
- `functions/api/tips.js` (repo root) is an optional Cloudflare Pages Function that keeps family tips in step between phones. It does nothing until a KV namespace is bound to the Pages project with the variable name `TIPS`; without it, tips are shared by link.
- `test/shot.mjs "<route>|<js>|<name>;;…" 390,1280 [dark]`: quick screenshots with overflow and error checks.
