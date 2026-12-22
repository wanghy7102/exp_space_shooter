# Working agreements

Read README.md, the owning spec and the relevant roadmap milestone. Check the current roadmap for approved scope. Confirm major scope changes.

## Decisions and scope

- Approved specs govern behavior. Update them when requirements change. Resolve conflicting requirements with the owner. Ask before major dependencies, architecture changes or significant design departures.
- Within approved scope, implement, test and review independently. Delegate independent tasks to specialized agents where appropriate and authorized. Assign distinct file ownership and review the combined result.
- Route all gameplay and presentation through `EventLoop` using ordered phase events. Entities own their state and only handle and emit events—never calling peers or importing peer entities. Keep reaction draining synchronous and FIFO so outcomes remain deterministic, with reactions draining completely before the next phase event runs.
- Keep art, audio and enemy designs original. Keep gameplay independent of Phaser, browser storage and the wall clock.

## Engineering standards for every implementation round

- Write for the next maintainer. Start with the [module map](docs/architecture.md). Keep the game loop readable in execution order and give each module one clear responsibility. Prefer small focused functions and shallow control flow.
- Give each named function and method a short documentation comment that states its purpose. Mention return values, side effects or assumptions when they matter to callers.
- Name gameplay parameters and units, derive dependent bounds, and keep one source of truth. Use explicit domain types and descriptive names. Comment non-obvious calculations next to the code. Explain the units, coordinate conventions, boundary behavior or reason for the formula where they affect the result. Explain ordering and timing assumptions that a maintainer could easily break. Validate uncertain data at boundaries and avoid non-null assertions.
- Keep the domain testable without a browser. Review dependencies before implementation, then review readability and obtain independent code review before delivery. Address findings and rerun checks. Investigate lint warnings rather than splitting functions solely to meet a limit.
- Test observable behavior. For refactors, compare seeded outcomes and visual baselines. Report residual risks or unavailable checks.

## Delivery

- After each implementation round, run the applicable checks, commit the scoped changes, push the working branch to origin, verify the remote commit and open a draft PR against main. Report the hash and PR link. Use a new branch for each round and leave merging to the owner. Leave unrelated changes untouched.
- At handoff, start or reuse the local game server, open the current build in a visible browser and verify it renders. Leave it running for the owner to test and share the local URL.

- Track work in GitHub Issues with milestone, spec link and acceptance criteria. Default to one issue per short-lived branch and draft PR against main. Use codex/42-feature-name and Conventional Commits.
- Test new mechanics. Run the applicable checks in specs/008-testing.md before handoff. Never weaken assertions or accept unexplained visual changes to pass CI. Report skipped checks and why.
- Include issue, behavior, evidence and risks in draft PRs. Only publish externally when authorized. The owner controls squash merges and release approval. Use semantic version tags such as v1.0.0.
