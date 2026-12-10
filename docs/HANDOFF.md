# Handoff

## Current design reference

Use the [interactive model and PDF](diagrams/README.md) for UC-101. `LoggingUseCase` receives a `LogPort` through its constructor, and `withLogging` in `src/modules/with-logging.ts` builds it with a `NestLogAdapter`.

Snapshot of the real state of the repository so any teammate or agent can resume work.
Updated in the PR that closes each phase (template: `harness/templates/handoff_update_template.md`).

## Current state (2026-11-11)

- Repository bootstrapped from the team scaffold. No product code yet.
- Next phase: see `harness/context/phase_registry.md`.

## Design baseline · 2026-11-20

See the [class model](diagrams/README.md), [assessment scope](specs/requirements.md) and [AI-003](ai-log/AI-003.md). Review this documentation alongside the bootstrap PR. The next behaviour change starts with team approval of UC-101 and a PostgreSQL integration test. Commit the first migration and lockfile in the implementation work.

Leaderboard part 2 (UC-102) · 2026-11-29: `PrismaScoreRepository` and `SystemClock` are added but not wired, so `LeaderboardController` still answers 501. Records, follow-ups and the next phase are in [AI-017](ai-log/AI-017.md).

Levels part 2 (UC-103) · 2026-11-29: `PrismaLevelRepository` is added but not wired, so `LevelsController` still answers 501. Records, follow-ups and the next phase are in [AI-018](ai-log/AI-018.md).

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

## Phase 02 — Auth part 2: adapters, guard and wiring (UC-104) · 2026-11-29

### What changed

- `POST /auth/register`, `POST /auth/login` and `GET /me` work end to end instead of answering 501.
- bcrypt (cost 12) with a dummy hash prepared at startup: an unknown email, a wrong password and an over-long password each cost one comparison.
- JWT (HS256, pinned on verify) through `TokenService.sign` and the new `verify`; `JwtAuthGuard` uses the port, as drawn in the [class model](diagrams/README.md) ([interactive HTML](diagrams/class-diagram-api.html), [PDF](diagrams/class-diagram-api.pdf)).
- `PrismaUserRepository` maps rows field by field and turns `P2002` into `EmailAlreadyRegisteredError` (409).
- `ProblemDetailsFilter` maps `DomainError` kinds to 400, 409, 401 and 404, and adds `WWW-Authenticate: Bearer` to every 401.
- The login DTO rejects passwords over 72 UTF-8 bytes (UC-104 open question 1, resolved).

### Files touched

- `src/infrastructure/security`, `src/infrastructure/prisma`, `src/modules`
- `src/interfaces/http/auth`, `src/interfaces/http/filters`
- `src/application/ports/token-service.port.ts`, `src/application/ports/password-hasher.port.ts`, `src/application/use-cases/auth/auth-use-case.tokens.ts`
- `test/auth.e2e-spec.ts`, `test/helpers`, `test/jest-e2e.json`, `test/api-contract.e2e-spec.ts`, `test/architecture`
- `docs/specs/use-cases/UC-104-accounts.md`, `README.md`

### Verification

- lint, build, `tsc --noEmit`: passed
- tests: 126 unit and 29 e2e passed; red runs and mutation check in [AI-015](ai-log/AI-015.md)
- manual check: built app with Docker PostgreSQL; login medians 225.6 ms (unknown email), 225.9 ms (wrong password), 233.4 ms (correct)

### New tests

- Listed in [AI-015](ai-log/AI-015.md).

### Limitations

- UC-104 is still a draft; the team marks it `Approved` before merge.
- No automated test of the database unique index under concurrent registration, pending the professor's answer on integration tests.
- `npm run start:dev` needs `JWT_SECRET` in the shell until PR #23 loads `.env`.
- `passport`, `passport-jwt` and `@nestjs/passport` are installed and unused.

### Next recommended phase

- After PR #21 merges: rebase, pass `NestLogAdapter` to `withLogging` in `auth.module.ts`, and remove `KNOWN_VIOLATIONS`.
- After PR #23 merges: replace `readJwtConfig` with `loadEnv`.
- Protect the progress and score routes with the exported `JwtAuthGuard`.

## Phase 03 — Progress part 2: Prisma adapter (UC-101) · 2026-11-29

### What changed

- `PrismaProgressRepository` implements the progress port. `find` reads the game row and its levels, filtered by player and gameId.
- `update` runs in one interactive transaction:
  - it inserts an empty row if none exists (`ON CONFLICT DO NOTHING`);
  - it locks the row with `SELECT … FOR UPDATE`;
  - it applies the change and writes the game row and only the changed levels.
