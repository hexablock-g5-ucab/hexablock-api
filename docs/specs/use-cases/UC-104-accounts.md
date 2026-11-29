# UC-104 — Register, log in and read the player profile

| Field               | Value                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------- |
| Primary actor       | Player (through the client app)                                                       |
| Goal                | A player has an account, and the server knows who they are on every protected request |
| Status              | Approved                                                                              |
| Linked requirements | FR-015, FR-020                                                                        |
| Entities            | User, Role, UserRepository, PasswordHasher, TokenService                              |

## Preconditions

- Register and log in: none. Both routes are public.
- Read profile: the request carries a valid access token.

## Main success scenario — register

1. Client sends `POST /auth/register` with `email`, `password` and `displayName`.
2. System validates the input (see the validation contract) and normalises the email and the display name.
3. System checks that no account uses the email (BR-104-1).
4. System creates a player account, storing only a hash of the password (BR-104-2, BR-104-3).
5. System returns 201 with the profile (BR-104-7).

## Main success scenario — log in

1. Client sends `POST /auth/login` with `email` and `password`.
2. System validates the input and normalises the email.
3. System checks the password against the account of that email (BR-104-4).
4. System returns 200 with an access token that identifies the account and its role.

## Main success scenario — read profile

1. Client sends `GET /me` with its access token.
2. System takes the identity from the verified token (BR-104-8).
3. System returns 200 with the profile (BR-104-7).

## Alternative flows

- **A1 (register step 2, log in step 2):** the input is invalid or blank → 400 problem+json, no account created, no token issued.
- **A2 (register step 3):** the email is already registered, also when another registration for it is running at the same time → 409 problem+json, no second account.
- **A3 (log in step 3):** the email is unknown or the password is wrong → 401 problem+json with `WWW-Authenticate: Bearer`, the same response in both cases.
- **A4 (read profile precondition):** missing, malformed or expired token, or one not signed by the server → 401 problem+json with `WWW-Authenticate: Bearer`.
- **A5 (read profile step 3):** the token is valid but its account no longer exists → 401 problem+json with `WWW-Authenticate: Bearer`, so the client logs in again.

## Postconditions

- Success: after registration exactly one account exists for the email, with the player role. Logging in and reading the profile change nothing.
- Failure: stored accounts unchanged.

## Business rules

- **BR-104-1:** the email is trimmed and lower-cased before it is stored or looked up, and is unique, also under concurrent registration.
- **BR-104-2:** registration always creates a player. A role is never read from client input.
- **BR-104-3:** only a hash of the password is stored. Neither the password nor its hash is ever returned.
- **BR-104-4:** an unknown email and a wrong password cannot be told apart: same error, and exactly one password verification in each case.
- **BR-104-5:** the display name is trimmed. A blank display name is rejected.
- **BR-104-6:** a blank email or an empty password is rejected. A password is never trimmed or altered, so one made only of spaces is not empty.
- **BR-104-7:** a profile contains only `id`, `email`, `displayName` and `role`.
- **BR-104-8:** on protected routes the account is identified by the verified token, never by the request body.

## Validation contract

The HTTP boundary checks format and length. The application rules hold for any caller, with or without HTTP.

| Field                  | HTTP boundary (400)                                                            | Application rule                |
| ---------------------- | ------------------------------------------------------------------------------ | ------------------------------- |
| Register `email`       | Email format, at most 254 characters. Surrounding spaces fail the format check | Trimmed, lower-cased, not blank |
| Register `password`    | String, at least 8 characters, at most 72 bytes in UTF-8                       | Not empty, unchanged            |
| Register `displayName` | Trimmed first, then not empty and at most 50 characters                        | Trimmed, not blank              |
| Log in `email`         | Email format                                                                   | Trimmed, lower-cased, not blank |
| Log in `password`      | Not empty, at most 72 bytes in UTF-8                                           | Not empty, unchanged            |
| Any other body field   | Rejected                                                                       | Ignored                         |

Errors are `application/problem+json`, never echo the submitted value, and fall in these categories: invalid input (400), unauthenticated (401), conflict (409). `ProblemDetailsFilter` maps each `DomainError` kind to its status, and every 401 carries `WWW-Authenticate: Bearer` (RFC 9110).

## Resolved questions

- **72-byte limit at log in (auth part 2):** bcrypt reads only the first 72 bytes, so it would accept a correct 72-byte password followed by extra characters. The log in DTO rejects a password over 72 bytes with 400, which reveals nothing about accounts because no stored password is longer. The bcrypt adapter also never matches such a password and still does one comparison (BR-104-4), and refuses to hash one, for callers that do not go through HTTP.

## Open questions

- A display name made of invisible characters (for example U+200B), or containing control characters or newlines, is accepted and would look blank or broken on the leaderboard.
- Registration answers 409 for a taken email, so it reveals which emails have an account. BR-104-4 protects log in only.
