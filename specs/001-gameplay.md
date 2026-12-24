# Gameplay

## Approved direction

Dodge enemies and shoot incoming waves in a vertical arcade shooter. The ship can move up, down, left and right across the entire playfield. Hold Space to fire forward even while steering. Evolved cannons add angled fire. Follow the [input rules](004-input-controls.md). Use full hulls for edge clamps and inset contact boxes for dodging.

## Approved first wave

Enemies enter from the top. Some descend straight down, some zigzag as they descend, and others descend while firing projectiles at the player. All three types appear in the first wave.

## Approved player lives

Start with three lives. A hit removes one life. If any lives remain, brief invulnerability begins immediately. Further hits during this period cost no lives. At zero lives the game ends.

## Approved progression

The 30 waves grow progressively harder. Boss battles occur on waves 5, 10, 15, 20, 25 and 30. Clearing wave 30 wins the campaign.

## Approved power-ups and rewards

Collect weapon modules and temporary specials under the [M7 rules](010-cinematic-campaign.md#m7). Boss rewards persist across encounters. Losing a life resets offensive upgrades.

## Approved boss checkpoints

Save progress when the pilot collects an [M9 boss reward](010-cinematic-campaign.md#m9). Continuing restores the saved upgrades and starts the next wave. The final checkpoint records campaign completion.

After game over, continuing from a boss checkpoint restores three lives and the saved loadout. The [score](006-scoring.md) resets to zero.

## Proposed behavior and tests

- Steer within the playfield. At an edge, further outward input stops the ship at the boundary.
- A hit removes the struck enemy. A miss leaves enemies intact.
- Test that simultaneous hits cost one life, hits during protection cost none and a third unprotected hit ends the game.
- Verify that after saving at wave 10 with one life and a nonzero score, losing the last life and continuing starts wave 11 with three lives, both permanent upgrades and zero points.
- Verify that only the six listed waves include bosses and that clearing wave 30 triggers victory without starting wave 31.
- Test that a temporary effect expires while a boss upgrade remains active across waves.
- Test boundaries, hits and constant projectile x-position during sideways movement in the simulation. Verify steering and firing in Chromium.

See [keyboard controls](004-input-controls.md). The duration of invulnerability remains open.

## M8 · Formation tactics

After the introductory wave, flights arrive in rows and V formations from above and diagonal files from either flank. A rear gunner fires from behind its escort. Attackers lock onto the pilot's horizontal position at breakaway, dive and peel away. Amber chevrons mark incoming side entries. Escaping through a side counts as an escape. Keep drops from partially visible ships within reach. Keep the existing first armored encounter and boss schedules.

An amber triangle and countdown mark the satellite's entry for one second of active play. Contact after activation consumes the satellite and causes a standard hit, including shield and invulnerability rules. A shot on the same tick wins, consumes one projectile and deals three damage to regular enemies within 115 logical pixels of the core. The blast spares the pilot. Count a successful interception toward accuracy and score enemy kills normally. Debris never delays advancement and clears at transitions. These are initial playtest values.
