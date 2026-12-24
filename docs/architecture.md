# Following a frame

Start at [BattleScene](../src/scenes/BattleScene.ts). The scene creates a fresh `EventLoop` per start, loads the last valid boss checkpoint from [CheckpointStorage](../src/storage/CheckpointStorage.ts), resolves start parameters via [startConfig.ts](../src/scenes/startConfig.ts), connects domain systems, entities, and adapters, and disposes every subscription on shutdown.

[GameSession](../src/game/GameSession.ts) ignores non-finite/non-positive deltas, clamps elapsed time to 100 ms, and emits one `advance` per 60 Hz tick. [TickScheduler](../src/game/TickScheduler.ts) expands each `advance` into ordered phases, pausing on `run:ended` and resuming on `wave:start`:

1. `spawn` — [WaveDirector](../src/game/WaveDirector.ts) emits `enemy:spawn` and `boss:spawn` for due entries in the active wave (30 escalating waves across 6 sectors, bosses every fifth wave).
2. `move` — [Player](../src/entities/Player.ts) ticks invulnerability and temporary pickup timers, moves within clamped bounds, publishes `player:position`, and emits [weapon volleys](../src/config/weapons.ts) on a fixed held-fire cadence. [EnemyFleet](../src/entities/EnemyFleet.ts) advances regular enemies and fires aimed shots. [Boss](../src/entities/Boss.ts) enters, patrols, telegraphs attacks, and fires deterministic patterns. [PickupPool](../src/entities/PickupPool.ts) drops temporary shield/overcharge pickups. [ProjectilePool](../src/entities/ProjectilePool.ts) advances and culls offscreen shots. [ScoringSystem](../src/game/ScoringSystem.ts) ticks down the combo window.
3. `collectColliders` — Player, enemies, bosses, pickups, and projectiles emit axis-aligned collision boxes with HP/damage metadata.
4. `resolveCollisions` — [CollisionResolver](../src/game/CollisionResolver.ts) matches player shots against enemies/bosses first (allowing multi-HP targets to take multiple hits in one tick, carrying excess damage on piercing shots through destroyed enemies, and emitting impact coordinates), then emits enemy-projectile and surviving-enemy hits against the player, then resolves pickup collection.
5. `evaluateOutcome` — WaveDirector emits `wave:cleared` strictly once after all spawns and any boss resolve. [UpgradeSystem](../src/game/UpgradeSystem.ts) tracks adaptive kill drops and cannon level, broadcasts loadout changes on collection or damage and grants one upgrade on boss waves, which triggers [CheckpointSystem](../src/game/CheckpointSystem.ts) to emit `checkpoint:save` (persisted by `CheckpointStorage` with failure recovery). `ScoringSystem` refreshes active combos on boss hits, tracks escaped enemies (disqualifying Flawless), and settles accuracy, survival, and flawless bonuses once per wave.
6. `finalizeOutcome` — [RunState](../src/game/RunState.ts) locks in `wave-clear` (boss waves 5–25) or `victory` (wave 30) and emits `run:ended`, or seamlessly emits `wave:start` (`seamless: true`) for regular waves while keeping movement, active shots, falling pickups, and explosions uninterrupted—all only after bonus, upgrade, and checkpoint reactions drain completely, never advancing past wave 30. (Fatal hits still drain immediately during `resolveCollisions` and drop both `evaluateOutcome` and `finalizeOutcome`.)

After all ticks complete, `render` gathers immutable snapshots and `present` updates [GameRenderer](../src/rendering/GameRenderer.ts) (with [drawShapes.ts](../src/rendering/drawShapes.ts) and [effects.ts](../src/rendering/effects.ts) for parallax stars, thruster plume, muzzle flash, hit sparks, diegetic boss HP bar, and reduced-motion-safe micro-shake) and [HudAdapter](../src/ui/HudAdapter.ts) (with [hudOverlays.ts](../src/ui/hudOverlays.ts) and [hudText.ts](../src/ui/hudText.ts) for overlays and the in-field HUD) atomically. [KeyboardAdapter](../src/input/KeyboardAdapter.ts) translates WASD/Arrow keys, Space press and release, blur key clearing, Retry keys (`R` / `Enter`), and native Space/Enter button activation.

[EventLoop](../src/events/EventLoop.ts) drains synchronous FIFO reactions before each phase. On failure it discards both queues and rethrows; state changes are not rolled back, so recreate the session after a fatal error. Shared base tuning lives in [config.ts](../src/config.ts), campaign rules and provisional M2 tuning in [campaign.ts](../src/config/campaign.ts), wave/boss schedules in [sectors.ts](../src/config/sectors.ts), and event payloads in [types.ts](../src/events/types.ts).

## Pause and navigation

The browser adapter sends pause requests on Escape, window blur and tab
hiding. RunState permits pause and resume only during a live run. The tick
scheduler stops combat phases while paused, while snapshots continue updating
the overlay. The input adapter and player discard held movement and queued
fire at each pause transition. Audio follows run status and document
visibility. Returning to the title disposes the current scene and reloads the
checkpoint state.

## Formation and hazard timing

[Schedules](../src/config/sectors.ts) assign paths. EnemyFleet advances [flight paths](../src/utils/flightPaths.ts) using the last drained pilot position. WaveDirector announces incoming debris at the lead spawn. [Satellite](../src/entities/Satellite.ts) owns the warning and descent. CollisionResolver checks interception before player contact and updates candidate HP before resolving remaining shots. EnemyFleet processes the resulting damage through its normal single-kill path.
