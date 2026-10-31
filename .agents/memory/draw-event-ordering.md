---
name: Draw event ordering
description: Domain rule for treating NY Lotto winning numbers and bonus events in model inputs and evaluation.
---

Treat the six winning numbers as an unordered set of draw events. Their ascending presentation order is not the order in which the balls were drawn. Treat the bonus as an equally valid seventh event for model training, candidate scoring, and realized-hit evaluation; preserve its role separately where role-specific analysis is useful, without discounting its hit credit.

**Why:** The user clarified that only the bonus's distinct role is known; no chronological ordering among the six winners can be inferred, and bonus predictions should receive the same one-hit credit as winner predictions.

**How to apply:** Build transitions between adjacent draw records, not adjacent positions within a draw. Use set/event targets for unordered-number models, include bonus as an event in sums and evaluation, and sort tickets only for display.
