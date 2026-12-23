# Visual Design

## Approved direction

Space Shooter uses realistic sci-fi art with a cinematic deep-space atmosphere. Dramatic lighting reveals the details of spacecraft against massive planets and colorful nebulae. Explosions have a cinematic scale.

## Proposed readability checks

- Keep enemy fire distinct from player shots against bright planets and colorful nebulae.
- Check that the ship stays visible during explosions and that reduced motion preserves hit feedback.

The palette and specific effects remain open.

## M3 art pass

The original generated ringed planet and nebula backdrop sits behind the
combat layer. Original generated sprite artwork depicts the player fighter,
three regular enemy classes and six distinct boss hulls. Cyan running lights,
contrasting enemy paint and recognizable silhouettes help tell ships apart.
Phaser scales the sprites to the existing hitboxes and draws armor indicators,
attack warnings and explosion effects separately.
Reduced motion removes expanding debris and shield blinking while retaining
the shield ring and a fading hit effect.

Shield pickups use a blue armored housing and a shield glyph. Overcharge uses
an amber power cell with a lightning glyph. Both retain the original pickup
collision bounds.

The HUD sits beside the playfield when space permits, freeing almost the full
window height for gameplay. Narrow portrait layouts stack the HUD above the
playfield. The canvas keeps its 3:4 aspect ratio and 480 × 640 simulation space.
