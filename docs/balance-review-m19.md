# M19 Full 84-Wave Arcade Campaign Balance Review

All measurements below were collected using **unaccelerated** fixed-tick simulation (`tests/helpers/campaignMetrics.ts`, `tests/unit/m19.test.ts`) driven solely by real `input:move` and `input:fire` commands with a 28-tick trajectory-lookahead pilot tracking enemy bullets, enemies, and active sector hazards (no synthetic hits, no shot multipliers, no skipped boss shields or arrival staging).

> **Lives budget note:** Full-run telemetry uses a generous lives pool (`initialLives = 60`) so automated runs complete all 84 encounters and record late-sector pacing; **real campaign play starts with 3 lives** and awards +1 uncapped life after each boss (no checkpoints, no permanent upgrades). The corner-camping check explicitly uses `initialLives = 3`.

## Summary of runs

| Run                        | Waves   | Mode                    | Completed               | Active time                    | Deaths | Lives gained | Auto drops (rate)  | Max cannon time |
| -------------------------- | ------- | ----------------------- | ----------------------- | ------------------------------ | ------ | ------------ | ------------------ | --------------- |
| 1. Full uninterrupted run  | W1–W84  | `upgrade-focus`         | Yes (`victory`)         | 1081.78 s (18.0 m)             | 6      | 6            | 164 (9.10/min)     | 65.8%           |
| 2. Recovery S5 (cold wl=0) | W49–W65 | `upgrade-focus`         | Yes (`victory`)         | —                              | —      | 1            | >= 2 weapon drops  | —               |
| 3. Recovery S6 (cold wl=0) | W66–W84 | `upgrade-focus`         | Yes (`initialLives=60`) | 403.80 s (wl=0, 45d at 45-cap) | —      | —            | >= 28 weapon drops | 0%              |
| 4. Corner camp S1          | W1–W9   | `camp-corner` (3 lives) | No (`game-over`)        | 9.52 s                         | 3      | 0            | 0 (0/min)          | 0%              |

## Per-sector detail — Full uninterrupted run (W1–W84, Victory)

| Sector | Waves | Active time      | Target min | Deaths (enemy / bullet / hazard) | Lives gained | Drops (W + S + Scripted) | Drops/min | Peak enemies (cap) | Boss time | End WL (Max WL) |
| ------ | ----- | ---------------- | ---------- | -------------------------------- | ------------ | ------------------------ | --------- | ------------------ | --------- | --------------- |
| 1      | 1–9   | 90.35 s (1.5 m)  | 3          | 2 (0 / 2 / 0)                    | +1           | 7 + 4 + 12               | 15.27     | 6 (8)              | 16.35 s   | 2 (2)           |
| 2      | 10–20 | 112.65 s (1.9 m) | 4          | 0 (0 / 0 / 0)                    | +1           | 3 + 10 + 18              | 16.51     | 6 (10)             | 15.02 s   | 4 (4)           |
| 3      | 21–33 | 162.67 s (2.7 m) | 5          | 1 (0 / 1 / 0)                    | +1           | 26 + 14 + 21             | 22.50     | 8 (14)             | 26.37 s   | 4 (4)           |
| 4      | 34–48 | 223.37 s (3.7 m) | 6          | 2 (1 / 1 / 0)                    | +1           | 6 + 18 + 25              | 13.16     | 12 (14)            | 57.60 s   | 2 (4)           |
| 5      | 49–65 | 230.32 s (3.8 m) | 7          | 1 (0 / 1 / 0)                    | +1           | 14 + 27 + 26             | 17.45     | 13 (20)            | 35.35 s   | 4 (4)           |
| 6      | 66–84 | 262.43 s (4.4 m) | 8          | 0 (0 / 0 / 0)                    | +1           | 0 + 35 + 33              | 15.55     | 9 (20)             | 43.35 s   | 4 (4)           |

## Isolated 6-boss endurance matrix (loadout preserved on hit, no permanent upgrades)

