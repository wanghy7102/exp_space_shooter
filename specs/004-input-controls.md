# Input Controls

## Approved movement

Use WASD or the arrow keys to steer in all four directions across the full screen. See [Gameplay](001-gameplay.md).

## M6 sustained fire

A tap fires one volley even between ticks. Holding Space repeats the current weapon pattern every 10 simulation ticks (initial tuning, six shots per second). Ignore browser repeats. Release stops repetition. Carry held input through seamless transitions. Pause, blur and run end clear held input. Resume requires a fresh press. Focused menu buttons retain native Space activation.

## Proposed input testing

Test both key layouts, held input, release and lost focus in Chromium.

## Acceptance

- [ ] Verify cadence and release with upgraded weapons on fixed ticks. Check multiple visible shots in Chromium.
- [ ] Verify all four directions with each layout and no stuck keys after focus loss.

## Arcade restart

On Game Over and Victory clear buffered commands and focus the playfield. Require a fresh Enter keydown or primary click inside the field. Ignore repeats, held keys, Space, R and presses begun before the outcome. One activation starts one new campaign from the beginning. Test both outcomes with Enter held across the transition.

## Embedded play

Request playfield focus on load, focus return and fullscreen changes. A host may resize its iframe while retaining focus. Try to recover focus on expansion and allow a primary click anywhere in the field to start, resume or restart according to the visible prompt. A click during combat only restores focus. Focus alone never resumes play. Ignore repeated P keydowns and leave Escape to the browser.
