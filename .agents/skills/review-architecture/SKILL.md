---
name: review-architecture
description: Review game module boundaries or plan where a mechanic belongs.
---

Trace an input from adapter to state mutation to rendering. Check whether the domain can run in isolation, who owns timing and listener cleanup, and where future changes would duplicate knowledge. Try a concrete extension such as a new enemy or a different input source. Recommend the smallest boundary that keeps that change local. Report file references and trade-offs. Leave code unchanged.
