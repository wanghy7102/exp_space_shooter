---
name: review-readability
description: Review code for human comprehension, naming and discoverability of tuning values.
---

Read the diff as a new maintainer. Locate the game loop and trace one behavioral rule without consulting tests first. Flag unexplained literals, ambiguous units, hidden mutations, unsafe assertions and names that require looking up numeric IDs. Check whether a reader can tune one parameter safely. Suggest concrete changes with file and line references. Distinguish behavior risks from preferences. Leave code unchanged.
