# Arcade campaign

These are planned changes after [M15](../docs/balance-review-m15.md). They supersede earlier checkpoint, reward, pacing and presentation rules. Preserve the existing keyboard controls, skippable launch, hazard warnings, attack telegraphs, three boss phases and accessible motion settings. Keep wave numbers internal.

## M16 — One run and a local best

Start with three lives, baseline weapons and zero points. Unprotected damage costs one life and resets weapon progression under the existing recovery rules. Keep playing while any lives remain. Zero ends the run.

After each boss, settle bonuses and award exactly one life automatically. There is no cap. Briefly highlight the upper-right counter and use a small fighter silhouette for the award. There is no collectible to chase. Remove the three-module choice, permanent upgrades and completion emblem. Carry remaining lives, current cannon stage and score into the next sector. The sixth award precedes Victory. A simultaneous fatal hit still takes priority and prevents the award.

Remove checkpoint writes, Continue, resume prompts and overwrite confirmations. Ignore old saves, including completed campaigns. Reload opens the title. Pause and Resume still work within the current run.

Use the same button-free result layout for Game Over and Victory. Show the outcome, final score, local high score and **Press Enter or click to restart**. Require a fresh Enter press or click. Restart at the first launch with the initial loadout and lives. Preserve the local best and preferences. See [scoring](006-scoring.md).

**Acceptance.** Complete consecutive bosses without damage and verify life counts from four through nine. Test duplicate defeat events, simultaneous death, both restart paths, repeated keys, old saves, blocked storage and reload. Check the end screens have no focusable actions.

## M17 — Longer sectors and boss drama

| Sector | Regular encounters | Boss wave | Target minutes |
| ------ | -----------------: | --------: | -------------: |
| 1      |                  8 |         9 |              3 |
| 2      |                 10 |        20 |              4 |
| 3      |                 12 |        33 |              5 |
| 4      |                 14 |        48 |              6 |
| 5      |                 16 |        65 |              7 |
| 6      |                 18 |        84 |              8 |

These are pacing targets for a typical run, including bosses and staging, excluding pause. Vary overlapping formations, flanks, hazard combinations and recovery gaps. Avoid padding encounters with empty waits. Keep the opening approachable. Derive encounter schedules, sector art, music, hazards and victory from the same sector boundaries.

After the last formation resolves, clear hostile fire and hazards. Let remaining drops resolve before the empty-sky interval. Keep steering active. Freeze temporary effects and combo timers during staging. Use this initial timing for playtests.

- **0–2 seconds** — Leave the sky clear. No escorts, hostile shots, banners or announcements.
- **2–4 seconds** — Fade combat music under a low mechanical rumble.
- **4–6 seconds** — Reveal the approaching hull as a shadow.
- **6–8 seconds** — Bring the boss into position with engine light and a musical swell. Telegraph the first attack before firing. Prevent contact damage during arrival.

On defeat, immediately clear threats. Chain explosions across damaged components, vent sparks and burning debris, then finish with a large blast, shockwave and trailing rumble. Vary detonation order by hull. Leave a brief silent beat after the sound decays, then advance automatically or show Victory. Keep debris harmless.

**Acceptance.** Rehearse all 78 regular encounters and six bosses. Verify no early boss, overlap with the empty interval, or wave 85. Check pause at every stage. Measure full-speed sector durations and boss survivability after weapon loss without permanent upgrades, especially in sectors five and six.

## M18 — Readable combat and moving environments

Apply the [visual requirements](002-visual-design.md#arcade-presentation) across all sectors. Keep only the thin boss health bar at the top. Remove enemy health bars, armor pips and the ellipse around the boss. Keep protection and attack timing readable through hull lighting. Retain the player's shield feedback.

**Acceptance.** Inspect each pickup at gameplay size without relying on color. Compare opening, midpoint and boss frames in every sector. Verify steady downward planet travel, readable shots, pause freeze and reduced motion. Test the [boss audio](003-audio.md#arcade-boss-audio) muted, audible and after repeated restarts.

## M19 — Full campaign review

Repeat [M15 measurements](../docs/balance-review-m15.md) with fresh runs, including early damage and deliberate pickup collection. Record sector times, lives gained and lost, pickups per minute, boss times and cause of death. Check that extra lives reward survival while the final sectors remain challenging. Use fixtures for isolated tests and a complete uninterrupted run for pacing. Verify both outcomes, high-score persistence and automatic transitions in Chromium and the packaged game.
