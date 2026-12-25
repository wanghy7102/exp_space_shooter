# Combat difficulty proposals

> Historical milestone record. The [arcade campaign](012-arcade-campaign.md) supersedes earlier progression, checkpoint, boss reward and presentation rules.

These proposals follow [M11](010-cinematic-campaign.md#m11). Numerical targets are starting points for playtesting. Keep three lives, held fire, the in-field HUD, hidden wave numbers, reduced motion and version 1 checkpoints. Keep all encounter timing deterministic and freeze it on pause.

## M12 — Flanking attacks and overlapping formations

Keep the first encounter as a short introduction. Remove directional arrows and advance cues for regular enemy arrivals. Retain boss attack telegraphs and the one-second hazard warnings.

Introduce a lower-left sweep and its lower-right mirror. Ships enter through the side in the bottom quarter, climb inward and turn into a dive or retreat. They cannot fire or cause contact damage until fully visible for 45 active ticks. Delay an entry if its protected path would end on the player. Keep at least one escape lane wide enough for the player ship.

Start by pairing a descending V with a staggered flank. Later, cross two diagonals or send interceptors around an armored center. Stagger volleys so the formations leave a traversable gap. Count escorts toward the enemy budget.

| Sectors | Simultaneous formations | Peak regular ships |
| ------- | ----------------------- | ------------------ |
| 1       | 1–2                     | 6–8                |
| 2       | 2                       | 8–10               |
| 3–4     | 2–3                     | 10–14              |
| 5–6     | 3, occasionally 4       | 14–20              |

**Acceptance.** Test both bottom corners with the player parked, moving and returning from pause. Check the last protected and first dangerous ticks. Verify overlapping groups resolve once, including escapes. Review the busiest encounters in portrait Chromium and lower the cap wherever ships obscure hostile fire.

## M13 — Scarcer upgrades and recovery

Tune rewards against the increased enemy count. Count regular kills across encounters. Escapes and boss kills do not advance counters. Preserve scripted pickups and defer competing drops so a kill releases at most one item.

| Reward                          | Initial target                                         |
| ------------------------------- | ------------------------------------------------------ |
| First cannon upgrade            | 9 kills                                                |
| Further cannon upgrades         | 18 kills each                                          |
| Missile barrage or energy blast | Alternate every 14 kills, lasting 7 active seconds     |
| Recovery after life loss        | 6 kills per stage until the previous stage is restored |

Keep the existing damage reset and checkpoint rules. Preserve the first recovery opportunity for pilots who lost offensive power before collecting a cannon stage. Keep boss reward selection guaranteed. Trial an optional elite on a risky route only if ordinary drops prove too predictable. Its guaranteed drop consumes the corresponding counter.

**Acceptance.** Test each threshold one kill early and exactly on time, scripted drop conflicts, expiry, recovery, maximum cannon level and reload. Compare drops per minute and time spent fully upgraded with M11 on the same routes. If increased enemy density cancels out scarcity, adjust the intervals before tuning bosses.

## M14 — Boss endurance and attack patterns

Start at twice M11 hull health. Tune each boss independently against the M13 loadouts. Target 30–45 seconds for the first boss and 60–90 seconds for the last with a typical loadout, measured from first exposure to defeat. Exclude destruction and reward time.

1. Open with the boss's signature pattern and clear firing windows.
2. Pair aimed wing fire with a telegraphed sweep or a small escort flight. Destroying a wing permanently removes its attacks. Escorts share the enemy cap and cannot be farmed for upgrades.
3. Alternate the final fan with a sector-specific attack. Leave a visible dodge route and a vulnerable interval after every volley. Keep shield durations unchanged during initial tuning.

**Calibrated M14 baseline.** Outer angled cannon fan rays (`weaponLevel >= 2`) deal `1` glancing hull damage on boss main armor (full raw damage to wing cannons, regular enemies, and escorts; parallel twin rails, center primary rays, missiles, and blasts remain unattenuated). Calibrated hull HP: `210` (W5, ~33 s typical), `480` (W10, ~35 s), `660` (W15, ~44 s), `960` (W20, ~46 s), `1280` (W25, ~58 s after widening `rift-pincer` offset from `0.18` to `0.28`), and `1550` (W30, ~64 s). Shield durations (`telegraphTicks`) remain unchanged at `45, 42, 40, 38, 36, 34`.

**Acceptance.** Fight all six bosses with baseline, typical and maximum weapons. Record duration, damage taken and phases seen. Verify every phase remains visible, disabling a gun changes the next volley, and baseline weapons can finish each fight. Preserve fatal-hit priority, projectile and escort cleanup, quiet time, single reward collection and final victory.

## M15 — Campaign balance review

Run the full campaign from a new game and from each prior checkpoint. Include a run with an early life loss and one focused on collecting every upgrade. Use unaccelerated combat for difficulty measurements. Record deaths by cause, pickup frequency, peak enemy counts and boss times per sector.

Keep the opening approachable. Require active dodging by sector two, deliberate positioning in the middle sectors and coordinated movement through overlapping attacks in the final sectors. Alternate intense encounters with short gaps. Review unavoidable hits, sustained safe camping and prolonged shield waits before increasing speed or health further.

**Review record.** See [balance-review-m15.md](../docs/balance-review-m15.md) for the complete unaccelerated measurement tables across all four runs, checkpoint recovery checks, corner-camping tests, Chromium verification, and follow-up tuning observations (notably the Sector 5–6 boss weapon-loss cliff).

**Acceptance.** Verify each sector remains recoverable after losing weapons. Check visual readability, pause, reduced motion and checkpoint continuity in Chromium. Record playtester feedback and agreed tuning in the owning specs before proceeding.

## M20 — Reserved for the former M12

Keep the previously planned work last. The roadmap through M11 contains no M12 description. Carry over its original scope and acceptance criteria unchanged once the source is identified.
