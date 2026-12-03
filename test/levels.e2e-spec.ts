import { LevelDefinitionMother } from './mothers/level-definition.mother';
import { LevelsHttpTestAPI } from './testing-api/levels-http.testing-api';

const UNKNOWN_GAME = 'gameId must be one of: hexa-lines, hexa-sort, hexa-merge';
const NO_LEVELS = 'This game does not support level definitions.';

describe('UC-103 Read and publish level definitions (e2e)', () => {
  let api: LevelsHttpTestAPI;

  beforeEach(async () => {
    api = await new LevelsHttpTestAPI().start();
  });

  afterEach(async () => {
    await api.stop();
  });

  describe('GET /games/:gameId/levels', () => {
    // Read main flow, steps 1-3, BR-103-6: public, ordered by order then levelId
    it('should_answer_200_with_the_levels_in_order_when_someone_reads_without_a_token', async () => {
      // Arrange
      api.givenSortLevelsStoredOutOfOrder();

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheLevelsAre(LevelDefinitionMother.sortLevelsInOrderResponse());
    });

    // A5
    it('should_answer_200_with_an_empty_list_when_the_game_has_no_published_levels', async () => {
      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheLevelsAre([]);
    });

    // BR-103-8: a level of another game is never read
    it('should_not_list_a_level_of_another_game_when_someone_reads', async () => {
      // Arrange
      api.givenALevelOfAnotherGameUnderASortId();

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheLevelsAre([]);
    });

    // A1, BR-103-1: was a 500 before the level errors became domain errors
    it.each(['hexa-lines', 'hexa-merge'])(
      'should_reject_with_400_when_someone_reads_the_levels_of_%s',
      async (gameId) => {
        // Act
        await api.whenSomeoneReads(gameId);

        // Assert
        api.thenTheRequestIsRejected(400, NO_LEVELS);
      },
    );

    // A1
    it('should_reject_with_400_when_the_game_is_unknown', async () => {
      // Act
      await api.whenSomeoneReads('hexa-fit');

      // Assert
      api.thenTheRequestIsRejected(400, UNKNOWN_GAME);
    });
  });

  describe('PUT /games/:gameId/levels/:levelId', () => {
    // Publish main flow, steps 1-5, D3: the app's sort-001.json, unchanged
    it('should_answer_200_with_version_1_when_the_admin_publishes_a_new_level', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );

      // Assert
      api.thenTheStoredLevelIs(LevelDefinitionMother.sortScoreGoalResponse(1));
    });

    // BR-103-2: the app's sort-010.json, a colours goal
    it('should_answer_200_with_the_colors_goal_when_the_admin_publishes_a_colors_level', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-010',
        LevelDefinitionMother.sortColorsGoalRequest(),
      );

      // Assert
      api.thenTheStoredLevelIs(LevelDefinitionMother.sortColorsGoalResponse(1));
    });

    // A6, BR-103-7, BR-103-9, D3: idempotent, a read-back can be sent unchanged
    it('should_keep_the_version_and_write_nothing_when_the_admin_sends_back_the_level_it_read', async () => {
      // Arrange
      await api.givenALoggedInAdmin();
      await api.givenTheAdminPublished(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );
      await api.givenTheAdminReadTheLevelsOf('hexa-sort');

      // Act
      await api.whenTheAdminSendsBackTheLevelItRead();

      // Assert
      api
        .thenTheStoredLevelIs(LevelDefinitionMother.sortScoreGoalResponse(1))
        .thenTheLevelWasWrittenOnce();
    });

    // BR-103-7, D3: an update also answers 200
    it('should_answer_200_with_the_next_version_when_the_admin_changes_a_level', async () => {
      // Arrange
      await api.givenALoggedInAdmin();
      await api.givenTheAdminPublished(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.changedSortScoreGoalRequest(),
      );

      // Assert
      api.thenTheStoredLevelIs(
        LevelDefinitionMother.changedSortScoreGoalResponse(2),
      );
    });

    // A3
    it('should_reject_with_401_and_store_nothing_when_there_is_no_token', async () => {
      // Act
      await api.whenSomeonePublishesWithoutAToken(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );

      // Assert
      api.thenTheClientIsAskedForABearerToken().thenNothingIsStored();
    });

    // A3
    it('should_reject_with_401_and_store_nothing_when_the_token_is_forged', async () => {
      // Act
      await api.whenSomeonePublishesWithAForgedToken(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );

      // Assert
      api.thenTheClientIsAskedForABearerToken().thenNothingIsStored();
    });

    // A4
    it('should_reject_with_403_and_store_nothing_when_a_player_publishes', async () => {
      // Arrange
      await api.givenALoggedInPlayer();

      // Act
      await api.whenThePlayerPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(403, 'Admin role required.')
        .thenNothingIsStored();
    });

    // A4, boundary: the role is checked before the body, so a player learns nothing about it
    it('should_reject_with_403_when_a_player_sends_an_invalid_level', async () => {
      // Arrange
      await api.givenALoggedInPlayer();

      // Act
      await api.whenThePlayerPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.requestWithInvalidOrder(),
      );

      // Assert
      api.thenTheRequestIsRejected(403, 'Admin role required.');
    });

    // A1, BR-103-1: was a 500 before the level errors became domain errors
    it.each(['hexa-lines', 'hexa-merge'])(
      'should_reject_with_400_and_store_nothing_when_the_admin_publishes_a_level_of_%s',
      async (gameId) => {
        // Arrange
        await api.givenALoggedInAdmin();

        // Act
        await api.whenTheAdminPublishes(
          gameId,
          'sort-001',
          LevelDefinitionMother.sortScoreGoalRequestWithoutIds(),
        );

        // Assert
        api.thenTheRequestIsRejected(400, NO_LEVELS).thenNothingIsStored();
      },
    );

    // A2, BR-103-3: was a 500
    it('should_reject_with_400_and_store_nothing_when_the_schema_version_is_not_1', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.requestWithSchemaVersion(2),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'schemaVersion must be 1.')
        .thenNothingIsStored();
    });

    // A2, BR-103-4: was a 500
    it('should_reject_with_400_and_store_nothing_when_the_board_is_invalid', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.requestWithInvalidBoard(),
      );

      // Assert
      api.thenTheRequestIsRejected(400, 'board.radius').thenNothingIsStored();
    });

    // A2, BR-103-2: was a 500
    it('should_reject_with_400_and_store_nothing_when_the_spec_has_no_goal', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.requestWithoutGoal(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'spec.goal is required')
        .thenNothingIsStored();
    });

    // A2, BR-103-2: the goal may only require listed colours, and the detail never echoes them
    it('should_reject_with_400_without_echoing_it_when_the_goal_requires_an_unlisted_color', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-006',
        LevelDefinitionMother.requestWithUnlistedGoalColor(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'spec.goal.required')
        .thenTheProblemDoesNotEchoTheUnlistedColor()
        .thenNothingIsStored();
    });

    // A2, publish step 2 (moved from the contract suite, which has no token)
    it.each(['gameId', 'levelId'] as const)(
      'should_reject_with_400_and_store_nothing_when_the_body_names_another_%s',
      async (field) => {
        // Arrange
        await api.givenALoggedInAdmin();

        // Act
        await api.whenTheAdminPublishes(
          'hexa-sort',
          'sort-001',
          LevelDefinitionMother.requestNamingAnotherLevel(field),
        );

        // Assert
        api
          .thenTheRequestIsRejected(
            400,
            `${field} in the body must match the path`,
          )
          .thenNothingIsStored();
      },
    );

    // A2, boundary: `order` is a PostgreSQL integer
    it('should_answer_200_when_the_order_is_the_largest_database_integer', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.requestWithOrder(
          LevelDefinitionMother.largestOrder(),
        ),
      );

      // Assert
      api.thenTheStoredLevelIs(LevelDefinitionMother.largestOrderResponse());
    });

    // A2, boundary: one past the column would be a 500 from PostgreSQL
    it('should_reject_with_400_and_store_nothing_when_the_order_exceeds_the_database_integer', async () => {
      // Arrange
      await api.givenALoggedInAdmin();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.requestWithOrder(
          LevelDefinitionMother.orderBeyondTheDatabase(),
        ),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'order must not be greater than')
        .thenNothingIsStored();
    });
  });
});
