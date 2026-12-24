# Art direction

Authoritative requirements and M3 decisions live in [specs/002-visual-design.md](../specs/002-visual-design.md).

## Resolution & Layout

- **Logical simulation space:** `480 × 640` (`3:4` aspect ratio), scaled to fit the viewport cleanly via Phaser canvas scaling.
- **Desktop / landscape:** HUD sits in a side flight panel so the playfield fills nearly the full viewport height.
- **Narrow portrait (`≤ 700 px` portrait / `≤ 540 px`):** HUD stacks cleanly above the playfield with preserved `3:4` aspect ratio and zero horizontal overflow.

## Visual Style & Legibility

- **Atmosphere:** Realistic sci-fi deep-space atmosphere with a dramatic ringed planet and nebula backdrop (`assets/sectors/1/deep-space.jpg`).
- **Player vs hazards:** The player fighter uses cyan running lights (`#72ebd9`) and crisp rings for post-hit protection (`#72ebd9`), temporary shield (`#4da6ff`), and overcharge (`#ffc940`). Enemy hulls have distinct silhouettes per archetype (straight, zigzag, shooter, and six sector bosses). Armor pips indicate multi-HP elites, and telegraph rings announce boss attacks.
- **Pickups:** Shield uses a blue armored housing with a shield glyph; Overcharge uses an amber power cell with a lightning glyph. Both match their collision bounds.
- **Reduced motion:** Defaults to `prefers-reduced-motion` with a persisted in-game toggle. Disables expanding explosion debris and hull blinking while keeping shield rings, telegraph warnings, and fading hit feedback clearly legible.

## Original Asset Provenance

All assets are original project creations committed in git (no third-party copyrighted art):

- `assets/sectors/1/deep-space.jpg` — original generated ringed planet & nebula backdrop (`946f62e`).
- `assets/sectors/{2..6}/sector-{2..6}.jpg` — original generated 720×960 dark-center deep-space backdrops for Sectors 2–6 (M11).
- `assets/shared/player.png`, `assets/sectors/1/{straight,zigzag,shooter,boss-1}.png`, `assets/sectors/{2..6}/boss-{2..6}.png` — original generated spacecraft sprites (`c82140e`).
- `assets/sectors/{2,3}/sector-{2,3}-{straight,zigzag,shooter}.png`, `assets/sectors/4/sector-4-straight.png`, `assets/sectors/5/sector-5-zigzag.png` — original generated faction enemy sprites (M11, 144 px max dimension, transparent RGBA PNG).
- `assets/sectors/4/sector-4-{zigzag,shooter}.png`, `assets/sectors/5/sector-5-{straight,shooter}.png`, `assets/sectors/6/sector-6-{straight,zigzag,shooter}.png` — deterministic faction palette-graded derivatives of the generated M11 enemy hulls (M11, pending optional bespoke replacement when image-generation quota resets).
- `assets/shared/deep-space.wav` — original Sound-generated 24 kHz stereo hybrid orchestral/electronic soundtrack (`e495ccf`); combat cues synthesized procedurally via Web Audio in `src/audio/CombatAudio.ts` (`946f62e`).
