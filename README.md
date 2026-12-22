# Space Shooter

M1 implements the first playable Wave 1 vertical arcade slice with WASD/arrow steering, manual Space fire, three enemy types, three lives with brief invulnerability, wave clear, game over, and retry.

Use Node 24 and npm. Run `npm ci`, `npx playwright install chromium`, then `npm run dev`. Open the local URL printed by Vite. Run `npm run check` for formatting, lint, types, unit tests, build and Chromium. Preview tests use port 4173.

Read [working agreements](AGENTS.md), [roadmap](docs/roadmap.md), [module map](docs/architecture.md) and [requirements](specs/000-product-requirements.md). Shared skills live in .agents/skills. Agent definitions are in .agents/agents and .codex/agents. Use grill-me for discovery and write-spec to record decisions.

CI checks PRs. Configure Pages for GitHub Actions before manually dispatching Deploy Pages. An approved semantic version tag triggers the release workflow. See [distribution](specs/009-ci-cd.md).
