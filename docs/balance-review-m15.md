# M15 Campaign Balance Review

All measurements below were collected using **unaccelerated** fixed-tick simulation (`tests/helpers/campaignMetrics.ts`, `tests/unit/m15.test.ts`) driven solely by real `input:move` and `input:fire` commands with a 28-tick trajectory-lookahead pilot tracking enemy bullets, enemies, and active sector hazards (no synthetic hits, no shot multipliers, no skipped boss shields).

> **Lives budget note:** Runs 1-4 use `initialLives = 30` so automated balance telemetry observes full-sector pacing and boss durations past an early mistake instead of halting on the 3rd hit (real campaign play keeps **3 lives** per `specs/011-combat-difficulty.md`). Run 5 (corner camping) explicitly uses `initialLives = 3`.

## Summary of runs

| Run                  | Start-End   | Mode                      | Lives | Completed          | Active time | Lives lost | Auto drops (rate) | Max cannon time |
| -------------------- | ----------- | ------------------------- | ----- | ------------------ | ----------- | ---------- | ----------------- | --------------- |
| 1. New game          | W1-W30      | `standard`                | 30    | No (cap in S6)     | 1385.53 s   | 29         | 33 (1.43/min)     | 0%              |
| 2. Checkpoint S2     | W6-W10      | `standard` (`wl=0`)       | 30    | Yes                | 144.93 s    | 1          | 5 (2.07/min)      | 0%              |
| 2. Checkpoint S3     | W11-W15     | `standard` (`wl=0`)       | 30    | Yes                | 122.30 s    | 1          | 6 (2.94/min)      | 0%              |
| 2. Checkpoint S4     | W16-W20     | `standard` (`wl=0`)       | 30    | Yes                | 83.15 s     | 0          | 6 (4.33/min)      | 0%              |
| 2. Checkpoint S5     | W21-W25     | `standard` (`wl=0`)       | 30    | Yes (with 30k cap) | 271.70 s    | 6          | 8 (1.77/min)      | 0%              |
| 2. Checkpoint S6     | W26-W30     | `standard` (`wl=0`)       | 30    | No (cap in B6)     | 500.00 s    | 25         | 4 (0.48/min)      | 0%              |
| 2b. Checkpoint S2-S6 | Each sector | `upgrade-focus` (`wl=0`)  | 30    | Yes (all 5)        | 91-355 s    | 0-6        | 3-7 auto/sector   | 0%              |
| 3. Early life loss   | W1-W20      | `standard` (hits W3, W12) | 30    | Yes                | 712.72 s    | 16         | 22 (1.85/min)     | 0%              |
| 4. Upgrade focus     | W1-W30      | `upgrade-focus`           | 30    | Yes (`victory`)    | 760.00 s    | 7          | 37 (2.92/min)     | 14.8%           |
| 5. Corner camp S1    | W1-W5       | `camp-corner`             | 3     | No (`game-over`)   | 9.52 s      | 3          | 0 (0/min)         | 0%              |
| 5. Corner camp S2    | W6-W10      | `camp-corner`             | 3     | No (`game-over`)   | 8.65 s      | 3          | 0 (0/min)         | 0%              |

## Per-sector detail — Run 4 (Upgrade focus, W1-W30, Victory)

| Sector | Active time | Deaths (enemy / bullet / hazard) | Drops (W + S + Scripted) | Drops/min | Peak enemies (cap) | Boss time | End WL (Max WL) |
| ------ | ----------- | -------------------------------- | ------------------------ | --------- | ------------------ | --------- | --------------- |
| 1      | 63.53 s     | 2 (0 / 2 / 0)                    | 2 + 1 + 5                | 7.56      | 7 (8)              | 31.15 s   | 1 (1)           |
| 2      | 60.03 s     | 0 (0 / 0 / 0)                    | 2 + 2 + 6                | 9.99      | 7 (10)             | 34.48 s   | 2 (2)           |
| 3      | 217.50 s    | 4 (2 / 2 / 0)                    | 4 + 3 + 5                | 3.31      | 8 (14)             | 190.33 s  | 0 (2)           |
| 4      | 175.65 s    | 1 (1 / 0 / 0)                    | 6 + 3 + 6                | 5.12      | 8 (14)             | 147.03 s  | 1 (1)           |
| 5      | 123.68 s    | 0 (0 / 0 / 0)                    | 4 + 4 + 7                | 7.28      | 11 (20)            | 94.30 s   | 3 (3)           |
| 6      | 119.60 s    | 0 (0 / 0 / 0)                    | 1 + 5 + 7                | 6.52      | 10 (20)            | 94.77 s   | 4 (4)           |

## Per-sector detail — Run 2b (Checkpoints S2-S6 from `wl=0`, `upgrade-focus`)

