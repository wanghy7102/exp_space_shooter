# Release Candidate Notes (M5)

Status: **Prepared for owner sign-off.** Do not tag or publish until the owner approves the release version and external publication.

## Build Metadata

| Field           | Value                                                               |
| --------------- | ------------------------------------------------------------------- |
| Title / slug    | Space Shooter (`space-shooter`)                                     |
| Package version | `0.1.0` (`package.json`, unchanged pending owner version sign-off)  |
| Base commit     | `a5bf892` (PR #5 `codex/m4-usability`, merged to `origin/main`)     |
| Branch          | `codex/m5-release-candidate`                                        |
| Proposed tag    | `v0.1.0` (or owner-approved bump, e.g. `v1.0.0`, matched to pkg)    |
| Node / runtime  | Node `24.x` (`.nvmrc`; verified on Node `24.2.0`), Phaser `^3.90.0` |

## Controls & Accessibility

- **Move:** `WASD` or Arrow keys across the full `480 × 640` playfield (clamped at edges, diagonal normalized).
- **Fire:** `Space` fires strictly one straight-up shot per press regardless of upgrades; holding `Space` never auto-repeats.
- **Pause / Resume:** `Escape`, the Pause button, window blur, or hiding the tab pauses combat, timers, and soundtrack. The game stays paused after focus returns; resuming clears held movement and buffered shots and returns focus to the playfield.
- **Navigation:** Title, checkpoint prompt, pause, wave-clear, game-over, and victory overlays support keyboard focus (`Tab` / `Shift+Tab`, `Enter` / `Space` on focused buttons). Return to Title is available while paused, after loss, and after victory.
- **Audio:** `Mute audio` / `Unmute audio` toggles combat cues and soundtrack (persisted across retries and reloads when storage is available).
- **Motion:** `Reduce motion` defaults to `prefers-reduced-motion` and allows a persisted override. Reduced motion removes expanding explosion debris and hull blinking while keeping shield rings and fading hit feedback visible.

## Save Compatibility & Browser Storage

All storage access is guarded against unavailable storage, read/write exceptions, malformed JSON, and invalid schemas without trapping the player:

| Key                            | Purpose                                                                                                     | Behavior on Failure / Reload                                                                                                                                                                                                                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `space-shooter:checkpoint:v1`  | Versioned (`version: 1`) boss checkpoint (`completedBossWave`, `nextWave`, `upgrades`, `campaignCompleted`) | Saves after boss rewards (`upgrade:granted`). Preserves prior valid save on write failure and shows a recovery banner on load/save error. Continuing restores 3 lives, saved permanent upgrades, and `0` points. New Campaign prompts confirmation before potentially overwriting an unfinished checkpoint. |
| `space-shooter:muted`          | `"1"` / `"0"` audio mute preference                                                                         | Falls back to session state (`false` default).                                                                                                                                                                                                                                                              |
| `space-shooter:reduced-motion` | `"true"` / `"false"` reduced-motion override                                                                | Falls back to session state or OS `prefers-reduced-motion`.                                                                                                                                                                                                                                                 |

Note: `space-shooter:checkpoint:v1` schema version `1` has been unchanged since M2b (`c975434`). Campaign URL fixtures (`?wave=`, `?lives=`, `?score=`, `?upgrades=`, `?autostart=1`) are strictly disabled in production builds (`import.meta.env.DEV && import.meta.env.MODE === "browser-test"`).

## Asset Provenance

All bundled art and audio are original project assets committed in this repository (no third-party copyrighted media):

| Asset                                    | Role                                            | Provenance & Source Commit                             | Owning Spec                                           |
| ---------------------------------------- | ----------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------- |
| `src/rendering/deep-space.jpg`           | Ringed planet and nebula deep-space backdrop    | Original generated sci-fi artwork (`946f62e`)          | [002-visual-design.md](../specs/002-visual-design.md) |
| `src/rendering/ships/player.png`         | Player fighter hull                             | Original generated spacecraft art (`c82140e`)          | [002-visual-design.md](../specs/002-visual-design.md) |
| `src/rendering/ships/straight.png`       | Straight-descending enemy hull                  | Original generated spacecraft art (`c82140e`)          | [002-visual-design.md](../specs/002-visual-design.md) |
| `src/rendering/ships/zigzag.png`         | Zigzagging enemy hull                           | Original generated spacecraft art (`c82140e`)          | [002-visual-design.md](../specs/002-visual-design.md) |
| `src/rendering/ships/shooter.png`        | Aimed-fire enemy gunship hull                   | Original generated spacecraft art (`c82140e`)          | [002-visual-design.md](../specs/002-visual-design.md) |
| `src/rendering/ships/boss-1.png`–`6.png` | Six sector boss warship hulls                   | Original generated spacecraft art (`c82140e`)          | [002-visual-design.md](../specs/002-visual-design.md) |
| `src/audio/deep-space.wav`               | 32 s looping hybrid orchestral/electronic score | Original Sound-generated 24 kHz stereo WAV (`e495ccf`) | [003-audio.md](../specs/003-audio.md)                 |
| `src/audio/CombatAudio.ts`               | Fire, damage, explosion, warning, pickup cues   | Procedural Web Audio oscillators (`946f62e`)           | [003-audio.md](../specs/003-audio.md)                 |

## Distribution Archive Verification

See [specs/009-ci-cd.md](../specs/009-ci-cd.md) and [.github/workflows/release.yml](../.github/workflows/release.yml).

- **Packaging script:** `npm run package:zip` (called directly by `.github/workflows/release.yml`: zips contents of `dist/` excluding `*.DS_Store` so `index.html` is at the archive root with zero `dist/` prefixes).
- **Archive name:** `space-shooter-v0.1.0.zip` (gitignored locally; built alongside a `.sha256` file and uploaded as a **draft** GitHub Release by `.github/workflows/release.yml` on approved `v*.*.*` tag push).
- **Contents:** 15 zip entries (root `index.html`, `assets/` directory, 10 ship PNGs, backdrop JPG, soundtrack WAV, bundled JS).
- **Uncompressed size:** `5,271,406` bytes (`~3.9 MiB` compressed).
- **SHA-256 (local build):** `c70aa635a675e8051fba28ae5d874d2d089f368dcf1900c3d9977b6a66e942b1` (note: ZIP timestamps affect the archive hash across rebuilds; `release.yml` records and verifies the final CI artifact checksum).
- **Relative asset paths:** Verified `vite.config.ts` uses `base: "./"`. Extracted `index.html` contains only relative quoted asset URLs.
- **Extracted-build HTTP smoke tests (`tests/browser/distribution.spec.ts`):**
  - Mounted strictly under `/games/space-shooter/` (all requests outside the prefix return `404`): verified JS bundle, backdrop JPG, all 10 ship PNGs, and soundtrack WAV return HTTP `2xx` (`200` / `206` range), fixture query params (`?wave=30&lives=1&score=1250&upgrades=5&autostart=1`) are ignored, steering and Space firing produce observable canvas changes, `Escape` pauses/resumes cleanly, and a Wave 5 checkpoint reloads into Wave 6 (`3` lives, `1` upgrade, `0` score) with zero `pageerror`s, `console.error`s, failed requests, or `>= 400` responses.
  - Mounted at `/` on desktop (`1000×800`) and mobile portrait (`390×844`): verified soundtrack WAV loads (`2xx`), observable movement/firing and pause/resume work, canvas keeps `3:4` aspect ratio inside `390 px`, `document.documentElement.scrollWidth <= 390`, and HUD status text remains visible.

## Test Evidence

Verified locally on Node `v24.2.0` (`npm run check` + `npm run package:zip`):

- `npm run format:check` (Prettier): **passed**
- `npm run lint` (ESLint): **passed (0 errors, 0 warnings)**
- `npm run typecheck` (`tsc --noEmit`): **passed**
- `npm test` (Vitest): **11 / 11 test files, 43 / 43 tests passed**
- `npm run build` (Vite): **passed** (38 modules; expected Phaser `> 500 kB` chunk warning)
- `npm run test:browser` (Playwright Chromium): **17 / 17 tests passed (1.2 m)** — `m1` (4), `m2` (4), `m3` (3), `m4` (2), `campaign-rehearsal` (1), `checkpoint-production` (1), `distribution` (2)

## Known Issues & Residual Risks

- **Bundle chunk size:** Vite reports the expected warning that the single Phaser JS bundle exceeds `500 kB` minified (`~1.25 MB` / `~334 kB` gzip). Unchanged and non-blocking for M5.
- **Soundtrack size:** The bundled 24 kHz stereo WAV (`deep-space.wav`, `3.08 MB`) accounts for most of the release ZIP size. Compressed formats (e.g., OGG/MP3 fallback) could be evaluated in a post-v1 polish pass if download size matters.
- **Provisional tuning:** Enemy/boss HP and speeds, pickup durations, permanent upgrade effects, and scoring/combo/bonus constants remain provisional M2 starting points in [campaign.ts](../src/config/campaign.ts) and [sectors.ts](../src/config/sectors.ts). Full human campaign difficulty tuning across all 30 waves (especially Sectors 2–6 from checkpoints) remains an owner playtest decision.
- **Minor architectural notes:** Optional follow-ups from earlier reviews (circular type import between `campaign.ts` and `sectors.ts`, `pickup:collected.durationTicks` reporting base duration with Aegis Capacitor, semantic upgrade-set validation in `isValidCheckpoint`).
- **Real mobile / external audio listening:** Automated checks run in headless Chromium; physical mobile device touch/viewport checks and subjective headphone listening for music/SFX mix remain manual owner verification items.
- **Clean-checkout CI verification:** Local `npm run check` runs in this workspace; pushing the branch and draft PR will trigger GitHub Actions `CI` (`npm ci` + `npm run check` on `ubuntu-24.04` clean checkout).

## Owner Sign-Off Checklist (Required Before Tagging or Publishing)

- [ ] Accept M0–M4 milestones and review draft PR for M5.
- [ ] Approve release version in `package.json` (`0.1.0` vs `1.0.0`, etc.).
- [ ] Complete manual playtest on desktop (and mobile if targeted), including audio mix and checkpoint reload.
- [ ] Verify GitHub repository settings: branch protection on `main` (require `CI` / `check`), `github-pages` environment restricted to `main`, Pages source set to `GitHub Actions`, and ruleset/tag protection restricting `v*` tags.
- [ ] Squash-merge approved PR into `main`.
- [ ] Explicitly authorize creating/pushing matching semantic version tag (`vMAJOR.MINOR.PATCH`) to trigger `.github/workflows/release.yml` (creates a **draft** GitHub Release with verified `.sha256` checksum for review before publishing), and manually dispatching `.github/workflows/deploy.yml` for GitHub Pages.
- [ ] Separately authorize any itch.io upload/listing publication.
