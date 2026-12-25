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
Phaser scales the sprites to the configured hull sizes and draws armor indicators,
attack warnings and explosion effects separately.
Reduced motion removes expanding debris and shield blinking while retaining
the shield ring and a fading hit effect.

Shield pickups use a blue armored housing and a shield glyph. Overcharge uses
an amber power cell with a lightning glyph. Both retain the original pickup
collision bounds.

## M6 presentation

Fit the largest centered 3:4 field in the window. Extend the space backdrop and moving stars into margins. Freeze star motion on pause and reduced motion. In 480 × 640 units, render player, enemy and boss hulls at 56 × 56, 56 × 48 and 224 × 104. Space entry lanes for the larger hulls. Keep wing tips forgiving and warnings visible.

## Playability and combat feedback pass

- Two scrolling parallax starfield layers add depth and forward motion behind combat (frozen when Reduce Motion is enabled).
- The player fighter displays an animated thruster plume, a brief muzzle flash when firing, and impact sparks/ring at exact hit coordinates.
- A diegetic boss HP bar sits at the top of the canvas with a pulsing amber border while the boss telegraphs an attack.
- Reduced-motion-safe camera micro-shake highlights player damage and boss defeats while Reduce Motion replaces shake and expanding bursts with static rings and fades.
- Regular clears advance silently with no banner. Boss clears advance automatically after destruction.

## Arcade presentation

Remove health bars and armor pips over regular ships. Show damage through sparks, scorched plating and smoking engines. Retain the thin top boss bar. Remove the surrounding ellipse, including during entry and phase changes. Signal protection with fixed hull lights that dim when vulnerable. Keep boss and hazard telegraphs, omit enemy direction hints.

Use original detailed equipment silhouettes with distinct glows and unchanged pickup bounds.

| Pickup          | Silhouette               | Glow   |
| --------------- | ------------------------ | ------ |
| Cannon upgrade  | Twin plasma guns         | Green  |
| Shield          | Armored breastplate      | Blue   |
| Overcharge      | Electrified reactor core | Yellow |
| Missile barrage | Missile cluster          | Orange |
| Energy blast    | Charged energy sphere    | Violet |

Give each sector a tall continuous panorama. Move scenery slowly down the screen as encounters progress. For a vertically cropped image, begin at the lower crop and reveal higher scenery so planets drift downward. Interpolate smoothly between encounters. Distant stars move least, then nebulae, planets and foreground debris. Slow during boss combat. Avoid seams, abrupt resets and bright clutter behind shots.

Freeze scenery on pause. Reduced motion uses a stationary composition, a fading boss silhouette, steady hull lights and fading blasts without shake or expanding shockwaves.