- Overlapping syncs of the same player and game run one after another (BR-101-5).
- Stored `data` that is not a JSON object makes the read fail.

### Files touched

- `src/infrastructure/prisma/prisma-progress.repository.ts` and its spec
- `test/helpers/stub-progress-prisma.ts`
- `scripts/manual/progress-interleaving.ts`

### Verification

- lint, build, `tsc --noEmit`: passed
- tests: 74 unit and 18 e2e passed; red runs and mutation check in [AI-016](ai-log/AI-016.md)
- manual check: the interleaving script against docker PostgreSQL (schema `progress_manual`) passed 9 of 9; its `--naive` mode lost `data` in both scenarios

### New tests

- Listed in [AI-016](ai-log/AI-016.md).

### Limitations

- No automated database test of overlapping syncs, pending the professor's answer on integration tests.
- The adapter is not wired: `ProgressController` still answers 501.

### Next recommended phase

- After PRs #18 and #24 merge: wire `ProgressController` and the progress module with `JwtAuthGuard`, and bind `PROGRESS_REPOSITORY` to `PrismaProgressRepository` through a factory that receives `PrismaService`.
- If the professor accepts integration tests: turn the manual script into a `test:integration` suite.

## Phase 06 — Progress part 3: wiring (UC-101) · 2026-12-01

### What changed

- `GET` and `PUT /progress/{gameId}` work end to end behind `JwtAuthGuard` instead of answering 501. The player comes from the token; the gameId goes through `GameIdPipe`.
- `ProgressModule` binds `PROGRESS_REPOSITORY` to `PrismaProgressRepository` on `PrismaService`, registers `KeepLatestDataPolicy` for each supported game and wraps both use cases with the shared `withLogging`.
- The progress response no longer has `updatedAt` (D1), and scores above 2147483647 are a 400 (D2).
- `AuthModule` reads the JWT settings with `loadEnv`; `jwt.config.ts` and its spec are deleted.
- Each Swagger problem response shows an example with its own status.

### Files touched

- `src/modules`, `src/interfaces/http/progress`, `src/interfaces/http/filters/api-problem-responses.decorator.ts`
- `src/application/use-cases/progress/progress-use-case.tokens.ts`, `src/infrastructure/security`, `src/infrastructure/config/env.spec.ts`
- `test/progress.e2e-spec.ts`, `test/api-contract.e2e-spec.ts`, `test/helpers/e2e-env.ts`, `test/testing-api`, `test/mothers`
- `README.md`

### Verification

- lint, build, `tsc --noEmit`: passed
- tests: 365 unit and 51 e2e passed; red runs and mutation check in [AI-020](ai-log/AI-020.md)
- manual check: built app against the compose PostgreSQL (schema `progress_wiring_manual`), see [AI-020](ai-log/AI-020.md)

### New tests

- Listed in [AI-020](ai-log/AI-020.md).

### Limitations

- No automated test runs the progress routes against PostgreSQL, pending the professor's answer on integration tests.
- The app team must drop `updatedAt` from its progress model.

### Next recommended phase

- Wire the leaderboard and levels routes, with `AdminGuard` after `JwtAuthGuard` on level publication.

## Phase 07 — Leaderboard part 3: wiring (UC-102) · 2026-12-02

### What changed

- `POST /games/{gameId}/scores` works end to end behind `JwtAuthGuard` and `GET /games/{gameId}/leaderboard` is public, instead of both answering 501. The player comes from the token; the gameId goes through `GameIdPipe`.
- `LeaderboardModule` binds `SCORE_REPOSITORY` to `PrismaScoreRepository` and the new `PLAYER_NAMES` port to `PrismaPlayerNames`, both on `PrismaService`; `CLOCK` to `SystemClock`; `BestScoreRanking` for each supported game; and wraps both use cases with `withLogging`.
- A `limit` outside 1–100 (default 50) is a 400 `InvalidLeaderboardLimitError` instead of a 500 `RangeError` (BR-102-9). A `levelId` for Lines or Merge is a 400 `GameWithoutLevelsError` on submit and on read (BR-102-10).
- The submit response no longer has `id` (D3); `score`, `moves` and `elapsedMs` above 2147483647 are a 400 (D6).
- UC-102 resolves its open questions except whether an unpublished `levelId` is rejected.

### Files touched

