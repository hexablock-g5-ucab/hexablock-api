---
name: testing
type: rules
---

# Testing Rules

The single source of the testing rules, for humans and agents.

## Four pillars of a good test

From Khorikov, _Unit Testing Principles, Practices and Patterns_, ch. 2-4:

1. **Protection against regressions:** it fails when behaviour breaks.
2. **Resistance to refactoring:** it keeps passing while behaviour is unchanged. A test that fails after a refactoring that kept behaviour is a false positive and a defect of the test.
3. **Fast feedback:** it runs fast enough to be run all the time.
4. **Maintainability:** it is easy to read and cheap to change.

## What to test

- Test observable behaviour (the "what"), never implementation (the "how"): no test per method, no assertions on private members or on the order of internal calls.
- A use case has one public method, so its tests are its main flow, alternative flows and business rules.
- Domain objects are tested through their public behaviour.
- Domain-service tests and application-service tests go in separate suites.
- Security aspects (guards) are tested with the same architecture: clean test, Testing API and Object Mother.

## Shape of a test

- Given / When / Then, written as the `// Arrange`, `// Act` and `// Assert` comments.
- Exactly one action per test. Success and error are separate tests.
- Assert is made of `then*` calls on the Testing API.

## Names

- `describe('UC-xxx <title>')` and `it('should_<business outcome>_when_<business condition>')`, in business language that a non-programmer can read.
- A comment maps each test to its flow or rule id (`A1`, `BR-103-2`...).

## Three layers

Each layer has one responsibility:

| Layer         | Responsibility    | Form                                                                      |
| ------------- | ----------------- | ------------------------------------------------------------------------- |
| Clean test    | The specification | A spec that reads as given, when, then                                    |
| Testing API   | The scenario      | A class `XTestAPI` in `test/testing-api/`; instance methods return `this` |
| Object Mother | The data          | A class `XMother` in `test/mothers/`; static methods                      |

### Testing API

From Robert C. Martin, _Clean Architecture_, ch. 28, "The Test Boundary":

- Tests never construct use cases, policies or fakes directly. They go through `test/testing-api/<feature>.testing-api.ts`.
- `given*` methods configure the scenario, `when*` methods run the system under test and `then*` methods hold the assertions (`expect`).
- So a spec contains no `expect`, no mock and no `new`, except the `new XTestAPI()` that starts the scenario.
- `given*` and `then*` return `this`. A synchronous `when*` returns `this`; an async one returns `Promise<this>`.
- A `when*` that can fail keeps the error, and a `then*` asserts on it.
- When a constructor or signature changes, only the Testing API and the Mothers change.

A `then*` cannot be chained on a `Promise`, so await the chain first:

```ts
const api = await new XTestAPI().givenSomething().whenSomethingHappens();
api.thenTheOutcomeIsVisible();
```

### Object Mother

- It encapsulates every `new` and every literal of test data.
- It creates only aggregate roots and value objects, never an entity that lives inside an aggregate: there is a `GameProgressMother` and never a `LevelProgressMother`. Others are `LevelDefinitionMother`, `ScoreEntryMother` and `UserMother`.
- It always returns data the domain accepts, with one exception: a clearly named method may return invalid request input, such as an invalid level spec for an error test. It never returns an invalid domain object.
- Stored data and use-case input come from separate Mother methods. Never spread one object to build both.

### Example: levels

Imports are omitted; the names are illustrative where the code is not merged yet.

