# Following a frame

Start at [BattleScene](../src/scenes/BattleScene.ts). The scene creates a fresh `EventLoop` per start, connects domain systems, entities, and adapters, and disposes every subscription on shutdown.

[GameSession](../src/game/GameSession.ts) ignores non-finite/non-positive deltas, clamps elapsed time to 100 ms, and emits one `advance` per 60 Hz tick. [TickScheduler](../src/game/TickScheduler.ts) expands each `advance` into ordered phases:

1. `spawn` — [WaveDirector](../src/game/WaveDirector.ts) emits `enemy:spawn` for due Wave 1 entries (six enemies across straight, zigzag, and shooter archetypes).
2. `move` — [Player](../src/entities/Player.ts) updates invulnerability, moves within clamped playfield bounds, publishes `player:position` (consumed by shooters on the following tick after reaction draining), and emits at most one straight-up shot. [EnemyFleet](../src/entities/EnemyFleet.ts) advances active enemies, removes escaped ones, and fires aimed shooter shots. [ProjectilePool](../src/entities/ProjectilePool.ts) advances and culls offscreen projectiles.
3. `collectColliders` — Player, enemies, and projectiles emit axis-aligned collision boxes.
4. `resolveCollisions` — [CollisionResolver](../src/game/CollisionResolver.ts) matches player shots against enemies first (one hit per enemy and projectile), then emits enemy-projectile and surviving-enemy hits against the player. Fatal hits emit `player:defeated` -> `run:ended`, stopping the tick scheduler and dropping `evaluateOutcome`.
5. `evaluateOutcome` — WaveDirector emits `wave:cleared` once all scheduled enemies have been killed or escaped. [RunState](../src/game/RunState.ts) locks in the first outcome (`game-over` or `wave-clear`).

After all ticks complete, `render` gathers immutable snapshots and `present` updates [GameRenderer](../src/rendering/GameRenderer.ts) and [HudAdapter](../src/ui/HudAdapter.ts) atomically. [KeyboardAdapter](../src/input/KeyboardAdapter.ts) translates WASD/Arrow keys, non-repeating Space fire, blur key clearing, and Retry keys (`R` / `Enter`).

[EventLoop](../src/events/EventLoop.ts) drains synchronous FIFO reactions before each phase. On failure it discards both queues and rethrows; state changes are not rolled back, so recreate the session after a fatal error. Shared dimensions and provisional M1 tuning live in [config.ts](../src/config.ts), and event payloads live in [types.ts](../src/events/types.ts).
