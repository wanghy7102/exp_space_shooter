# Space Shooter development plan

**Next playable goal** — **M16–M19** of the [arcade campaign](../specs/012-arcade-campaign.md) are delivered on `main` (see [M19 balance review](balance-review-m19.md)); **M20** remains reserved for the former M12 pending its original description. Earlier milestone descriptions record historical behavior.

## Scope and status

The [product requirements](../specs/000-product-requirements.md) and approved sections of the linked specs record player decisions. The sequence, tasks, acceptance tests and tuning suggestions below are proposals. M0 passed local checks at `47d5421`, and PRs #1–#5 (M1–M4) are merged on `main` (`a5bf892`). M5 release candidate packaging and verification notes are in [release-candidate.md](release-candidate.md). No milestone has been marked accepted.

| Milestone | Requires                                     | Demonstration                                                  |
| --------- | -------------------------------------------- | -------------------------------------------------------------- |
| M0        | Node 24                                      | Calibration marker moves and wraps                             |
| M1        | M0                                           | Win or lose the first mixed wave                               |
| M2a       | M1                                           | Defeat the first boss and enter wave 6 with a reward           |
| M2b       | M2a                                          | Lose, continue and verify upgrades and scoring                 |
| M2c       | M2b                                          | Finish all 30 waves and reach victory                          |
| M3        | M1 for prototypes, M2c for final integration | Play a readable, scored boss fight with original art and music |
| M4        | M2c and M3                                   | Navigate, pause and recover using the keyboard                 |
| M5        | M4                                           | Run the packaged build from a clean extraction                 |

Each numbered item below is one proposed issue. Track implementation, test evidence and owner acceptance separately. Use the [test plan](../specs/008-testing.md) for every slice.

## M0 · Foundation

1. **Calibration** — Run the [event loop](../specs/007-architecture.md) at different frame rates. Unit tests verify equal tick counts and wrapping from the final pixel to zero. Chromium verifies visible movement. Keep the timing tests when replacing calibration in M1.

## M1 · First playable wave

Follow [controls](../specs/004-input-controls.md) and [gameplay](../specs/001-gameplay.md). Use simple original shapes until handling is stable.

1. **Steer and fire** — Move across the full field with either key layout. A tap fires once straight up even while strafing. Test all four edges, held Space, release and re-press in Chromium. Check constant projectile x in simulation.
2. **Face three enemies** — Spawn straight, zigzag and shooting enemies in one repeatable wave. Verify their paths, aimed fire and removal when offscreen. A missed shot must leave enemies intact.
3. **Resolve damage** — Display three lives. Test overlapping collisions, the last protected tick and the first vulnerable tick. The third unprotected hit stops combat. One destroyed target must emit one kill even when two shots connect.
4. **Finish and retry** — Show wave clear or game over, then allow a fresh retry. Run both paths twice in Chromium. Check that old projectiles, held inputs and event subscriptions do not carry over.

**Risk** — Manual fire can make dense groups impossible to clear. Playtest at a comfortable tapping pace before increasing enemy counts.

## M2a · First five waves

