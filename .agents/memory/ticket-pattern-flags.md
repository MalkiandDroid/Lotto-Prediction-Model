---
name: Advisory ticket pattern flags
description: Agreed semantics for structural rarity and cross-model ticket review signals.
---

Ticket pattern findings are advisory review cues, not exclusion rules or changes to model score weights. Use both structural rules and observed historical recurrence, and flag ticket pairs when they share at least three picks. Retain generation timestamps and settle each saved ticket against the first later draw; a bonus match earns the same additional hit credit as a winning-number match. Describe historical recurrence as a sample observation, not as a change in theoretical lottery odds.

The current rarity convention is an exact observed feature-value rate of 5% or less after at least 30 prior draws.

**Why:** The user wants unusual tickets kept visible because convergent model predictions may reflect a regime change or return, and later outcomes should be available for review.

**How to apply:** Keep prediction generation independent from flags. In historical evaluation, calculate rates only from draws available at each cutoff and score outcomes only against later draws.
