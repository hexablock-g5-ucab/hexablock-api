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

## Shape of a test

- Given / When / Then, written as the `// Arrange`, `// Act` and `// Assert` comments.
- Exactly one action per test. Success and error are separate tests.
- Expectations only in Assert.

## Names

- `describe('UC-xxx <title>')` and `it('should_<business outcome>_when_<business condition>')`, in business language that a non-programmer can read.
- A comment maps each test to its flow or rule id (`A1`, `BR-103-2`...).

## Testing API

From Robert C. Martin, _Clean Architecture_, ch. 28, "The Test Boundary":

- Tests never construct use cases, policies or fakes directly. They go through `test/testing-api/<feature>.testing-api.ts`.
- It is a fluent builder: `given*` and `with*` methods return the builder, and a `when*` method runs the action and returns the outcome.
- Test data comes from Object Mothers or builders in the same folder.
- When a constructor or signature changes, only the Testing API changes.

Example for levels (imports omitted; the names are illustrative where the code is not merged yet):

```ts
// test/testing-api/levels.testing-api.ts
export function givenAdmin(): LevelsScenario {
  return new LevelsScenario();
}

class LevelsScenario {
  private readonly repository = new InMemoryLevelRepository();
  private levelId = 'sort-001';

  withPublishedLevel(levelId: string): this {
    this.levelId = levelId;
    this.repository.seed(aSortLevel({ levelId, version: 1 }));
    return this;
  }

  whenPublishing(spec: LevelSpec): Promise<LevelDefinition> {
    const useCase = new UpsertLevelUseCase(this.repository, sortValidators());
    return useCase.execute({
      ...aSortLevel({ levelId: this.levelId }),
      spec,
    });
  }
}

// upsert-level.use-case.spec.ts
describe('UC-103 Read and publish level definitions', () => {
  // BR-103-7
  it('should_publish_a_new_revision_when_the_admin_changes_a_level', async () => {
    // Arrange
    const admin = givenAdmin().withPublishedLevel('sort-001');
    const changedSpec = aSortSpec({ seed: 99 });

    // Act
    const saved = await admin.whenPublishing(changedSpec);

    // Assert
    expect(saved).toMatchObject({ version: 2, spec: changedSpec });
  });
});
```

`givenAdmin()` names the actor. The admin role itself is enforced by `AdminGuard`, so it is checked by `test:e2e`.

## Speed and isolation

- Unit tests use in-memory fakes for every port, a fixed clock and fixed seeds: no database, network or real time.
- Database and HTTP are covered only by `test:e2e` and adapter integration tests, and only where the risk justifies it.

## Assertions

In order of preference:

1. **Output-based:** assert on what the action returns.
2. **State-based:** query the fake through its public queries, exposed by the Testing API.
3. **Interaction-based:** only for out-of-process side effects that are the behaviour itself.

## Flow (TDD, recommended)

1. The `test-writer` agent writes the tests from the approved use case.
2. Run them and see them fail (red) for the expected reason: missing behaviour, not a typo or a broken fixture.
3. The `implementer` agent makes them pass (green).
4. Refactor with the tests green.

**Regressions:** every bug fix starts with a test that reproduces it.

**Mutation check:** before opening a PR, break each business rule by hand, run the tests, record in the PR how many failed, and restore the code. A rule that can be broken with no failing test is not covered.

## Out of scope

UI tests are out of scope for the API. In the app, widget tests find widgets by `Key`, never by visible text.

## Existing specs

Specs that predate these rules will be migrated to the Testing API in a follow-up PR.