- `src/modules/leaderboard.module.ts`, `src/interfaces/http/leaderboard`, `src/interfaces/http/filters/api-problem-responses.decorator.ts`
- `src/application/use-cases/leaderboard`, `src/application/ports/player-names.port.ts`, `src/application/errors`, `src/domain/games/supported-games.ts`
- `src/infrastructure/prisma/prisma-player-names.ts` and its spec
- `test/leaderboard.e2e-spec.ts`, `test/api-contract.e2e-spec.ts`, `test/testing-api`, `test/mothers/score-entry.mother.ts`, `test/helpers`
- `docs/specs/use-cases/UC-102-leaderboard.md`, `README.md`

### Verification

- lint, build, `tsc --noEmit`: passed
- tests: 394 unit and 80 e2e passed; red runs and the mutation check (37 of 37 killed) in [AI-021](ai-log/AI-021.md)
- manual check: built app against the compose PostgreSQL (schema `leaderboard_wiring_manual`), 27 of 27 HTTP checks, see [AI-021](ai-log/AI-021.md)

### New tests

- Listed in [AI-021](ai-log/AI-021.md).

### Limitations

- No automated test runs the leaderboard routes against PostgreSQL, pending the professor's answer on integration tests.
- The app team must drop `id` from its score submission model.
- The class diagram does not show `PlayerNames`, `PrismaPlayerNames`, the two new errors, `LEVEL_BASED_GAMES` or `hasLevels` yet; Sebastián adds them.

### Next recommended phase

- Wire the levels routes, with `AdminGuard` after `JwtAuthGuard` on level publication.

## Phase 08 — Levels part 3: wiring (UC-103) · 2026-12-02

### What changed

- `GET /games/{gameId}/levels` is public and `PUT /games/{gameId}/levels/{levelId}` works for admins only, behind `JwtAuthGuard` and the new `AdminGuard` (403 for a player), instead of both answering 501.
- `LevelsModule` binds `LEVEL_REPOSITORY` to `PrismaLevelRepository` on `PrismaService`, registers the Sort spec validator through `levelSpecValidators`, which refuses to start unless the validators match `hasLevels`, and wraps both use cases with `withLogging`.
- The four level errors are `invalid_input` domain errors: Lines, Merge, `schemaVersion` 2, a bad board or spec are a 400 instead of a 500.
- Sort `colors` are tile colours listed once, a colours goal only requires listed colours, `seed` is a safe integer and `order` is at most 2147483647.
- PUT answers 200 on create and update and is idempotent (D3). A level without difficulty is read without the field.
- `scripts/levels/publish-levels.ts` publishes level files through the API with an admin token; the README documents the one-off SQL promotion of the first admin (D1, D2).

### Files touched

- `src/modules/levels.module.ts`, `src/interfaces/http/levels`, `src/interfaces/http/auth/admin.guard.ts`, `src/interfaces/http/filters/api-problem-responses.decorator.ts`
- `src/domain/levels`, `src/application/errors`, `src/application/use-cases/levels/level-use-case.tokens.ts`
- `scripts/levels/publish-levels.ts`
- `test/levels.e2e-spec.ts`, `test/api-contract.e2e-spec.ts`, `test/testing-api`, `test/mothers`, `test/helpers/fake-level-spec-validator.ts`
- `docs/specs/use-cases/UC-103-levels.md`, `README.md`

### Verification

- lint, build, `tsc --noEmit`: passed
- tests: 428 unit and 101 e2e passed; red runs and the mutation check (30 of 30 killed) in [AI-022](ai-log/AI-022.md)
- manual check: built app against the compose PostgreSQL (schema `levels_wiring_manual`), 24 of 24 checks, including `publish-levels.ts` on the app's 10 Sort levels, see [AI-022](ai-log/AI-022.md)

### New tests

- Listed in [AI-022](ai-log/AI-022.md).

### Limitations

- No automated test runs the level routes against PostgreSQL, pending the professor's answer on integration tests.
- The role is a token claim: a promoted admin logs in again, and a demoted admin keeps publishing until the token expires.
- The shared `level.schema.json` does not yet say that colours are unique tile colours; the change goes to both repositories together.
- The class diagram does not show `SORT_TILE_COLORS`, `levelSpecValidators`, the level tokens or the level errors as `DomainError` yet; Sebastián adds them.

### Next recommended phase

- Production: register the admin, promote it in Neon, log in again and run `publish-levels.ts` (README, "Admin account and level catalogue").
- The two-repository schema follow-up, and the Testing API migration of the older level specs with the `UC-103` prefix.
