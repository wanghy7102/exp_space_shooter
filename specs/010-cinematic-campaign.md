# Cinematic campaign acceptance

The [design decisions](../docs/decisions/cinematic-campaign.md) guide the [roadmap](../docs/roadmap.md). M6 preserves existing rewards, saves, music and boss behavior. Later milestones introduce these changes.

## M7

- Missile barrage and energy blast pickups temporarily supplement held cannon fire. Expiry leaves the primary weapon intact.
- Evolve the primary weapon from single to twin cannons, spread fire, piercing plasma and finally multi-directional fire. Regular enemies can drop weapon upgrades. Increase recovery opportunities after losses and limit redundant drops.
- Losing a life resets weapons to baseline and preserves defense and utility. Continuing after game over restores three lives and the full saved boss loadout with zero score.

## First sector and expansion

- Launch with a skippable cinematic and contextual hints that fade. Keep encounters continuous. Introduce rows, diagonals and V formations from above and both sides, then breakaway dives and cooperating squadrons.
- Give each sector its own environment, enemy faction and interactive hazards. Let players destroy obstacles and turn hazards against enemies. Telegraph dangers before impact.
- Stage dramatic boss arrivals, destructible components, phase changes, visible damage and desperate final attacks. End with chained explosions, cleared hostile shots and a quiet interval.
- Fly into one of three upgrade modules drawn from weapons, defense and utility. Remove the others, save the chosen upgrade with the checkpoint and transition directly into the next environment.
- Give sectors distinct music that intensifies with combat, changes for bosses and settles during reward selection.

## Verification

Simulate drops, expiry, hazard damage, boss phase boundaries and single reward collection. Verify in Chromium that launch can be skipped, warnings remain readable with reduced motion, and music falls quiet before selection. Test checkpoint reload before and after collection once interruption rules are approved. See the open details in the decision record.
