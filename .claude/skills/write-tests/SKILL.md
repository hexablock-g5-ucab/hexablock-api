---
name: write-tests
description: Derive tests from a use case: one per main flow, alternative flow and business rule. Use when asked for tests of UC-xxx or when coverage of a UC is incomplete.
---
# write-tests

The rules are in `harness/rules/testing.md`.

1. Delegate to the `test-writer` subagent with the UC path.
2. Run the tests and see them fail (red). Do not start implementation until the red run is recorded. If the behaviour already exists, record instead that each new test fails when its rule is broken by hand.
3. Report the red run and which flows and rules are covered, with the test name for each, and which are not.
