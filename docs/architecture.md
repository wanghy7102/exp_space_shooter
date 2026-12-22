# Following a frame

Start at [Calibration](../src/scenes/Calibration.ts). The scene owns wiring and shutdown. [GameSession](../src/game/GameSession.ts) clamps elapsed time to 100 ms and emits one advance per 60 Hz tick. [TickScheduler](../src/game/TickScheduler.ts) queues move. [Marker](../src/entities/Marker.ts) owns position and wraps at viewport width.

After all ticks, render causes the marker to emit its position. [GameRenderer](../src/rendering/GameRenderer.ts) draws it. Keep motion preferences and effects here. Input, storage, UI and audio belong in adapters. Dispose every subscription on teardown.

[EventLoop](../src/events/EventLoop.ts) drains synchronous FIFO reactions before each phase. On failure it discards both queues and rethrows. State changes are not rolled back. Recreate the session after a fatal error.

For new mechanics add payloads in src/events/types.ts, put ordering in TickScheduler, and test competing outcomes. Resolve collisions from candidates centrally. Entities handle phases and emit facts without peer calls. Inject seeded randomness when needed. Keep private tuning local and shared dimensions in src/config.ts.
