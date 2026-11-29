---
name: improvement_log
type: metrics
---
# Improvement Log

Raw material for the "critical evaluation" section of `AI_USAGE.md`.

| Date | Phase | Model | What worked | What didn't | Adjustment for next time |
| --- | --- | --- | --- | --- | --- |
| 2026-11-29 | P01 | Claude Opus 5.5 | Type stubs before the tests gave a red run made only of assertion failures; temporary breaks showed what the already-passing tests catch | The first version of PR #17 had no use case and kept mutable state for the dummy hash; review caught both | Draft the use case before writing code |
