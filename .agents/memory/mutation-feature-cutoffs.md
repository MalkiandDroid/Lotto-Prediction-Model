---
name: Leakage-safe mutation features
description: Rules for using retrospective digit-mutation and predecessor-audit outputs in model training and prediction.
---

Retrospective full-history audit summaries are descriptive only. When mutation evidence is used by a predictive model, recompute target-occurrence rates, predecessor and multi-draw chain recurrence, rolling Mutation Lab summaries, and walk-forward comparison features using only completed transitions available at that row's prediction cutoff.

**Why:** Full-history recurrence or walk-forward metrics include outcomes that would not have been known for earlier training examples, causing target leakage and overstated evaluation.

**How to apply:** For a feature row built from draw `i` to predict draw `i+1`, use mutation evidence from transitions ending no later than draw `i`. Keep final audit reports out of training inputs.

Treat prospective mutation commitments as separate from retrospective replay. Conservatively reject same-day commitments while draw records have dates but no trustworthy result-publication timestamps.

**Why:** A same-day timestamp cannot establish that a hypothesis was recorded before the outcome. Historical replay must never be presented as prospective evidence.

**How to apply:** Freeze before a future draw date, retain the exact rules and source-history fingerprint, and invalidate evaluation if the historical source changes. Do not silently backdate or recompute committed candidates.
