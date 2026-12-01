---
name: improvement_log
type: metrics
---
# Improvement Log

Raw material for the "critical evaluation" section of `AI_USAGE.md`.

| Date | Phase | Model | What worked | What didn't | Adjustment for next time |
| --- | --- | --- | --- | --- | --- |
| 2026-11-29 | P01 | Claude Opus 5.5 | Type stubs before the tests gave a red run made only of assertion failures; temporary breaks showed what the already-passing tests catch | The first version of PR #17 had no use case and kept mutable state for the dummy hash; review caught both | Draft the use case before writing code |
| 2026-11-29 | P02 | Claude Opus 5.5 | Checking the frozen model before implementing changed the guard design (TokenService.verify instead of passport); the mutation check found a guard test that could not fail | The first mutation script read only stdout, where Jest writes nothing, and reported every mutation as surviving; two tests had defects of their own (fake timers, extra login field) | Make a mutation harness fail when it finds no test summary; build tests that must fail with otherwise valid input |
| 2026-11-29 | P03 | Claude Opus 5.5 | A held lock plus a `pg_stat_activity` wait made the interleaving deterministic, and a `--naive` mode showed the check catches the lost update; the mutation script stopped when it found no Jest summary | Two diff mutations (score or completion ignored) survived the first pass because the fixture changed both fields at once | Give each field of a diff its own single-field test |
| 2026-11-29 | P04 | Claude Opus 5.5 | The stub applied Prisma's rule that an `undefined` filter is no filter, so losing the null (`levelId ?? undefined`) failed a test; an EXPLAIN with sequential and bitmap scans disabled showed the index gives score order only to level boards | The first manual run explained the wrong statement because the script took the first logged `SELECT`; the planned upsert mutation could not run against the stub and was replaced | Match logged SQL by table name, and check in the plan that each mutation can run against the stub |
| 2026-11-29 | P05 | Claude Opus 5.5 | The stub kept a stored value when an update field was `undefined`, so `difficulty ?? undefined` failed a test; Prisma's query log showed the compound-key upsert runs as one `INSERT … ON CONFLICT DO UPDATE`; every mutation was checked to run against the stub before the check | The first manual run compared the read-back board as JSON text, so jsonb's key reordering showed a correct round trip as a failure | Compare JSON values structurally in manual checks, never as text |
| 2026-12-01 | P06 | Claude Opus 5.5 | A module test that compiles the real module with only PrismaService stubbed caught wiring mutations no e2e could (repository source, logging); asserting startup failures proved the switch to `loadEnv` by behaviour | `Logger.overrideLogger` before `compile()` was silently replaced by the testing logger; a sync under a fixed player was caught only by a unit test until a second-player e2e was added | Capture Nest logs with `TestingModuleBuilder.setLogger`; give each identity rule an e2e test with two players acting, not only reading |
