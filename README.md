# Space Shooter

M2 implements the full 30-wave vertical arcade campaign with six escalating sectors and boss battles every fifth wave, temporary shield/overcharge pickups, permanent boss upgrades, kill/combo/performance scoring, versioned boss checkpoints with continue recovery, and victory without wave 31 (preserving M1 controls and Space-to-Retry).

Use Node 24 and npm. Run `npm ci`, `npx playwright install chromium`, then `npm run dev`. Open the local URL printed by Vite. Run `npm run check` for formatting, lint, types, unit tests, build and Chromium. Preview tests use port 4173.

Read [working agreements](AGENTS.md), [roadmap](docs/roadmap.md), [module map](docs/architecture.md) and [requirements](specs/000-product-requirements.md). Shared skills live in .agents/skills. Agent definitions are in .agents/agents and .codex/agents. Use grill-me for discovery and write-spec to record decisions.

CI checks PRs. Configure Pages for GitHub Actions before manually dispatching Deploy Pages. An approved semantic version tag triggers the release workflow. See [distribution](specs/009-ci-cd.md).
