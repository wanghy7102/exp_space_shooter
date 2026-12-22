# Navigation

## Approved outcomes

The third unprotected hit ends play. [Continue](001-gameplay.md#approved-boss-checkpoints) after game over restores three lives and permanent upgrades with zero points. Clearing wave 30 ends in victory.

## Proposed screen flow

| From                 | Action                  | Result                                                                                           |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------ |
| Title                | New campaign            | Start wave 1 with three lives and no upgrades. Confirm before replacing saved progress.          |
| Playing              | Escape or loss of focus | Pause combat and timers, clear held keys and focus Resume.                                       |
| Pause                | Resume                  | Return to play. Require fresh input before firing.                                               |
| Wave clear           | Advance                 | Show score breakdown, resolve any boss reward and save the boss checkpoint before the next wave. |
| Game over            | Continue                | Resume after the last completed boss. Hide Continue without a valid unfinished checkpoint.       |
| Game over or victory | Return to title         | Stop the session and release input and audio subscriptions.                                      |

Use visible keyboard focus, explicit labels, arrow keys or Tab to move and Enter to select. Explain unavailable saves without trapping the player. Test each route in Chromium, including invalid saves and repeated pause cycles.
