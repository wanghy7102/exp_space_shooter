# Cinematic arcade campaign

> The [arcade campaign](../../specs/012-arcade-campaign.md) supersedes the original checkpoint, upgrade choice and campaign pacing decisions below.

Owner decisions from discovery. These describe future behavior. The [current gameplay spec](../../specs/001-gameplay.md) and [roadmap](../roadmap.md) still describe the existing build. Update the owning specs before implementing each stage.

## Accepted direction and delivery order

1. Improve visibility, controls, HUD and combat across the existing campaign.
2. Polish the first sector from launch through the first boss, reward and transition. Use this playable sector to review the arcade and roguelite mix.
3. Apply the reviewed design to the other five sectors.

## Campaign-wide foundation

- Maximize portrait playfield height. Extend the animated environment across the window. Keep gameplay and all interface elements inside the playfield. Double player and enemy sprite sizes and adjust collision bounds and formation spacing for fair dodging.
- Put score at upper left and lives at upper right. Show a thin health bar during bosses. Communicate temporary effects through the ship and weapons. Move settings into pause. Hide wave numbers everywhere.
- Hold Space for sustained cannon fire. Temporary missile barrage and energy blast pickups add firepower alongside the cannons while firing.
- Evolve the primary weapon from single to twin cannons, spread fire, piercing plasma and finally multi-directional fire. Regular enemies can drop weapon upgrades. Increase recovery opportunities after losses and limit redundant drops.
- Losing a life resets weapons to baseline and preserves defense and utility. Continuing after game over restores three lives and the full saved boss loadout with zero score.

## First sector and expansion

- Launch with a skippable cinematic and contextual hints that fade. Keep encounters continuous. Introduce rows, diagonals and V formations from above and both sides, then breakaway dives and cooperating squadrons.
- Give each sector its own environment, enemy faction and interactive hazards. Let players destroy obstacles and turn hazards against enemies. Telegraph dangers before impact.
- Stage dramatic boss arrivals, destructible components, phase changes, visible damage and desperate final attacks. End with chained explosions, cleared hostile shots and a quiet interval.
- Fly into one of three upgrade modules drawn from weapons, defense and utility. Remove the others, save the chosen upgrade with the checkpoint and transition directly into the next environment.
- Give sectors distinct music that intensifies with combat, changes for bosses and settles during reward selection.

## Proposed first review

Use the existing opening encounter and one boss in Chromium. Check portrait and wide windows for readable ships, unobstructed dodge lanes and a contained HUD. Hold and release Space, pause and resume, then cross a regular encounter boundary without a wave announcement. Keep new rewards, hazards and sector assets out of this first review.

## Open details and assumptions

- Tune firing cadence, hitboxes, projectile scale, durations and drop rates in playtests. The suggested ten-second weapon duration is provisional.
- The six proposed locations and individual hazards are examples. Finalize each pairing when designing its sector.
- [M9](../../specs/010-cinematic-campaign.md#m9) keeps version 1 checkpoints, saves on collection and awards the completion emblem after the final destruction sequence.
