# Following a frame

Start at [BattleScene](../src/scenes/BattleScene.ts). The scene creates a fresh `EventLoop` per start, loads the last valid boss checkpoint from [CheckpointStorage](../src/storage/CheckpointStorage.ts), resolves start parameters via [startConfig.ts](../src/scenes/startConfig.ts), connects domain systems, entities, and adapters, and disposes every subscription on shutdown.

[GameSession](../src/game/GameSession.ts) ignores non-finite/non-positive deltas, clamps elapsed time to 100 ms, and emits one `advance` per 60 Hz tick. [TickScheduler](../src/game/TickScheduler.ts) holds combat during the optional launch and publishes `render:launch` for [Flight](../src/rendering/Flight.ts) and [Soundtrack](../src/audio/Soundtrack.ts). After launch it expands each `advance` into ordered phases, pausing on `run:ended` and resuming on `wave:start`:

1. `spawn` — [WaveDirector](../src/game/WaveDirector.ts) emits `enemy:spawn` and `boss:spawn` for due entries in the active wave (30 escalating waves across 6 sectors, bosses every fifth wave).
2. `move` — [Player](../src/entities/Player.ts) ticks invulnerability and temporary pickup timers, moves within clamped bounds, publishes `player:position`, and emits [weapon volleys](../src/config/weapons.ts) on a fixed held-fire cadence. [EnemyFleet](../src/entities/EnemyFleet.ts) advances regular enemies and fires aimed shots. [Boss](../src/entities/Boss.ts) enters, patrols, telegraphs attacks, and fires deterministic patterns. [PickupPool](../src/entities/PickupPool.ts) drops temporary shield/overcharge pickups. [ProjectilePool](../src/entities/ProjectilePool.ts) advances and culls offscreen shots. [ScoringSystem](../src/game/ScoringSystem.ts) ticks down the combo window.
3. `collectColliders` — Player, enemies, bosses, pickups, and projectiles emit axis-aligned collision boxes with HP/damage metadata.
4. `resolveCollisions` — [CollisionResolver](../src/game/CollisionResolver.ts) matches player shots against enemies/bosses first (allowing multi-HP targets to take multiple hits in one tick, carrying excess damage on piercing shots through destroyed enemies, and emitting impact coordinates), then emits enemy-projectile and surviving-enemy hits against the player, then resolves pickup collection.
5. `evaluateOutcome` — WaveDirector emits `wave:cleared` once. ScoringSystem settles bonuses. [UpgradeSystem](../src/game/UpgradeSystem.ts) starts the boss destruction timer and publishes `boss:aftermath` to clear combat and control steering. Subsequent move ticks count down to selection. Player position determines the chosen module. The final boss grants the emblem automatically.
6. `finalizeOutcome` — [RunState](../src/game/RunState.ts) advances regular encounters seamlessly. Boss transitions wait for `upgrade:granted` and the checkpoint reactions to drain before starting the next sector or ending in victory. Fatal hits cancel both outcome phases.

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

[Schedules](../src/config/sectors.ts) assign paths. EnemyFleet advances [flight paths](../src/utils/flightPaths.ts) using the last drained pilot position. WaveDirector announces incoming debris at the lead spawn using the active sector's [hazard](../src/config/hazards.ts) and [theme](../src/config/sectorThemes.ts). [Satellite](../src/entities/Satellite.ts) owns the warning, descent, drift, and multi-HP state. CollisionResolver checks interception before player contact, updates candidate HP before resolving remaining shots, and skips bosses during radial hazard blasts. EnemyFleet processes the resulting damage through its normal single-kill path. [connectDomainWorld](../src/game/createDomainWorld.ts) centralizes domain wiring for both BattleScene and headless tests, and [Backdrops](../src/rendering/Backdrops.ts) maps sectors 1–6 to preloaded deep-space textures in `assets/sectors/<N>/`. Layout and HUD styling live in [styles.css](../src/ui/styles.css), while binary media (images and soundtrack WAV) live under top-level `assets/`.
