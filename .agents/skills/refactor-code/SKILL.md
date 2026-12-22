---
name: refactor-code
description: Restructure existing game code while preserving behavior and tuning.
---

Identify observable contracts before editing. Capture seeded input, outcome ticks, screenshots and edge cases such as simultaneous hits. Extract one responsibility at a time. Give tuning values names and units and derive dependent geometry. Keep the public game loop easy to trace. Compare before and after under identical seeds and inputs. Diagnose every unexpected change before updating fixtures. Report behavior differences and remaining risks.
