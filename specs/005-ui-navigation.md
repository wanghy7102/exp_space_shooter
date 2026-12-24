# Navigation

## Approved outcomes

The third unprotected hit ends play. [Continue](001-gameplay.md#approved-boss-checkpoints) after game over restores three lives and permanent upgrades with zero points. Clearing wave 30 ends in victory.

## Proposed screen flow

| From                 | Action                  | Result                                                                                           |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------ |
| Title                | New campaign            | Start wave 1 with three lives and no upgrades. Confirm before replacing saved progress.          |
| Playing              | Escape or loss of focus | Pause combat and timers, clear held keys and focus Resume.                                       |
| Pause                | Resume                  | Return to play. Require fresh input before firing.                                               |
| Wave clear (boss)    | Advance                 | Show score breakdown, resolve the boss reward and save the boss checkpoint before the next wave. |
| Wave clear (regular) | Seamless advance        | Settle bonuses without interrupting play or announcing the next wave.                            |
| Game over            | Continue                | Resume after the last completed boss. Hide Continue without a valid unfinished checkpoint.       |
| Game over or victory | Return to title         | Stop the session and release input and audio subscriptions.                                      |

Use visible keyboard focus, explicit labels, arrow keys or Tab to move and Enter to select. Explain unavailable saves without trapping the player. Test each route in Chromium, including invalid saves and repeated pause cycles.

## Implemented for M4

A fresh launch opens the title. An unfinished save opens the checkpoint prompt.
New Campaign asks for confirmation when the first new boss checkpoint could
replace saved progress. Cancel leaves the existing save and prompt available.
Return to Title is available while paused, after loss and after victory.

Escape, window blur and tab hiding stop combat. The game
stays paused after focus returns. Resume consumes fresh input only and sends
keyboard focus back to the playfield. Movement commands and buffered shots
clear on each pause transition. Combat timers, projectiles and enemies stay
frozen while the HUD and audio controls remain usable.

Reduce motion defaults to the OS preference. The in-game override persists
when storage is available. Attack warnings and shields stay visible without
expanding warnings or blinking hulls.

## M6 contained interface

Keep score upper left, lives upper right and a thin boss health bar between them during combat. Show pickup effects on the ship. Hide wave numbers across all menus and combat. Keep settings in the pause and launch overlays. Ensure keyboard focus stays visible in the playfield.
