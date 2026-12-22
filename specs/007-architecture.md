# Architecture

Foundation default

Follow docs/architecture.md. Keep entities isolated and test reaction order, failure cleanup and scene teardown.

## Verification

- Drain reactions in FIFO order before the next phase. After an exception neither queue may leak work into a new session.
- Keep keyboard, rendering, audio and storage in adapters. Verify simulation tests run without a browser.
- Restart twice and verify one input produces one action. Dispose scene subscriptions at shutdown.
