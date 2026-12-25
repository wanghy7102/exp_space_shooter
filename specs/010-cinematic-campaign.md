# Cinematic campaign acceptance

> Historical milestone record. The [arcade campaign](012-arcade-campaign.md) supersedes earlier progression, checkpoint, boss reward and presentation rules.

The [design decisions](../docs/decisions/cinematic-campaign.md) guide the [roadmap](../docs/roadmap.md). M6 preserves existing rewards, saves, music and boss behavior. Later milestones introduce these changes.

## M7

- Missile barrage and energy blast pickups temporarily supplement held cannon fire. Expiry leaves the primary weapon intact.
- Evolve the primary weapon from single to twin cannons, spread fire, piercing plasma and finally multi-directional fire. Regular enemies can drop weapon upgrades. Increase recovery opportunities after losses and limit redundant drops.
- Losing a life resets weapons to baseline and preserves defense and utility. Continuing after game over restores three lives and the full saved boss loadout with zero score.

### M7 tuning for playtest

Green arrows grant one cannon stage. Offer the first after three regular kills, then every six. After losing a life, preserve kill progress and offer one every two kills until the previous stage is restored (at least twin cannons). Stop at five-way fire. Alternate orange missile and violet blast pickups every five regular kills. Defer when a scripted drop or cannon upgrade takes priority.

Each special lasts ten seconds of active simulation. Recollection refreshes that timer. While firing, paired rockets launch every 40 ticks and a wide piercing pulse every 60 ticks. Both can run together. A shield blocks a hit without resetting weapons. A lost life clears cannon stages, plasma cores, overcharge and both specials. Keep thruster and Aegis upgrades.

Version 1 checkpoints optionally store weaponLevel from 0 to 4. Missing means single cannon. Save the current stage and remaining boss upgrades after the reward, excluding temporary effects. A life loss never edits the previous save.

## M9

Each boss enters shielded. A warning precedes its opening volley. At two-thirds and one-third hull the shield returns until the new attack launches. The second phase adds aimed wing guns. Hits on either wing damage both its gun and the hull. Destroyed guns stay dark and stop firing. The final phase accelerates patrol and fires seven-shot fans alongside surviving guns.

Defeat clears escorts, pickups and shots. Freeze combat timers and silence the soundtrack during 78 ticks of chained explosions, 42 quiet ticks and untimed selection. Show the bonus breakdown and three modules inside the playfield. Steer into one to continue automatically. Each choice supports five tiers.

- Damage adds one point per shot and resets on life loss.
- Shield adds half a second of hit protection and two seconds of pickup shield per tier. The first tier also grants a shield on boss entry.
- Speed adds 15% of base ship and projectile speed per tier.

Retain version 1 saves. Until collection, interruption leaves the previous checkpoint intact. After the last boss, finish the destruction sequence, grant the Vanguard Emblem and save victory without offering another upgrade. A simultaneous fatal hit still wins over boss defeat.

## M10

A new campaign starts with a two-second departure. Hold enemy spawning and combat timers until departure ends. Pause freezes launch. A movement or fire command skips the remaining sequence and applies on the first combat tick. Continue bypasses launch. Reduced motion keeps the ship still and omits the moving rails and trails.

Show short in-field guidance for controls, the first cannon upgrade drop, the satellite warning and the first boss. Each prompt appears once and fades within three seconds of play. Keep combat sprites above the text.

Adapt the [existing music](003-audio.md) to the first sector. Preserve the quiet M9 reward interval. Picking a reward leads directly into a cooler sky with a one-second streak effect behind the ship. Flight and combat remain active. Continuing into the second sector shows the same sky without replaying the crossing.

## M11

Expand the reviewed first-sector experience across all six sectors while preserving version 1 checkpoint compatibility and Sector 1's existing baseline:

- Give Sectors 2–6 bespoke deep-space backdrop artwork (`assets/sectors/{2..6}/sector-{2..6}.jpg`) and faction-matched enemy sprites (`assets/sectors/{2..6}/sector-{2..6}-{straight,zigzag,shooter}.png`), preserving Sector 1's `assets/sectors/1/deep-space.jpg` and original enemy ships. Keep center playfields dark so enemy shots, amber warnings, and reward markers stay high-contrast.
- Run distinct telegraphed interactive hazards across all six sectors on a shared hazard contract (`satellite`, `cryo-mine`, `arc-beacon`, `fuel-barge`, `rift-core`, `solar-relay`). Each hazard warns for one second of active play, freezes on pause, clears on `boss:aftermath` and `wave:start`, can be shot to detonate against nearby regular enemies without harming the pilot, and preserves Sector 1 `satellite` behavior identically. Multi-HP hazards (`fuel-barge`, `solar-relay`) absorb damage until depleted before detonating.
- Seamless boss-reward transitions into Sectors 2–6 switch the backdrop immediately and play a one-second sector-themed crossing streak effect (omitted when continuing directly from a checkpoint or under reduced motion).
- Apply distinct adaptive soundtrack envelopes across all six sectors on the existing looping recording, preserving M10 Sector 1 rates and Sector 2 arrival rate while ensuring waves 7–30 switch cleanly between arrival, cruise, combat, boss, and critical mixes.
- Fold in M11-relevant architectural fixes: key `rewardModules` by track ID with complete human-readable names for all 16 upgrades, pass `sector` on `boss:defeated` for wreck sprite lookup, fix `wave > 6` soundtrack selection, and share domain wiring through `connectDomainWorld`.

## First sector and expansion

- Launch with a skippable cinematic and contextual hints that fade. Keep encounters continuous. Introduce rows, diagonals and V formations from above and both sides, then breakaway dives and cooperating squadrons.
- Give each sector its own environment, enemy faction and interactive hazards. Let players destroy obstacles and turn hazards against enemies. Telegraph dangers before impact.
- Stage dramatic boss arrivals, destructible components, phase changes, visible damage and desperate final attacks. End with chained explosions, cleared hostile shots and a quiet interval.
- Fly into one of three upgrade modules drawn from weapons, defense and utility. Remove the others, save the chosen upgrade with the checkpoint and transition directly into the next environment.
- Give sectors distinct music that intensifies with combat, changes for bosses and settles during reward selection.

## Verification

Simulate drops, expiry, hazard damage, boss phase boundaries and single reward collection. Verify in Chromium that launch can be skipped, warnings remain readable with reduced motion, and music falls quiet before selection. Test checkpoint reload before and after collection.