Use [progression and rewards](../specs/001-gameplay.md#approved-progression).

1. **Schedule waves** — Extend the first encounter through wave 5. Test that a gap between spawns cannot finish a wave and a cleared wave advances only once.
2. **Collect a pickup** — Show an active temporary effect and its expiry. Test collection, missed pickups and expiry across a wave boundary.
3. **Defeat the first boss** — Give the player a visible attack warning and boss health feedback. Defeat it once, grant one permanent upgrade and demonstrate the effect in wave 6. Test duplicate lethal hits and pickup expiry while upgraded.

**Risk** — Upgrades can change firing cadence. Test upgraded fire with Space held and released.

## M2b · Score and recover

Use [scoring](../specs/006-scoring.md), [checkpoints](../specs/010-cinematic-campaign.md#m9) and [navigation](../specs/005-ui-navigation.md).

1. **Score combat** — Display points and combo. Test two consecutive kills, a broken combo and duplicate kill events. Reconcile the displayed total against a fixed sequence.
2. **Settle bonuses** — Settle accuracy, survival and flawless bonuses at wave end. Show breakdowns on boss results. Test zero shots, a damaged wave and repeated result events. Award each bonus once.
3. **Save after rewards** — Persist the completed boss wave and earned upgrades together. Simulate failed writes and malformed reads. Show a recovery message and preserve the last usable save where possible.
4. **Continue after loss** — Use a wave 10 fixture with one life and nonzero points. After game over, continue into wave 11 with both upgrades, three lives and zero points. Verify after reload in Chromium. Check that a run lost before wave 5 offers no unearned checkpoint.

**Risk** — A save written before the reward can lose an upgrade. Test event order and reload immediately after boss defeat.

## M2c · Campaign and victory

1. **Build the remaining sectors** — Repeat one content task for each five-wave block ending at 10, 15, 20, 25 and 30. For each block, document the new challenge, test the boss trigger and play through from the previous [checkpoint](../specs/010-cinematic-campaign.md#m9).
2. **Close the campaign** — Validate exactly six boss battles across 30 waves. Wave 30 grants the final reward, saves completion and shows victory. Test reload and simultaneous lethal damage. No path starts wave 31.
3. **Tune difficulty** — Record deaths, clear times and missed shots by wave in playtests. Compare uninterrupted play with checkpoint restarts. Adjust spikes and replay affected sectors.

**Risk** — Winning with temporary pickups can hide an impossible restart. Test each sector with only the saved permanent upgrades.

## M3 · Cinematic presentation

1. **Art pass** — Apply the [visual direction](../specs/002-visual-design.md) to ships, bosses, planets, nebulae and explosions. Capture a crowded wave and boss fight. Verify enemy shots, player position and life count remain legible against the brightest background.
2. **Sound pass** — Integrate the [hybrid soundtrack](../specs/003-audio.md) and combat cues. Test first input, pause, mute, retry and return from a hidden tab. Listen for doubled tracks or missing hit cues.

**Risk** — Effects can conceal hazards or slow play. Compare frame times and seeded outcomes with effects enabled and reduced.

## M4 · Usability and playtest

1. **Keyboard navigation** — Exercise every route in [navigation](../specs/005-ui-navigation.md) without a mouse. Test visible focus, held keys on blur and resume without stray shots.
2. **Settings and layout** — Test mute, reduced motion, resizing and readable status text in a narrow and a wide browser window. Confirm critical damage feedback remains visible without flashes.
3. **Campaign rehearsal** — Complete a fresh run and a resumed run. Log blocking defects by wave, input sequence and build. Retest fixes before packaging.

**Risk** — Focus changes may consume lives. Confirm simulation time and pickup timers stop while paused.

## M5 · Release candidate

1. **Package** — Follow [distribution checks](../specs/009-ci-cd.md). Run the full suite on a clean checkout, extract the ZIP and test both root and nested paths. Verify assets load, play wave 1 and reload a checkpoint.
2. **Review** — Record version, controls, save compatibility, known issues, asset provenance and test evidence. Obtain owner sign-off before tagging or publishing.

**Risk** — A development server can hide broken production asset paths. Test the actual extracted files over local HTTP.

## Decisions before implementation

These are starting proposals for review. They do not change approved mechanics.

| Needed by | Proposed starting point                                                                                                                                                    | What to verify                                                          |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| M1        | Six enemies, two of each type, entering one second apart. One hit destroys a regular enemy. Contact or enemy fire costs one life, followed by 1.5 seconds of protection.   | Adjust speed and spacing so all three types are readable.               |
| M1        | Clamp movement at edges. Escaped enemies leave without points. Clear when all scheduled enemies are resolved. A fatal player hit takes priority over simultaneous victory. | Check whether avoiding every enemy makes clearing too easy.             |
| M2a       | Try a temporary shield and a permanent shot damage increase. Refresh repeated shields.                                                                                     | Choose durations, reward selection and boss patterns before scaling up. |
| M2b       | Start at 100 points per kill. Increase the multiplier by one for each kill within two seconds, capped at five. Reset on damage or continue.                                | Define bonus formulas and whether high scores persist.                  |
| M2b       | Use a versioned local browser save. Clear temporary effects on continue. Start a new campaign without upgrades.                                                            | Decide when a new run may replace an existing save.                     |
| M3–M4     | Try a single combat theme with an added boss arrangement, keyboard pause and reduced motion.                                                                               | Choose audio settings, visual budgets and supported browser sizes.      |

## M6 · Immersive combat

1. [Flight controls](../specs/004-input-controls.md) — Test taps, sustained fire, upgrades, release, pause and seamless progression on fixed ticks.
2. [Presentation](../specs/002-visual-design.md) — Double hulls, adjust contact boxes and lanes, and animate the margins. Check corners and boss attacks in Chromium.
3. [HUD](../specs/005-ui-navigation.md) — Verify score, lives, boss health and settings at narrow and wide sizes. Check title through victory for wave spoilers and run packaged checks.

## M7 · Weapon evolution

1. Hold fire across five [weapon stages](../specs/010-cinematic-campaign.md#m7) and collect both special weapons. Check independent timers, refresh, pause and simultaneous effects.
2. Verify recovery drops, shield absorption and the loss of offensive upgrades on damage.
3. Resume old and new checkpoints. Verify shot patterns in Chromium and inspect the saved loadout after boss fights.

## M8 · Formation tactics

1. Preserve the introductory wave and introduce rows, diagonal side entries, V formations and gunner screens. Verify breakaway dives, withdrawal and wave resolution.
2. Introduce the [unstable satellite](../specs/001-gameplay.md#m8--formation-tactics). Check damage, interception priority, scoring, pause and reduced motion in simulation and Chromium.
3. Reuse the tactics across the campaign. Sector-specific art and hazard variants remain in the expansion.

## M9 · Boss battles

1. Test [three phases](../specs/010-cinematic-campaign.md#m9) and two destructible cannons on each boss, including sustained plasma fire.
2. Verify chained explosions, cleared hazards, quiet time and keyboard collection of a single reward in Chromium.
3. Check old saves, interruption, automatic progression and victory after the sixth boss.

## M10 · First sector

1. Verify the [opening sequence](../specs/010-cinematic-campaign.md#m10), pause, skip and fading guidance with and without reduced motion.
2. Check soundtrack changes during launch, formation combat, the boss and the quiet reward interval.
3. Fly into a module and continue shooting through the transition. Resume a checkpoint directly in the new environment.

## M11 · Six-sector campaign

1. Provide distinct bespoke backdrops and faction-matched enemy sprites across [Sectors 2–6](../specs/010-cinematic-campaign.md#m11) while keeping Sector 1 intact and center playfields dark for legibility.
2. Expand interactive hazards across all six sectors (`satellite`, `cryo-mine`, `arc-beacon`, `fuel-barge`, `rift-core`, `solar-relay`) on a shared hazard contract with 60-tick warnings, pause freeze, and multi-HP detonation where configured.
3. Switch backdrops and play one-second sector-themed crossing streaks on seamless boss transitions, omitting crossings on checkpoint continue and reduced motion.
4. Apply multi-sector [adaptive music](../specs/003-audio.md#m11-multi-sector-mix) across waves 1–30, fix boss wreck sector lookup, key `rewardModules` with complete upgrade names, and unify domain wiring via `connectDomainWorld`.
5. Verify in unit tests, Chromium across sectors, and extracted-ZIP distribution smoke tests.

## Combat difficulty milestones (M12–M15 delivered)

See [combat difficulty proposals](../specs/011-combat-difficulty.md) and [M15 balance review](balance-review-m15.md) for behavior, calibrated tuning, and measured results.

1. M12 — Flanking attacks and overlapping formations (PR #25, `ce90125`).
2. M13 — Scarcer upgrades and recovery (PR #27, `8a495aa`).
3. M14 — Boss endurance and attack patterns (PR #29, `7cd9ab8`).
4. M15 — Campaign balance review (PR #31, `97eb918`).

## Arcade campaign (M16–M19 delivered)

Follow the [arcade acceptance criteria](../specs/012-arcade-campaign.md) and [M19 balance review](balance-review-m19.md).

1. M16 — Replaced checkpoints and permanent rewards with uncapped boss lives, button-free fresh-Enter restarts, and local high score persistence (PR #35, `9622cfc`).
2. M17 — Expanded to 84 encounters (78 regular + 6 bosses on waves 9, 20, 33, 48, 65, 84) with 8-second boss arrival staging, sector-varied chained destruction, and dedicated boss audio (PR #37, `d873d7e`).
3. M18 — Removed enemy armor pips and the boss shield ellipse, added hull damage visuals and fixed protection lights, illustrated all 5 pickups, and added layered scrolling 720×960 sector panoramas (PR #39, `e80eb30`).
4. M19 — Completed full 84-wave unaccelerated balance review, docs refresh, and packaged verification (current PR).
5. M20 — Keep the former M12 last pending its original description.
