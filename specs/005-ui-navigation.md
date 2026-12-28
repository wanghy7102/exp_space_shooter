# Navigation

## Arcade navigation

Launch to the title, even with old saves. Show only the logo, ship art and **Press Enter or click to start**. Either action starts the skippable departure. Ordinary encounters advance silently. Boss victories award a life and advance automatically after destruction. Keep Return to Title available from pause.

At zero lives or after the sixth boss, show only Game Over or Victory, score, high score, ten highest local scores in descending order and **Press Enter or click to restart** inside the field. Remove buttons, hidden focus targets and menus from both outcomes. Follow the [restart rules](004-input-controls.md#arcade-restart).

## Pause and accessibility

P, window blur and tab hiding stop combat. The game
stays paused after focus returns. Resume consumes fresh input only and sends
keyboard focus back to the playfield. Movement commands and buffered shots
clear on each pause transition. Combat timers, projectiles and enemies stay
frozen while the HUD and audio controls remain usable.

Reduce motion defaults to the OS preference. The in-game override persists
when storage is available. Attack warnings and shields stay visible without
expanding warnings or blinking hulls.

## M6 contained interface

Keep score upper left, lives upper right and a thin boss health bar between them during combat. Show pickup effects on the ship. Hide wave numbers across all menus and combat. Pause shows only Paused and **Press P or click to resume**. P or a click resumes, M toggles audio, R toggles reduced motion and T ends the run and returns to title. Ensure keyboard focus stays visible in the playfield.
