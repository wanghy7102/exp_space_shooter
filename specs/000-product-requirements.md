# Space Shooter

The confirmed game title is **Space Shooter**. The project slug is `space-shooter`.

## M0 foundation

The Phaser browser build displays a mint marker moving across a calibration grid. It wraps at the right edge. Verify motion in Chromium and wrapping in the simulation tests.

## Approved direction

Space Shooter is a vertical arcade shooter. The player uses WASD or the arrow keys to dodge enemies across the full playfield. Hold Space for sustained straight-up fire. See the [cinematic campaign](010-cinematic-campaign.md) for staged changes.

The first wave mixes straight-descending enemies, zigzagging enemies and enemies that descend while firing at the player.

The player starts with three lives. Each hit costs one life and grants brief invulnerability. Losing the third life ends the game.

The campaign spans 30 increasingly difficult waves with six boss battles, one every fifth wave. Clearing wave 30 wins the campaign.

The player can collect temporary power-ups and earns a permanent ship upgrade after each boss victory.

[Scoring](006-scoring.md) combines enemy points, combos and performance bonuses. After game over, [boss checkpoints](001-gameplay.md#approved-boss-checkpoints) restore permanent upgrades and three lives with zero points.

[Realistic deep-space visuals](002-visual-design.md) accompany a [hybrid orchestral and electronic soundtrack](003-audio.md).

## Open decisions

Wave size, spawn timing, invulnerability duration and upgrade effects remain open. Record approved mechanics in [Gameplay](001-gameplay.md).
