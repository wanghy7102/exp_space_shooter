# Space Shooter

Vertical arcade space shooter featuring a 30-wave escalating campaign across six sectors with boss battles every fifth wave, five cannon stages, shield, overcharge, missile and blast pickups, saved boss upgrades, kill/combo/performance scoring, versioned boss checkpoints with continue recovery, original sci-fi spacecraft art and deep-space backdrop, hybrid orchestral/electronic soundtrack with Web Audio combat cues, and full keyboard navigation, pause/resume, mute, and reduced-motion settings.

Steer with WASD or the arrow keys. Hold Space to fire. Press Escape to pause and access audio and motion settings. See the [M10 roadmap](docs/roadmap.md#m10--first-sector) for scope.

Move or fire to skip the two-second launch. The first command also controls the ship. Continue goes straight to flight. Opening hints fade on their own, and reduced motion keeps the launch still.

Watch for amber warnings. Shoot the satellite when fighters are close to it, or steer out of its lane. Diving ships commit to your position at breakaway, so keep moving.

A blue shield protects each boss during arrival and phase changes. Dodge the volley, then hit the wing guns to disable aimed shots. After the explosions, fly into Damage, Shield or Speed to save your choice and start the next sector. Leaving before collection keeps your previous checkpoint.

Use Node 24 and npm. Run `npm ci`, `npx playwright install chromium`, then `npm run dev`. Open the local URL printed by Vite. Run `npm run check` for formatting, lint, types, unit/integration tests, production build, and Chromium tests (including extracted-ZIP distribution smoke tests under `/` and `/games/space-shooter/`). Run `npm run package:zip` after `npm run build` to produce `space-shooter-v<version>.zip` matching the release workflow layout. Preview tests use ports 4173 and 4174.

Read [working agreements](AGENTS.md), [roadmap](docs/roadmap.md), [module map](docs/architecture.md), [requirements](specs/000-product-requirements.md), and [M5 release candidate notes](docs/release-candidate.md). Shared skills live in .agents/skills. Agent definitions are in .agents/agents and .codex/agents. Use grill-me for discovery and write-spec to record decisions.

CI checks PRs. Configure Pages for GitHub Actions before manually dispatching Deploy Pages. An approved semantic version tag triggers the release workflow. See [distribution](specs/009-ci-cd.md).
