# Space Shooter

Vertical arcade space shooter featuring an 84-wave escalating campaign across six sectors (78 regular encounters and 6 staged boss battles on waves 9, 20, 33, 48, 65, and 84), five cannon stages, shield, overcharge, missile and blast pickups with illustrated equipment silhouettes, uncapped automatic extra lives after each boss, kill/combo/performance scoring with dedicated local high-score persistence, button-free Game Over/Victory screens with keyboard or click restart, layered scrolling deep-space panoramas with sector-specific hazards and faction art, hybrid orchestral/electronic soundtrack with Web Audio combat and boss destruction cues, and full keyboard navigation, pause/resume, mute, and reduced-motion settings.

Press Enter or click the game to start. The local leaderboard keeps your ten best completed runs and highlights the current result when it qualifies. Steer with WASD or the arrow keys. Hold Space to fire. Press P to pause or resume. Click the paused game to resume if the host page has keyboard focus. Escape is reserved for the browser. Press Enter or click on Game Over or Victory to restart from the beginning. See the [arcade campaign spec](specs/012-arcade-campaign.md) and [roadmap](docs/roadmap.md) for current scope.

Move or fire to skip the two-second launch. Opening hints fade on their own, and reduced motion keeps the launch and sector panoramas still.

Watch for amber warnings. Shoot the sector hazard when fighters are close to it, or steer out of its lane. Diving ships commit to your position at breakaway, so keep moving.

Fixed cyan hull lights show when each boss is protected during arrival and phase changes; they dim when vulnerable. Dodge the volley, then hit the wing guns to disable aimed shots. After the chained explosions and silent beat, you automatically receive one uncapped extra life and advance into the next sector.

Use Node 24 and npm. Run `npm ci`, `npx playwright install chromium`, then `npm run dev`. Open the local URL printed by Vite. Run `npm run check` for formatting, lint, types, unit/integration tests, production build, and Chromium tests (including extracted-ZIP distribution smoke tests under `/` and `/games/space-shooter/`). Run `npm run package:zip` after `npm run build` to produce `space-shooter-v<version>.zip` matching the release workflow layout. Preview tests use ports 4173 and 4174.

Read [working agreements](AGENTS.md), [roadmap](docs/roadmap.md), [module map](docs/architecture.md), [requirements](specs/000-product-requirements.md), [M19 balance review](docs/balance-review-m19.md), and [M5 release candidate notes](docs/release-candidate.md). Shared skills live in .agents/skills. Agent definitions are in .agents/agents and .codex/agents. Use grill-me for discovery and write-spec to record decisions.

CI checks PRs. Configure Pages for GitHub Actions before manually dispatching Deploy Pages. An approved semantic version tag triggers the release workflow. See [distribution](specs/009-ci-cd.md).
