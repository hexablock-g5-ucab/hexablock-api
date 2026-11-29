# Handoff

## Current design reference

Use the [interactive model and PDF](diagrams/README.md) for UC-101. The design injects LogPort into LoggingUseCase. The current decorator constructs the Nest logger directly.


Snapshot of the real state of the repository so any teammate or agent can resume work.
Updated in the PR that closes each phase (template: `harness/templates/handoff_update_template.md`).

## Current state (2026-11-11)

- Repository bootstrapped from the team scaffold. No product code yet.
- Next phase: see `harness/context/phase_registry.md`.

## Design baseline · 2026-11-20

See the [class model](diagrams/README.md), [assessment scope](specs/requirements.md) and [AI-003](ai-log/AI-003.md). Review this documentation alongside the bootstrap PR. The next behaviour change starts with team approval of UC-101 and a PostgreSQL integration test. Commit the first migration and lockfile in the implementation work.

## Phase 01 — Auth part 1, review fixes (UC-104) · 2026-11-29

### What changed

- Blank email and display name and empty passwords are rejected; the display name is trimmed.
- The unknown-email login path moved behind `PasswordHasher.verify(plain, hash | null)`.
- Account errors extend the new `DomainError`, which carries a `kind`.
- The layer test also rejects relative imports into outer layers.

### Files touched

- `docs/specs/use-cases/UC-104-accounts.md` (draft)
- `src/domain/errors`, `src/application`, `src/interfaces/http/auth/auth.dto.ts`
- `test/architecture`, `test/helpers/fake-password-hasher.ts`

### Verification

- lint, build, `tsc --noEmit`: passed
- tests: 63 unit and 18 e2e passed, before the rebase on PR #21
- manual check: register validation over HTTP (see [AI-008](ai-log/AI-008.md))
- review: Daniel reviewed the fix summary, the red/green record and the decisions

### New tests

- Listed in [AI-008](ai-log/AI-008.md), with the red run.

### Limitations

- UC-104 is a draft; the team marks it `Approved` before PR #17 merges.
- A4 and BR-104-8 have no test until the token guard exists.

### Next recommended phase

- After PR #21 merges: rebase on `develop`, remove `KNOWN_VIOLATIONS` and its test.
- Auth part 2: bcrypt and JWT adapters (including the 72-byte limit at login), guard, controller and mapping of `DomainError` to problem+json.
