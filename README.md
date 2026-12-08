# HexaBlock Suite · REST API

![API CI](https://github.com/hexablock-g5-ucab/hexablock-api/actions/workflows/ci.yml/badge.svg)
![Test suites](https://img.shields.io/badge/tests-Jest%20%7C%20Supertest-blue)
![License](https://img.shields.io/badge/license-MIT-green)

NestJS, Prisma and PostgreSQL form the backend for the [HexaBlock mobile client](https://github.com/hexablock-g5-ucab/hexablock-app). The target API manages accounts, progress, rankings and downloadable Sort levels.

**Development status.** Accounts work end to end: registration, log in with a JWT and `GET /me` ([UC-104](docs/specs/use-cases/UC-104-accounts.md)). Progress sync and read work end to end for the authenticated player ([UC-101](docs/specs/use-cases/UC-101-sync-progress.md)). Score submission (authenticated) and the public leaderboard work end to end ([UC-102](docs/specs/use-cases/UC-102-leaderboard.md)). The public level list and admin-only level publication work end to end ([UC-103](docs/specs/use-cases/UC-103-levels.md)). [Assessment scope](docs/specs/requirements.md)

## Getting started

Use Node.js 24, npm and Docker with Compose. From the API checkout, copy the example environment file, set the local development values, then start the service. On PowerShell:

```powershell
Copy-Item .env.example .env
npm install
docker compose up -d db
npm run start:dev
```

On macOS or Linux use `cp .env.example .env` for the first step. The API reads `.env` at startup and stops if a [required variable](#deployment) is missing. The [local root route](http://localhost:3000/) redirects to the Swagger UI at `/docs`. CI and the Docker image install the exact versions in `package-lock.json` with `npm ci`, so commit the lockfile together with any dependency change.

## Architecture and class model

Application code defines use cases and repository ports. Nest modules wire controllers, credential adapters and Prisma repositories. Adapters translate persistence rows and HTTP DTOs at the boundary.

![Backend layers and inward dependencies](docs/diagrams/clean-architecture.png)

[Editable source](docs/diagrams/clean-architecture.mmd)

The four-layer design covers 47 classes and 70 relationships. Yellow identifies domain classes, purple application, green interfaces and blue infrastructure.

[![Complete layered class diagram. Open the vector PDF](docs/diagrams/class-diagram-api-preview.svg)](docs/diagrams/class-diagram-api.pdf)

**[Open the complete class diagram (PDF)](docs/diagrams/class-diagram-api.pdf)** · [Interactive HTML](docs/diagrams/class-diagram-api.html) · [Model guide](docs/diagrams/README.md)

Download the HTML from GitHub and open it locally to search classes, inspect members and follow relationships. The first PDF page contains the whole model; the following pages index relationships by source class.

## Generic engine and HTTP contract

The [client engine](https://github.com/hexablock-g5-ucab/hexablock-app) owns game rules. The server keys progress and rankings by game ID, with an optional level filter for Sort. A [level envelope](schemas/level.schema.json) carries schemaVersion, gameId, levelId, order, board and game-specific spec. The existing schema also recognizes historical Fit definitions. Sort is the assessed level catalogue.

| Planned feature | HTTP contract |
| --- | --- |
| Accounts (implemented) | POST /auth/register, POST /auth/login, GET /me with `Authorization: Bearer <token>` |
| Personal progress (implemented) | GET and PUT /progress/{gameId} for the authenticated player |
| Scores and rankings (implemented) | POST /games/{gameId}/scores for the authenticated player, public GET /games/{gameId}/leaderboard with optional levelId and limit |
| Sort level catalogue (implemented) | Public GET /games/{gameId}/levels, admin-only PUT /games/{gameId}/levels/{levelId} |
| API exploration | Swagger UI at /docs |

Progress sync keeps the best score and the union of completed levels, and merges each game's own JSON data with a per-game policy. Scores carry moves and elapsed time so each game can rank by its own strategy. A published Sort level must retain its board and spec through PostgreSQL. [Progress use case](docs/specs/use-cases/UC-101-sync-progress.md) · [Prisma model](prisma/schema.prisma)

## Design patterns, SOLID and AOP

The [UseCase contract](src/application/use-cases/use-case.ts) and [logging decorator](src/application/aspects/logging.use-case.ts) exist. The decorator times its wrapped use case and propagates results and exceptions. Connecting it to game operations and moving its Nest logger behind a port remain implementation work.

The model separates HTTP mapping from progress merging (SRP), registers level validators by game ID (OCP), preserves use-case behaviour through logging (LSP), splits repository ports by feature (ISP) and injects them into use cases (DIP). Add a code example and test for each principle as the corresponding feature lands.

When composing a traced use case, pass its operation, fixed name and a `NestLogAdapter` to `LoggingUseCase`. The port records operation, outcome and elapsed milliseconds.

## Running tests

```sh
npm run lint
npm test
npm run test:e2e
npm run build
```

[CI](.github/workflows/ci.yml) starts PostgreSQL. The starter HTTP test calls the root route. Database-backed tests should cover repeated progress updates, isolation by user and game, authorization for level updates and level publication.

### Testing

Good tests protect against regressions, resist refactoring, give fast feedback and stay maintainable.
Specs reach use cases and policies through a Testing API in `test/testing-api/`, with test data from Object Mothers in `test/mothers/`.
The [testing rules](harness/rules/testing.md) are the single source for humans and agents.

## Deployment

The [Dockerfile](Dockerfile) runs on [Railway](https://railway.com), with a [Neon](https://neon.com) PostgreSQL database. Set the variables in the Railway dashboard and never commit their values.

| Variable         | Required | Value                                                    |
| ---------------- | -------- | -------------------------------------------------------- |
| `DATABASE_URL`   | Yes      | Neon **direct** connection string with `sslmode=require` |
| `JWT_SECRET`     | Yes      | Random string, at least 32 characters in production      |
| `JWT_EXPIRES_IN` | No       | Token lifetime, default `1h`                             |
| `PORT`           | No       | Default `3000`. Railway sets it, so leave it unset there |
| `NODE_ENV`       | No       | The image sets `production`                              |

The container checks these before migrating and the API checks them again at startup. Both stop with a message that names the variable, never its value. One way to generate a secret:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Neon direct URL

1. Create a project in the Neon console and select **Connect** on its dashboard.
2. Turn **Connection pooling** off and copy the connection string.
3. Check that the host name has no `-pooler` suffix and that the query string includes `sslmode=require`.

The direct connection is required because `prisma migrate deploy` uses the same `DATABASE_URL` as the API.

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

The Sort levels live in the app repository (`assets/levels/sort`), their only source. To publish them, copy the `accessToken` from the admin's login into `HEXABLOCK_ADMIN_TOKEN` and run, from this repository:

```sh
npx ts-node --transpile-only scripts/levels/publish-levels.ts https://<api domain> ../hexablock-app/assets/levels/sort --dry-run
npx ts-node --transpile-only scripts/levels/publish-levels.ts https://<api domain> ../hexablock-app/assets/levels/sort
```

The dry run only checks the files and sends nothing. The script sends one `PUT` per file and prints each level's status and `version`. It sends the token only over https, except to localhost, and never prints it. Publishing is idempotent: running it again with unchanged files keeps every version, and a changed file goes up by one version.

## AI usage, contributing and license

Record assistance in [AI_USAGE.md](AI_USAGE.md). Follow [CONTRIBUTING.md](CONTRIBUTING.md) for English Conventional Commits and the PR workflow. [MIT license](LICENSE).