| Sector | Active time | Deaths (enemy / bullet / hazard) | Drops (W + S + Scripted) | Drops/min | Peak enemies (cap) | Boss time | End WL (Max WL) |
| ------ | ----------- | -------------------------------- | ------------------------ | --------- | ------------------ | --------- | --------------- |
| 2      | 91.37 s     | 1 (0 / 1 / 0)                    | 2 + 1 + 5                | 5.25      | 7 (10)             | 63.48 s   | 1 (1)           |
| 3      | 174.48 s    | 3 (1 / 2 / 0)                    | 5 + 2 + 6                | 4.47      | 10 (14)            | 144.63 s  | 0 (1)           |
| 4      | 354.67 s    | 6 (5 / 1 / 0)                    | 2 + 1 + 3                | 1.02      | 11 (14)            | 323.27 s  | 0 (0)           |
| 5      | 272.55 s    | 2 (0 / 2 / 0)                    | 3 + 3 + 7                | 2.86      | 10 (20)            | 243.10 s  | 0 (2)           |
| 6      | 150.98 s    | 0 (0 / 0 / 0)                    | 5 + 3 + 5                | 5.17      | 15 (20)            | 115.95 s  | 0 (0)           |

## Key M14 boss endurance baseline (loadout preserved on hit)

| Boss                  | HP   | Baseline (`wl=0`) | Typical M13  | Max (`wl=4`, 4 cores) | Phases  |
| --------------------- | ---- | ----------------- | ------------ | --------------------- | ------- |
| W5 Iron Sentinel      | 210  | 74.97 s (0h)      | 32.57 s (1h) | 8.72 s (0h)           | 1, 2, 3 |
| W10 Twin Striker      | 480  | 148.70 s (0h)     | 35.45 s (0h) | 15.97 s (0h)          | 1, 2, 3 |
| W15 Arc Weaver        | 660  | 193.93 s (5h)     | 44.02 s (1h) | 26.48 s (1h)          | 1, 2, 3 |
| W20 Bastion Cruiser   | 960  | 353.65 s (4h)     | 46.00 s (0h) | 35.45 s (0h)          | 1, 2, 3 |
| W25 Void Harbinger    | 1280 | 385.72 s (2h)     | 58.40 s (1h) | 45.07 s (0h)          | 1, 2, 3 |
| W30 Eclipse Sovereign | 1550 | 587.27 s (22h)    | 63.58 s (0h) | 59.33 s (0h)          | 1, 2, 3 |

## Findings & tuning assessment

1. **Corner camping is impossible:** Parking in the bottom-left corner loses all 3 lives in **9.52 s** (Sector 1) and **8.65 s** (Sector 2). Active dodging is required from the start.
2. **Hazard tracking eliminated avoidable hazard deaths:** Once the automated pilot accounted for active hazards, hazard deaths dropped to `0` across all of Run 4 (`W1-W30`) and all checkpoint starts.
3. **All enemy caps hold cleanly:** Peak simultaneous regular ships stayed within M12 caps across every run (`7/8` in S1, `5-7/10` in S2, `6-10/14` in S3, `8-11/14` in S4, `9-12/20` in S5, `10-18/20` in S6).
4. **M13 scarcity works as designed:** On identical zero-death, zero-recovery kill schedules across Waves 1-30 (313 regular kills, 41 scripted pickups), automatic drops fell 59% versus M11 (`63 -> 26`, PR #27). In live combat runs (Runs 1 & 4), total auto drops are higher (`33` and `37`) because damage resets trigger 6-kill recovery weapon drops. Under unaccelerated `upgrade-focus` play, the pilot reached `wl=4` cleanly in Sector 6 and spent **14.8%** of total campaign active time at max cannon level, finishing with **0 deaths** in Sectors 2, 5, and 6.
5. **Every checkpoint sector is recoverable when actively collecting drops (`Run 2b`):** All 5 checkpoints (Sectors 2-6) cleared from `wl=0` with `2-5` automatic weapon drops released per sector.
6. **Follow-up tuning observations (documented; no structural change applied in M15):**
   - **Boss weapon-loss cliff (Sectors 4-6):** Taking a hit inside late bosses strips both cannon stages and all `plasma-core-*` tiers while Phase 2 escorts remain non-farmable. In `standard` mode (ignoring drops), entering Boss 6 at `wl=0` let Phase 2 escorts build to `18` ships (`e:20` deaths over 500 s). Candidate future option: grant one scripted recovery weapon drop after prolonged `wl=0` boss fights, or revisit whether permanent `plasma-core` tiers survive boss damage.
   - **`fireCrossSalvo` center crossing gap (Sector 2):** ~22 px directly beneath the hull; outer lanes stay wide open and Boss 2 took `0` hits on typical/max calibration runs.
   - **`eclipse-lance` long baseline endurance (Sector 6):** 22 hits over 587 s on un-upgraded baseline (`wl=0`); 0 hits on typical (`63.58 s`) and max (`59.33 s`).

## Chromium verification

Verified in portrait Chromium (`390x844`) with `reducedMotion: "reduce"` via `tests/browser/m15.spec.ts`:

- Late-sector overlapping wave (Wave 26) renders cleanly with zero page errors.
- Pause freezes `enemies-remaining` and `lives` across `1500 ms` of elapsed virtual clock.
- Reloading mid-sector preserves the Sector 6 v1 checkpoint record untouched.
- Note: `chrome_devtools` MCP was unavailable in this session; verification ran via Playwright Chromium.
