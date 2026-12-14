# HexaBlock Suite · REST API

![API CI](https://github.com/hexablock-g5-ucab/hexablock-api/actions/workflows/ci.yml/badge.svg)
![Test suites](https://img.shields.io/badge/tests-Jest%20%7C%20Supertest-blue)
![License](https://img.shields.io/badge/license-MIT-green)

NestJS, Prisma and PostgreSQL form the backend for the [HexaBlock mobile client](https://github.com/hexablock-g5-ucab/hexablock-app). The API manages accounts, progress, rankings and downloadable Sort levels.

**Development status.** Accounts work end to end: registration, log in with a JWT and `GET /me` ([UC-104](docs/specs/use-cases/UC-104-accounts.md)). Progress sync and read work end to end for the authenticated player ([UC-101](docs/specs/use-cases/UC-101-sync-progress.md)). Score submission (authenticated) and the public leaderboard work end to end ([UC-102](docs/specs/use-cases/UC-102-leaderboard.md)). The public level list and admin-only level publication work end to end ([UC-103](docs/specs/use-cases/UC-103-levels.md)). [Assessment scope](docs/specs/requirements.md)

## Getting started

Use Node.js 24, npm and Docker with Compose. From the API checkout, copy the example environment file, set the local development values, then start the service. On PowerShell:

```powershell
git clone https://github.com/hexablock-g5-ucab/hexablock-api.git
cd hexablock-api
Copy-Item .env.example .env
npm ci
docker compose up -d db
docker compose exec db pg_isready -U hexablock -d hexablock
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

On macOS or Linux use `cp .env.example .env` to copy the file. If `pg_isready` reports that PostgreSQL is starting, repeat that check until it accepts connections before running the migration command. The sample `.env` matches the local Compose database. The API reads `.env` at startup and stops if a [required variable](#deployment) is missing. The [local root route](http://localhost:3000/) redirects to the Swagger UI at `/docs`. Commit the lockfile together with any dependency change.

## Architecture and class model

Domain entities and policies have zero framework dependencies. Application code defines use cases, ports and aspects. Nest modules wire controllers, credential adapters and Prisma repositories, while interface adapters translate persistence rows and HTTP DTOs at the boundary. [Layer-boundary tests](test/architecture/layer-boundaries.spec.ts) reject outward imports and confine `@prisma/client` to `src/infrastructure/prisma/`.

![Backend layers and inward dependencies](docs/diagrams/clean-architecture.png)

**Layer colors.** Blue for frameworks and drivers, green for interface adapters, purple for application, and yellow for the domain.

[Editable source](docs/diagrams/clean-architecture.mmd)

The four-layer design covers 53 classes and 83 relationships. Yellow identifies domain classes, purple application, green interfaces and blue infrastructure.

[![Complete layered class diagram. Open the vector PDF](docs/diagrams/class-diagram-api-preview.svg)](docs/diagrams/class-diagram-api.pdf)

**[Open the complete class diagram (PDF)](docs/diagrams/class-diagram-api.pdf)** · [Interactive HTML](docs/diagrams/class-diagram-api.html) · [Model guide](docs/diagrams/README.md)

## Generic engine and HTTP contract

The mobile client owns the [generic engine and its type parameters](https://github.com/hexablock-g5-ucab/hexablock-app/blob/main/README.md#generic-engine--extensibility). This API serves `hexa-lines`, `hexa-sort` and `hexa-merge`. It keys progress and rankings by game ID, with a level filter for Sort. Sort is the assessed level catalogue. The [level envelope](schemas/level.schema.json) carries `schemaVersion`, `gameId`, `levelId`, `order`, `board` and a game-specific `spec`. See the [client extensibility guide](https://github.com/hexablock-g5-ucab/hexablock-app/blob/main/docs/EXTENSIBILITY.md) for the client and server changes needed for a new variant.

| Feature | HTTP contract |
| --- | --- |
| Accounts | `POST /auth/register`, `POST /auth/login`, `GET /me` with `Authorization: Bearer <token>` |
| Personal progress | `GET` and `PUT /progress/{gameId}` for the authenticated player |
| Scores and rankings | `POST /games/{gameId}/scores` for the authenticated player, public `GET /games/{gameId}/leaderboard` with optional `levelId` and `limit` |
| Sort level catalogue | Public `GET /games/{gameId}/levels`, admin-only `PUT /games/{gameId}/levels/{levelId}` |
| API exploration & health | Swagger UI at `/docs` ([live deployment](https://hexablock-api-production.up.railway.app/docs)), liveness probe at `GET /health` |

Progress sync keeps the best score and the union of completed levels, and merges each game's own JSON data with a per-game policy. Scores carry moves and elapsed time so each game can rank by its own strategy. A published Sort level must retain its board and spec through PostgreSQL. [Progress use case](docs/specs/use-cases/UC-101-sync-progress.md) · [Prisma model](prisma/schema.prisma)

### Follow a score from HTTP to PostgreSQL

1. `POST /games/{gameId}/scores` reaches [LeaderboardController](src/interfaces/http/leaderboard/leaderboard.controller.ts). The JWT supplies the player ID, and the route and body supply the game ID and score details.
2. [SubmitScoreUseCase](src/application/use-cases/leaderboard/submit-score.use-case.ts) records the entry through the score repository port. [PrismaScoreRepository](src/infrastructure/prisma/prisma-score.repository.ts) writes it to PostgreSQL.
3. A later `GET /games/{gameId}/leaderboard` reads the entries for the selected game and level. [BestScoreRanking](src/domain/leaderboard/best-score-ranking.ts) keeps each player's best entry. It sorts by higher score, fewer moves, shorter elapsed time, then earlier submission.

To support a new game, add its ID to [SUPPORTED_GAMES](src/domain/games/supported-games.ts). Register a ranking or progress merge policy when it needs different behavior. For downloadable levels, also register the ID as level-based and supply a matching level-spec validator.

## Design patterns, SOLID and AOP

### Design patterns

| Category | Pattern | Implementation | Role in the API |
| --- | --- | --- | --- |
| Creational | Factory / DI Registry | [withLogging](src/modules/with-logging.ts), [levelSpecValidators](src/modules/levels.module.ts), [PrismaModule](src/modules/prisma.module.ts) | Composes traced use cases, validates `gameId` registries at startup and shares one database client per process |
| Creational | Builder & Object Mother (tests) | [aLevel](test/helpers/level.builder.ts), [aScoreEntry](test/helpers/score-entry.builder.ts), [test/mothers/](test/mothers/) | Assembles valid domain envelopes and edge-case fixtures without coupling specs to constructors |
| Structural | Decorator (AOP) | [LoggingUseCase](src/application/aspects/logging.use-case.ts) | Wraps every `UseCase<I, O>` to record `started`, `succeeded` or `failed` and elapsed ms without touching business logic |
| Structural | Adapter | [PrismaProgressRepository](src/infrastructure/prisma/prisma-progress.repository.ts), [PrismaScoreRepository](src/infrastructure/prisma/prisma-score.repository.ts), [PrismaLevelRepository](src/infrastructure/prisma/prisma-level.repository.ts), [PrismaUserRepository](src/infrastructure/prisma/prisma-user.repository.ts), [BcryptPasswordHasher](src/infrastructure/security/bcrypt-password-hasher.ts), [JwtTokenService](src/infrastructure/security/jwt-token.service.ts), [NestLogAdapter](src/infrastructure/logging/nest-log.adapter.ts), [SystemClock](src/infrastructure/clock/system-clock.ts) | Adapts Prisma, bcrypt, JWT, Nest logging and the system clock to application ports |
| Behavioral | Strategy | [IRankingStrategy](src/domain/leaderboard/ranking-strategy.ts) ([BestScoreRanking](src/domain/leaderboard/best-score-ranking.ts)), [IProgressMergePolicy](src/domain/progress/progress-merge-policy.ts) ([KeepLatestDataPolicy](src/domain/progress/keep-latest-data.policy.ts)), [ILevelSpecValidator](src/domain/levels/level-spec-validator.ts) ([SortLevelSpecValidator](src/domain/levels/sort-level-spec.validator.ts)) | Selects ranking order, JSON progress merging and level-spec validation per `gameId` without conditionals in use cases |

#### Pattern excerpts

<details>
<summary>Factory and DI registry</summary>

```ts
export function withLogging<I, O>(
  useCase: UseCase<I, O>,
  name: string,
): UseCase<I, O> {
  return new LoggingUseCase(useCase, name, new NestLogAdapter());
}
```

[Source](src/modules/with-logging.ts)

</details>

<details>
<summary>Builder</summary>

```ts
export function aLevel(
  overrides: Partial<LevelDefinitionProps> = {},
): LevelDefinition {
  return LevelDefinition.create({
    gameId: 'hexa-sort',
    levelId: 'sort-001',
    schemaVersion: 1,
    version: 1,
    order: 1,
    difficulty: 'easy',
    board: { shape: 'hexagon', radius: 3 },
    spec: sortSpec(),
    ...overrides,
  });
```

[Source](test/helpers/level.builder.ts)

</details>

<details>
<summary>Object Mother</summary>

```ts
static publishedSortLevel(): LevelDefinition {
  return LevelDefinition.create({
    gameId: 'hexa-sort',
    levelId: 'sort-001',
    schemaVersion: 1,
    version: 1,
    order: 1,
    difficulty: 'easy',
    board: { shape: 'hexagon', radius: 2 },
    spec: {
```

[Source](test/mothers/level-definition.mother.ts)

</details>

<details>
<summary>Decorator</summary>

```ts
export class LoggingUseCase<I, O> implements UseCase<I, O> {
  constructor(
    private readonly inner: UseCase<I, O>,
    private readonly name: string,
    private readonly logger: LogPort,
  ) {}
```

[Source](src/application/aspects/logging.use-case.ts)

</details>

<details>
<summary>Adapter</summary>

```ts
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
```

[Source](src/infrastructure/clock/system-clock.ts)

</details>

<details>
<summary>Strategy</summary>

```ts
useFactory: () => levelSpecValidators([new SortLevelSpecValidator()]),
```

[Source](src/modules/levels.module.ts)

</details>

### SOLID principles

| Principle | Concrete code example | Verification |
| --- | --- | --- |
| **SRP** | [ProgressController](src/interfaces/http/progress/progress.controller.ts) maps HTTP DTOs while [GameProgress.mergeMonotonic](src/domain/progress/game-progress.ts) owns monotonic score and level-union merging; [ProblemDetailsFilter](src/interfaces/http/filters/problem-details.filter.ts) owns RFC 9457 error formatting | [game-progress.spec.ts](src/domain/progress/game-progress.spec.ts) and [problem-details.filter.spec.ts](src/interfaces/http/filters/problem-details.filter.spec.ts) evolve independently |
| **OCP** | [SyncProgressUseCase](src/application/use-cases/progress/sync-progress.use-case.ts), [GetLeaderboardUseCase](src/application/use-cases/leaderboard/get-leaderboard.use-case.ts) and [UpsertLevelUseCase](src/application/use-cases/levels/upsert-level.use-case.ts) dispatch to `ReadonlyMap<GameId, Strategy>` registries | Adding a variant registers a new policy/validator in its module without modifying existing use cases ([levels.module.spec.ts](src/modules/levels.module.spec.ts)) |
| **LSP** | [LoggingUseCase](src/application/aspects/logging.use-case.ts) and every business operation satisfy [UseCase<I, O>](src/application/use-cases/use-case.ts), preserving return values and rethrowing domain errors unchanged | Controllers depend only on `UseCase` tokens; [logging.use-case.spec.ts](src/application/aspects/logging.use-case.spec.ts) verifies transparent forwarding and diagnostic fault isolation |
| **ISP** | Narrow ports split capabilities by consumer: [UserRepository](src/application/ports/user-repository.port.ts), [PlayerNames](src/application/ports/player-names.port.ts), [PasswordHasher](src/application/ports/password-hasher.port.ts), [TokenService](src/application/ports/token-service.port.ts), [Clock](src/application/ports/clock.port.ts) and [LogPort](src/application/ports/log.port.ts) | `GetLeaderboardUseCase` depends on read-only `PlayerNames` rather than user credential persistence |
| **DIP** | Use cases import only `src/domain` and `src/application/ports`, receiving adapters via `Symbol` tokens in `src/modules/` | [layer-boundaries.spec.ts](test/architecture/layer-boundaries.spec.ts) scans `src/domain` and `src/application` for framework or outward imports |

```ts
// OCP + DIP: GetLevelsUseCase and UpsertLevelUseCase validate any level-based game via injected strategies.
export function validatorFor(
  validators: LevelSpecValidators,
  gameId: GameId,
): ILevelSpecValidator {
  const validator = validators.get(gameId);
  if (validator === undefined) throw new UnsupportedLevelGameError();
  return validator;
}
```

### Aspect-oriented logging (NFR-006)

The account, progress, score and level operations implement [UseCase<I, O>](src/application/use-cases/use-case.ts). Feature modules decorate them through [withLogging](src/modules/with-logging.ts).

```ts
provide: SYNC_PROGRESS_USE_CASE,
useFactory: (repo: ProgressRepository, policies: ProgressMergePolicies) =>
  withLogging(new SyncProgressUseCase(repo, policies), 'SyncProgressUseCase'),
```

[LoggingUseCase](src/application/aspects/logging.use-case.ts) records `started`, `succeeded` or `failed` and elapsed milliseconds through [LogPort](src/application/ports/log.port.ts) ([NestLogAdapter](src/infrastructure/logging/nest-log.adapter.ts)) without AOP libraries. Fixed operation names keep credentials, tokens, emails and payloads out of logs, and logger failures are swallowed so diagnostics never alter business outcomes.

## Running tests

The Jest HTTP suites replace the persistence adapters they use. For a smoke test against PostgreSQL, start the local database and apply the migrations as shown in [Getting started](#getting-started), then register a local test account and submit a score through Swagger.

```sh
npm run lint
npm test
npm run test:e2e
npm run build
```

[CI](.github/workflows/ci.yml) runs oxlint, unit tests, PostgreSQL migrations, end-to-end suites ([contract](test/api-contract.e2e-spec.ts), [auth](test/auth.e2e-spec.ts), [progress](test/progress.e2e-spec.ts), [leaderboard](test/leaderboard.e2e-spec.ts), [levels](test/levels.e2e-spec.ts), [health](test/health.e2e-spec.ts), [root](test/root.e2e-spec.ts)) and the TypeScript build. [Commitlint](.github/workflows/commitlint.yml) runs in a separate workflow.

### Testing

Good tests protect against regressions, resist refactoring, give fast feedback and stay maintainable.
Specs reach use cases and policies through a Testing API in `test/testing-api/`, with test data from Object Mothers in `test/mothers/`.
The [testing rules](harness/rules/testing.md) are the single source for humans and agents.

## Deployment

The [Dockerfile](Dockerfile) runs on [Railway](https://railway.com), with a [Neon](https://neon.com) PostgreSQL database. Set the variables in the Railway dashboard and never commit their values.

| Variable         | Required | Value                                                                             |
| ---------------- | -------- | --------------------------------------------------------------------------------- |
| `DATABASE_URL`   | Yes      | Neon **direct** connection string with `sslmode=require` and `connect_timeout=30` |
| `JWT_SECRET`     | Yes      | Random string, at least 32 characters in production                               |
| `JWT_EXPIRES_IN` | No       | Token lifetime, default `1h`                                                      |
| `PORT`           | No       | Default `3000`. Railway sets it, so leave it unset there                          |
| `NODE_ENV`       | No       | The image sets `production`                                                       |

The container checks these before migrating and the API checks them again at startup. Both stop with a message that names the variable, never its value. One way to generate a secret:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Neon direct URL

1. Create a project in the Neon console and select **Connect** on its dashboard.
2. Turn **Connection pooling** off and copy the connection string.
3. Check that the host name has no `-pooler` suffix and that the query string includes `sslmode=require` and `connect_timeout=30`.

The direct connection is required because `prisma migrate deploy` uses the same `DATABASE_URL` as the API.

Use this shape, with your own values: `postgresql://USER:PASSWORD@HOST/DB?sslmode=require&connect_timeout=30`. Neon's free tier suspends the database after a few minutes idle, and without `connect_timeout` the first request after that fails with "Can't reach database server" (a 500).

### Docker start sequence

The container runs as the non-root `node` user, in this order:

1. `node dist/infrastructure/config/check-env.js` checks the environment.
2. `prisma migrate deploy` applies the committed migrations.
3. `node dist/main` starts the API.

No pre-deploy or start command is needed. A failed check stops before the database is touched, and a failed migration stops before the API starts.

To try the image against the local Compose database, export a `JWT_SECRET` of at least 32 characters in your shell and run:

```sh
docker compose up -d db
docker build -t hexablock-api .
docker run --rm -p 3000:3000 -e JWT_SECRET -e DATABASE_URL=postgresql://hexablock:hexablock@host.docker.internal:5432/hexablock hexablock-api
```

On Linux add `--add-host=host.docker.internal:host-gateway`. Then open `http://localhost:3000/health` and the Swagger UI at `http://localhost:3000/docs`.

`GET /health` answers `200 {"status":"ok"}` without querying the database, so it shows that the process is up, not that the database is reachable.

### Railway

1. Create a project with **Deploy from GitHub repo** and pick the branch to deploy. Railway uses the Dockerfile in the repository root. Leave the start and pre-deploy commands empty.
2. Under **Variables** add `DATABASE_URL` and `JWT_SECRET`.
3. In the service settings set **Healthcheck Path** to `/health`.
4. In the service settings check that **Restart Policy** is **On Failure**, Railway's default.
5. Under **Settings > Networking** select **Generate Domain**.

These settings live in the dashboard because Railway has [deprecated config as code](https://docs.railway.com/config-as-code): new services cannot use a `railway.json` file.

### Admin account and level catalogue

Registration always creates players. Only an admin can publish levels, so one account is promoted once, by hand:

1. Register the admin account through the deployed API, like any player. The API hashes the password.
2. In the Neon SQL editor, promote it. The statement must report `UPDATE 1`:

   ```sql
   UPDATE "User" SET role = 'ADMIN' WHERE email = '<admin email>';
   ```

3. Log in again. The role travels inside the access token, so a token issued before the promotion still says `PLAYER`. A demoted admin keeps publishing until their token expires (`JWT_EXPIRES_IN`).

The canonical Sort level files live in the app repository under `app/assets/levels/sort`. To publish them, set the `HEXABLOCK_ADMIN_TOKEN` environment variable to the `accessToken` from the admin's login. With both repositories checked out side by side, run these commands from the API repository and replace `YOUR_API_DOMAIN` with the deployment's domain.

```sh
npx ts-node --transpile-only scripts/levels/publish-levels.ts https://YOUR_API_DOMAIN ../hexablock-app/app/assets/levels/sort --dry-run
npx ts-node --transpile-only scripts/levels/publish-levels.ts https://YOUR_API_DOMAIN ../hexablock-app/app/assets/levels/sort
```

The dry run only checks the files and sends nothing. The script sends one `PUT` per file and prints each level's status and `version`. It sends the token only over https, except to localhost, and never prints it. Publishing is idempotent: running it again with unchanged files keeps every version, and a changed file goes up by one version.

## AI usage

[AI_USAGE.md](AI_USAGE.md) records the tools, tasks, team review and lessons learned. [AI-012](docs/ai-log/AI-012.md) is an example of moving the logging dependency behind an application port and checking that sensitive data stays out of logs.

## Contributing

Use English Conventional Commits, branch from `develop` and send a pull request to `develop` for CI and peer review. See the [contributing guide](CONTRIBUTING.md).

## License

Released under the [MIT License](LICENSE).