```ts
// test/mothers/level-definition.mother.ts
export class LevelDefinitionMother {
  /** A level as the repository already holds it. */
  static publishedSortLevel(): LevelDefinition {
    return LevelDefinition.create({
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      schemaVersion: 1,
      version: 1,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 3 },
      spec: {
        goal: { type: 'score', target: 500 },
        colors: ['red', 'blue'],
        seed: 42,
      },
    });
  }

  /** What the admin sends to publish that level with another seed. */
  static changedSortPublication(): UpsertLevelInput {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      schemaVersion: 1,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 3 },
      spec: {
        goal: { type: 'score', target: 500 },
        colors: ['red', 'blue'],
        seed: 99,
      },
    };
  }
}

// test/testing-api/levels.testing-api.ts
export class LevelsTestAPI {
  private readonly repository = new InMemoryLevelRepository();
  private publication?: UpsertLevelInput;
  private saved?: LevelDefinition;

  givenAPublishedSortLevel(): this {
    this.repository.seed(LevelDefinitionMother.publishedSortLevel());
    return this;
  }

  async whenTheAdminPublishesAChange(): Promise<this> {
    const useCase = new UpsertLevelUseCase(
      this.repository,
      new Map([['hexa-sort', new SortLevelSpecValidator()]]),
    );
    this.publication = LevelDefinitionMother.changedSortPublication();
    this.saved = await useCase.execute(this.publication);
    return this;
  }

  thenTheChangeIsStoredAsRevision(version: number): this {
    expect(this.saved).toMatchObject({ version, spec: this.publication?.spec });
    expect(this.repository.stored('hexa-sort', 'sort-001')).toBe(this.saved);
    return this;
  }
}

// upsert-level.use-case.spec.ts
describe('UC-103 Read and publish level definitions', () => {
  // BR-103-7
  it('should_publish_a_new_revision_when_the_admin_changes_a_level', async () => {
    const api = await new LevelsTestAPI()
      // Arrange
      .givenAPublishedSortLevel()
      // Act
      .whenTheAdminPublishesAChange();

    // Assert
    api.thenTheChangeIsStoredAsRevision(2);
  });
});
```

The admin role is enforced by `AdminGuard`, not by this use case: the guard has its own suite, and `test:e2e` checks that the route uses it.

## Test doubles and isolation

- Tests never connect to a database or the network. The only exception is `test:e2e` and adapter integration tests, which cover the database and HTTP only where the risk justifies it.
- Unit tests use a fixed clock and fixed seeds, never real time.
- **Repositories:** in-memory fakes, checked by their state (current practice).
- **Mocks:** for out-of-process dependencies whose call is the behaviour, such as an external API or a notifier. They live in the Testing API.
- Verify that a call did not happen with `not.toHaveBeenCalled()`, never with `toHaveBeenCalledWith(..., 0)`.
- **Mock library (proposal):** `jest-mock-extended`. It is a new dev dependency, so it is not installed until the team agrees.
- Each PR that uses mocks says in its description how they were used.

## Assertions

In order of preference:

1. **Output-based:** assert on what the action returns.
2. **State-based:** a `then*` method queries the fake through its public queries.
3. **Interaction-based:** only for out-of-process side effects that are the behaviour itself.

## Flow (TDD)

Required for new or changed use-case behaviour:

1. The `test-writer` agent writes the tests from the approved use case. It writes only under `test/` and in spec files, never product code in `src/`.
2. Run them and see them fail (red) for the expected reason: not a typo or a broken fixture. When the class under test does not exist yet, this first red is a compile or import failure.
3. In that case, the `implementer` agent first adds a stub that throws `not implemented` and runs the tests again, so the red becomes a behavioural failure.
4. The `implementer` agent writes the real implementation and makes the tests pass (green).
5. Refactor with the tests green.

**Existing behaviour:** when the behaviour already exists, break the rule by hand to see its test fail, then restore the code.

**Regressions:** every bug fix starts with a test that reproduces it.

**Mutation check:** before opening a PR, break each business rule by hand, run the tests, record in the PR how many failed, and restore the code. A rule that can be broken with no failing test is not covered.

## Out of scope

UI tests are out of scope for the API. In the app, widget tests find widgets by `Key`, never by visible text.

## Existing specs

Specs that predate these rules will be migrated to the Testing API in a follow-up PR.
