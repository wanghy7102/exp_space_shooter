# Scoring

## Approved direction

Destroying enemies earns points. Consecutive kills increase a combo multiplier. Performance bonuses reward accuracy, survival and flawless waves. Hits on an active boss refresh the combo window so streaks can survive boss fights. Flawless wave bonuses require zero damage taken and zero escaped enemies.

## Local high score

After final bonuses settle on Game Over or Victory, compare the final score with the best completed run on this browser and origin. Save only a higher value. Show both values immediately, including a new record. Ties and lower scores preserve the best. Restart resets the run score and combo. Keep the record through restarts and reloads.

Use a dedicated local storage key independent of old checkpoints and preferences. Accept only nonnegative safe integers. Missing or invalid records start at zero. If storage fails, retain the best known score in memory for the session and keep restart available. Never save run progress.

Test first score, tie, lower score, higher victory bonus, reload, invalid data, failed writes and repeated result events.

## Proposed tests

- Compare the same enemy destroyed with and without an active combo.
- Verify that hitting an active boss refreshes the combo timer.
- Verify that a wave with no shots fired awards no accuracy bonus and produces a valid score.
- Check that taking damage or letting an enemy escape disqualifies a wave from the flawless bonus.
