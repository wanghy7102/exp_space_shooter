# Audio

## Approved soundtrack

Blend orchestral music with futuristic electronic sounds to match the [cinematic deep-space setting](002-visual-design.md).

## Open decisions

Map events to cues. Define user activation, mute, persistence and teardown.

## Proposed acceptance

- Start music after user activation. Keep play available if audio cannot start.
- Verify shots, damage and boss transitions produce distinct cues. Mute silences music and effects.
- Pause and retry twice. Confirm only one music track resumes and old scene cues stop.

## Implemented combat audio

Browser audio unlocks on keyboard or pointer input. Synthesized cues identify
player fire, damage, enemy destruction, boss arrival and pickups. The mute
button remembers its preference across retries and, when storage is available,
across reloads. Hidden tabs silence the audio output. Scene shutdown closes its
Web Audio context.

The original Sound-generated hybrid orchestral and electronic score loops during
active combat. It pauses while muted, while the tab is hidden and between waves.
Retry disposes the old loop and starts a single new loop. The bundled stereo
WAV is a 24 kHz export of the recovered 32-second source take.
