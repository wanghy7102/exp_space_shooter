# Verification plan

Use the [milestone tasks](../docs/roadmap.md) as acceptance cases. For each proposed issue record its spec, build, environment, inputs, expected and observed results, evidence and remaining risks.

| Layer            | Evidence                                                                                                                                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Simulation       | Run fixed inputs and seeded spawns without Phaser. Check positions, event order, damage boundaries, upgrade expiry, points and final state.                                                                                             |
| Integration      | Replay the same inputs across frame partitions within the catch-up limit. Compare outcomes. Inject unavailable storage, invalid saves and duplicate events.                                                                             |
| Chromium         | Use real keyboard actions and inspect visible results. Cover first wave, focus changes, Enter and click restart, local best reload, ignored legacy saves and victory. Use fixtures for later waves and retain a full campaign playtest. |
| Visual and audio | Compare matched frames at the same wave and tick. Review each baseline change. Listen for cue timing, intelligibility and duplicate playback.                                                                                           |
| Distribution     | Smoke-test the extracted build under a nested path and verify assets and local high scores after reload.                                                                                                                                |

Run `npm run check` for implementation changes. Keep simulation tests when calibration is replaced and replace its browser assertion with visible gameplay coverage. Record unavailable checks explicitly. Review results before marking a milestone accepted.

## Embedded controls

In Chromium test standalone fullscreen and the extracted ZIP in a cross-origin iframe. Enter fullscreen through a host control, start with Enter, pause and resume with P, then exit fullscreen. Check focus loss pauses combat, returning focus alone keeps it paused and a playfield click restores input. Verify held P and clicks spanning a screen transition cannot trigger a second action.
