---
name: implement-use-case
description: Implement an approved use case through the harness loop (audit, approval, implement, validate, handoff). Use when asked to implement UC-xxx.
---
# implement-use-case

1. Refuse to start if the UC status is not `Approved`.
2. Fill `harness/templates/phase_prompt_template.md` for this UC and run the pre-implementation checklist.
3. Wait for explicit approval of the file list and test list.
4. Before writing any product code, the tests for the UC must exist and have a recorded red run (`test-writer`, `harness/rules/testing.md`); if they do not, run `test-writer` first.
5. Implement only the UC. If the red run is a compile or import failure, first add a stub that throws `not implemented` and record the behavioural failure. Run the validation commands from `harness/rules/validation_protocol.md`.
6. Update `docs/HANDOFF.md`, `harness/context/phase_registry.md`, `harness/metrics/improvement_log.md`.
7. Draft `docs/ai-log/AI-xxx.md` and propose the commit message (see the `commit` skill). Do not commit.
