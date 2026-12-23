# Scoring

## Approved direction

Destroying enemies earns points. Consecutive kills increase a combo multiplier. Performance bonuses reward accuracy, survival and flawless waves. Hits on an active boss refresh the combo window so streaks can survive boss fights. Flawless wave bonuses require zero damage taken and zero escaped enemies.

Continuing from a [boss checkpoint](001-gameplay.md#approved-boss-checkpoints) after game over resets the current score to zero.

## Open decisions

High-score storage remains open.

## Proposed tests

- Compare the same enemy destroyed with and without an active combo.
- Verify that hitting an active boss refreshes the combo timer.
- Verify that a wave with no shots fired awards no accuracy bonus and produces a valid score.
- Check that taking damage or letting an enemy escape disqualifies a wave from the flawless bonus.
