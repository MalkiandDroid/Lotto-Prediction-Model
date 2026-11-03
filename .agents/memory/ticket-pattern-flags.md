---
name: Advisory ticket pattern flags
description: Agreed semantics for structural rarity and cross-model ticket review signals.
---

Do not apply structural pattern constraints to generated tickets, change model scores based on pattern findings, or show flag/rareness signals in the prediction interface unless the user asks to restore them. Existing saved review records are retained; do not delete them without explicit consent.

**Why:** The user reported that filtering made the app worse and asked to remove it. The previous advisory display and new review writes were therefore removed, while saved records were preserved.

**How to apply:** Keep ticket selection driven by model scores without structural rejection. Treat historical review data as archived diagnostics, not an active prediction input.
