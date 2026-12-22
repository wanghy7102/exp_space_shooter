# Scoring

## Approved direction

Destroying enemies earns points. Consecutive kills increase a combo multiplier. Performance bonuses reward accuracy, survival and flawless waves.

Continuing from a [boss checkpoint](001-gameplay.md#approved-boss-checkpoints) after game over resets the current score to zero.

## Open decisions

Define enemy point values, combo timing, reset rules, multiplier limits and bonus calculations. High-score storage remains open.

## Proposed tests

- Compare the same enemy destroyed with and without an active combo.
- Verify that a wave with no shots fired awards no accuracy bonus and produces a valid score.
- Check that taking damage disqualifies a wave from the flawless bonus.
