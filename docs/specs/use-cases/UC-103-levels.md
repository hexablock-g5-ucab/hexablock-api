# UC-103 — Read and publish level definitions

| Field               | Value                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary actor       | Admin (publish); any client app (read)                                                                                                                         |
| Goal                | Clients load the published levels of a level-based game in their intended order, and an admin can publish or update a level without breaking the shared format |
| Status              | Approved                                                                                                                                                       |
| Linked requirements | FR-018, FR-020                                                                                                                                                 |
| Entities            | LevelDefinition, ILevelSpecValidator, SortLevelSpecValidator, LevelRepository                                                                                  |

## Preconditions

- Read: none. `GET /games/{gameId}/levels` is public.
- Publish: the request carries a valid JWT of a user with the admin role. `AdminGuard` enforces this after `JwtAuthGuard`. The role is a claim of the token, signed at login: an account promoted to admin logs in again.

## Main success scenario — read

1. Client sends `GET /games/{gameId}/levels`.
2. System checks that the gameId accepts levels (BR-103-1).
3. System returns the published levels of that gameId, ordered by `order`, then by `levelId` (BR-103-6).

## Main success scenario — publish

1. Admin sends `PUT /games/{gameId}/levels/{levelId}` with `schemaVersion`, `order`, optional `difficulty`, `board` and `spec`. The body may repeat `gameId` and `levelId`; it may also carry `version`, which is ignored.
2. System checks that `gameId` and `levelId` in the body, if present, match the path.
3. System checks that the gameId accepts levels (BR-103-1), that `schemaVersion` is 1 (BR-103-3), that the board is valid (BR-103-4) and that the spec is valid for the gameId (BR-103-2).
4. System stores the level with its board and spec in one operation (BR-103-5), with the version given by BR-103-7.
5. System returns 200 with the stored level, including its `version`, whether the level was created or updated.

## Alternative flows

- **A1 (read step 2, publish step 3):** the gameId is unknown or has no registered `ILevelSpecValidator` → 400 problem+json, nothing stored.
- **A2 (publish steps 2–3):** the body is invalid (envelope ids differ from the path, `schemaVersion` is not 1, bad board) or the spec breaks the gameId's rules → 400 problem+json, nothing stored. The detail names the field and never echoes the input.
- **A3 (publish precondition):** missing or expired JWT → 401 problem+json.
- **A4 (publish precondition):** the authenticated user is not an admin → 403 problem+json. The role is checked before the body, so a player gets 403 even with an invalid body.
- **A5 (read step 3):** the game has no published levels → 200 with an empty list.
- **A6 (publish step 4):** the level already exists with identical content → nothing is written; 200 with the stored level and its unchanged version.

## Postconditions

- Success (publish): exactly one level is stored under `(gameId, levelId)`, with its board and spec together, and its version follows BR-103-7.
- Failure: stored levels unchanged.

## Business rules

- **BR-103-1:** only a gameId with a registered `ILevelSpecValidator` accepts levels. Today that is `hexa-sort` (`SortLevelSpecValidator`). `hexa-lines` and `hexa-merge` are rejected on read and on publish.
- **BR-103-2:** the spec is validated by the gameId's validator. For Hexa Sort, `goal` is exactly one of `{type: "score", target: integer >= 1}` or `{type: "colors", required: {color: integer >= 1, ...}}` with at least one color and no other properties; `colors` lists at least 2 colors, each once, all from the engine's tile colors (`red`, `blue`, `green`, `yellow`, `purple`); every color in `goal.required` is listed in `colors`; `seed` is a safe integer (absolute value at most 2^53 - 1). A level without a goal, or with both forms, is rejected.
- **BR-103-3:** `schemaVersion` (the wire format) must be 1. It is separate from `version` (the content revision).
- **BR-103-4:** the board is either `{shape: "hexagon", radius: integer >= 1}` or `{shape: "custom", cells: [[q, r], ...]}` with at least one integer pair.
- **BR-103-5:** board and spec are stored together, in one operation, under `(gameId, levelId)`.
- **BR-103-6:** listing order is `order` ascending, then `levelId` ascending (code-unit order). Two levels may share an `order`.
- **BR-103-7:** `version` is managed by the server: 1 when the level is created; on a republish it goes up by 1 only when the content (`schemaVersion`, `order`, `difficulty`, `board`, `spec`) changed, and is unchanged otherwise, so republishing is idempotent. `order` is at most 2147483647, the largest value of its column. Object key order in `board` and `spec` does not count as a change; array order does. An omitted `difficulty` means none, so a republish without it clears a stored difficulty.
- **BR-103-8:** every query filters by gameId (statement 3.6): a level of another game is never read or overwritten, even when it has the same `levelId`.
- **BR-103-9:** the full envelope (`gameId`, `levelId`, `schemaVersion`, `version`, `order`, `difficulty`, `board`, `spec`) survives a publish/read round trip, so a level read back can be sent unchanged. A level without difficulty is read without the `difficulty` field, never with `null`.

The shared format is `schemas/level.schema.json`.

## Open questions

- `levelId` format: the schema requires `^sort-[0-9]{3}$`, but no layer checks it yet. Decide whether the controller PR validates it with a pipe or the validator owns a per-game pattern (a model change).
- Resolved (levels wiring, AI-022): a colors goal only requires colors listed in `colors`, `colors` is unique and limited to the engine's tile colors, and `seed` is a safe integer (BR-103-2). `schemas/level.schema.json` is unchanged; adding `uniqueItems` and the tile color `enum` to it is a follow-up in both repositories. The subset rule cannot be written in JSON Schema.
- Should `board.radius` and the number of `board.cells` have an upper bound?
- Concurrent publishes of the same level can both write the same next version, and the last write wins. Decided in [AI-018](../../ai-log/AI-018.md): accepted, because publishing is admin-only. If more than one admin publishes, the path is an atomic update that locks the row, as in UC-101.
- Resolved (levels wiring, AI-022): the contract e2e body carries `colors` and `seed`; the tests that need an admin token moved to `test/levels.e2e-spec.ts`.