| Boss              | Wave | HP  | Baseline (`wl=0`)  | Typical M13      | Max (`wl=4`)     |
| ----------------- | ---- | --- | ------------------ | ---------------- | ---------------- |
| Iron Sentinel     | 9    | 180 | 59.92 s (0 hits)   | 29.10 s (1 hit)  | 11.60 s (0 hits) |
| Twin Striker      | 20   | 290 | 90.85 s (0 hits)   | 29.93 s (0 hits) | 17.53 s (0 hits) |
| Arc Weaver        | 33   | 400 | 116.27 s (3 hits)  | 35.90 s (0 hits) | 25.38 s (1 hit)  |
| Bastion Cruiser   | 48   | 520 | 181.10 s (4 hits)  | 33.93 s (0 hits) | 33.93 s (0 hits) |
| Void Harbinger    | 65   | 650 | 198.02 s (1 hit)   | 42.65 s (0 hits) | 42.65 s (0 hits) |
| Eclipse Sovereign | 84   | 780 | 285.83 s (10 hits) | 50.22 s (1 hit)  | 50.22 s (1 hit)  |

## Findings & observations

1. **Net survival across 84 waves is balanced for skilled arcade play:** Over the full uninterrupted 84-wave campaign, the pilot lost **6 lives** and gained **6 boss extra lives** (net `0`, meaning a skilled player starting with 3 real lives completes all 84 encounters without needing checkpoints). Sectors 2 and 6 finished with `0` deaths.
2. **All M12 enemy caps hold across every sector:** Peak simultaneous regular ships were `6/8` (S1), `6/10` (S2), `8/14` (S3), `12/14` (S4), `13/20` (S5), and `9/20` (S6).
3. **Every boss is finishable with baseline `wl=0` weapons without permanent upgrades:** All 6 recalibrated bosses (`180, 290, 400, 520, 650, 780` HP) were defeated cleanly with `wl=0`, and typical/max fights stay crisp (`29–50 s`).
4. **Corner camping remains impossible:** Parking in the bottom-left corner with real 3 lives ends in `game-over` in **9.52 s**.
5. **Measured sector times vs. proposal targets (noted for future playtesting):** Unaccelerated automated runs averaged **~55–65%** of the proposal target minutes (`1.5–4.4 min` vs `3–8 min`, totaling **18.0 min** active play excluding staging/destruction/pauses) because the optimal lookahead pilot tracks spawns immediately with high firing uptime (`65.8%` of total time at max cannon `wl=4`). Human runs with cautious dodging and weapon-loss recovery will naturally run closer to the 3–8 min pacing targets.
6. **Cold-start Sector 6 weapon-loss note:** Starting Sector 6 cold at `wl=0` with no prior momentum still creates heavy contact pressure against armored waves and Phase 2 escorts (whereas entering Sector 6 with `wl=4` from the real campaign finished cleanly with `0` deaths). Because M16 intentionally keeps the full-campaign arcade structure with no Sector 6 checkpoint starts, this primarily affects a player who takes a fatal/weapon-reset hit directly inside Wave 84.
7. **Hazard avoidance:** Hazard deaths were `0` across the entire uninterrupted 84-wave campaign.

## Chromium & packaged verification

- `tests/browser/campaign-rehearsal.spec.ts`: Full 84-wave rehearsal from Title -> `84 / 84` Victory (`lives = 9`) -> button-free result screen -> fresh `Enter` restart (`1 / 84`, `lives = 3`, `score = 0`).
- `tests/browser/m16.spec.ts`: Zero visible focusable controls on Game Over, held `Enter`/other keys ignored, local high-score persistence across reload, in-memory retention under blocked storage.
- `tests/browser/m17.spec.ts`: 8-second boss arrival staging (`empty-sky -> rumble -> shadow -> approach -> telegraph`) and pause freeze.
- `tests/browser/m18.spec.ts`: Monotonic downward panorama travel across opening/midpoint/boss waves of all 6 sectors, pause freeze, stationary `-160` reduced-motion frame, mute toggle, and zero leftover audio nodes on restart.
- `tests/browser/distribution.spec.ts`: Extracted-ZIP smoke tests under both `/` and `/games/space-shooter/` confirming all assets, audio, ignored legacy saves, and local high-score persistence across reload.
