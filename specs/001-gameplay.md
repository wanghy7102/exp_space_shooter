# Gameplay

## Approved direction

Dodge enemies and shoot incoming waves in a vertical arcade shooter. The ship can move up, down, left and right across the entire playfield. Hold Space to fire forward even while steering. Evolved cannons add angled fire. Follow the [input rules](004-input-controls.md). Use full hulls for edge clamps and inset contact boxes for dodging.

## Approved first wave

Enemies enter from the top. Some descend straight down, some zigzag as they descend, and others descend while firing projectiles at the player. All three types appear in the first wave.

## Approved player lives

Start with three lives. Unprotected hits cost one life and grant brief invulnerability to survivors. Zero lives ends the run. Each boss awards one uncapped extra life automatically.

## Approved progression

Follow the [arcade campaign schedule](012-arcade-campaign.md#m17--longer-sectors-and-boss-drama). The sixth boss ends the campaign. Start every new run from the beginning. Retire checkpoints, Continue and permanent upgrades.

## Approved power-ups and rewards

Use collectible cannon stages, shields, overcharge, missiles and energy blasts. Preserve [M13 drop and recovery rules](011-combat-difficulty.md#m13--scarcer-upgrades-and-recovery) for regular kills. Keep the cannon stage across encounters until life loss. Bosses award lives only.

## Proposed behavior and tests

- Steer within the playfield. At an edge, further outward input stops the ship at the boundary.
- A hit removes the struck enemy. A miss leaves enemies intact.
- Verify simultaneous hits cost one life, protected hits cost none and a fourth hit is survivable after two boss wins from three starting lives.
- Verify six automatic awards, correct sector boundaries, temporary pickup expiry and a clean restart from both outcomes.

- Test boundaries, hits and constant projectile x-position during sideways movement in the simulation. Verify steering and firing in Chromium.

See [keyboard controls](004-input-controls.md). The duration of invulnerability remains open.

## M8 · Formation tactics

After the introductory wave, flights arrive in rows and V formations from above and diagonal files from either flank. A rear gunner fires from behind its escort. Attackers lock onto the pilot's horizontal position at breakaway, dive and peel away. Omit directional indicators for regular enemies. Escaping through a side counts as an escape. Keep drops from partially visible ships within reach. Keep the first armored encounter readable.

An amber triangle and countdown mark the satellite's entry for one second of active play. Contact after activation consumes the satellite and causes a standard hit, including shield and invulnerability rules. A shot on the same tick wins, consumes one projectile and deals three damage to regular enemies within 115 logical pixels of the core. The blast spares the pilot. Count a successful interception toward accuracy and score enemy kills normally. Debris never delays advancement and clears at transitions. These are initial playtest values.
