# Space Shooter

The confirmed game title is **Space Shooter**. The project slug is `space-shooter`.

## M0 foundation

The Phaser browser build displays a mint marker moving across a calibration grid. It wraps at the right edge. Verify motion in Chromium and wrapping in the simulation tests.

## Approved direction

Space Shooter is a vertical arcade shooter. The player uses WASD or the arrow keys to dodge enemies across the full playfield. Hold Space for sustained cannon fire. See the [cinematic campaign](010-cinematic-campaign.md) for staged changes.

The first wave mixes straight-descending enemies, zigzagging enemies and enemies that descend while firing at the player.

The [arcade campaign](012-arcade-campaign.md) starts with three lives. Each unprotected hit costs one life. Each boss awards one extra life without a cap. Losing the last life ends the run. Combat pickups provide upgrades.

Six increasingly long sectors span 84 planned waves. Defeat the sixth boss to win. Both outcomes show the [local high score](006-scoring.md) and restart from the beginning on Enter or click. Remove checkpoint progression and permanent boss upgrades.

[Realistic deep-space visuals](002-visual-design.md) accompany a [hybrid orchestral and electronic soundtrack](003-audio.md).

## Open decisions

Wave size, spawn timing, invulnerability duration and upgrade effects remain open. Record approved mechanics in [Gameplay](001-gameplay.md).
