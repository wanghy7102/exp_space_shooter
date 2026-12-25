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

On Game Over and Victory clear buffered commands and focus the playfield. Only a fresh Enter keydown restarts. Ignore repeats, held keys, Space, R and clicks. One press starts one new campaign from the beginning. Test both outcomes with Enter held across the transition.
