import { ScoreEntryMother } from './mothers/score-entry.mother';
import { LeaderboardHttpTestAPI } from './testing-api/leaderboard-http.testing-api';

const UNKNOWN_GAME = 'gameId must be one of: hexa-lines, hexa-sort, hexa-merge';
const NO_LEVELS = 'This game has no levels; omit levelId.';
const LIMIT_RANGE = 'limit must be an integer from 1 to 100.';

describe('UC-102 Submit a score and read the leaderboard of a game (e2e)', () => {
  let api: LeaderboardHttpTestAPI;

  beforeEach(async () => {
    api = await new LeaderboardHttpTestAPI().start();
  });

  afterEach(async () => {
    await api.stop();
  });

  describe('POST /games/:gameId/scores', () => {
    // Submit main flow, steps 1-4
    it('should_answer_201_with_the_stored_entry_when_a_logged_in_player_submits_a_level_score', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-sort',
        ScoreEntryMother.sortLevelSubmitRequest(),
      );

      // Assert
      api.thenTheStoredEntryIs(ScoreEntryMother.sortLevelSubmitResponse());
    });

    // Submit main flow, step 3: a game without levels
    it('should_answer_201_with_a_game_wide_entry_when_the_score_has_no_level', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-merge',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api.thenTheStoredEntryIs(
        ScoreEntryMother.gameWideSubmitResponse('hexa-merge', 1200),
      );
    });

    // BR-102-6, precondition: stored under the token's player only
    it('should_leave_another_players_entries_unchanged_when_a_player_submits', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenALoggedInPlayer('bob');
      await api.givenThePlayerSubmitted(
        'bob',
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(700),
      );

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api
        .thenTheOnlyEntryOf('bob', 'hexa-lines', 700)
        .thenTheOnlyEntryOf('alice', 'hexa-lines', 1200);
    });

    // A1: unknown gameId
    it('should_reject_with_400_and_store_nothing_when_the_game_is_unknown', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-fit',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api.thenTheRequestIsRejected(400, UNKNOWN_GAME).thenNothingIsStored();
    });

    // A1: invalid body
    it('should_reject_with_400_and_store_nothing_when_the_score_is_negative', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-lines',
        ScoreEntryMother.submitRequestWithNegativeScore(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'score must not be less than 0')
        .thenNothingIsStored();
    });

    // A1: every invalid field is named (moved from the contract suite, which has no token)
    it('should_reject_with_400_naming_each_problem_when_the_body_has_several', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-lines',
        ScoreEntryMother.submitRequestWithSeveralErrors(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'property stars should not exist')
        .thenTheRequestIsRejected(400, 'moves must not be less than 0')
        .thenTheRequestIsRejected(400, 'elapsedMs must be an integer number')
        .thenNothingIsStored();
    });

    // Precondition: the player is never a field of the body
    it('should_reject_with_400_and_store_nothing_when_the_body_names_a_player', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-lines',
        ScoreEntryMother.submitRequestNamingAPlayer(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'property userId should not exist')
        .thenNothingIsStored();
    });

    // A1, boundary: the numbers are PostgreSQL integers
    it.each(['score', 'moves', 'elapsedMs'] as const)(
      'should_reject_with_400_and_store_nothing_when_%s_exceeds_the_integer_range',
      async (field) => {
        // Arrange
        await api.givenALoggedInPlayer('alice');

        // Act
        await api.whenThePlayerSubmits(
          'alice',
          'hexa-lines',
          ScoreEntryMother.submitRequestAboveTheIntegerRange(field),
        );

        // Assert
        api
          .thenTheRequestIsRejected(
            400,
            `${field} must not be greater than 2147483647`,
          )
          .thenNothingIsStored();
      },
    );

    // Boundary: the largest integer is still accepted
    it('should_answer_201_when_every_number_is_the_largest_integer', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSubmits(
        'alice',
        'hexa-lines',
        ScoreEntryMother.submitRequestAtTheTopOfTheIntegerRange(),
      );

      // Assert
      api.thenTheStoredEntryIs(
        ScoreEntryMother.topOfTheIntegerRangeResponse('hexa-lines'),
      );
    });

    // BR-102-10, A1
    it.each(['hexa-lines', 'hexa-merge'])(
      'should_reject_with_400_and_store_nothing_when_a_level_score_of_%s_is_submitted',
      async (gameId) => {
        // Arrange
        await api.givenALoggedInPlayer('alice');

        // Act
        await api.whenThePlayerSubmits(
          'alice',
          gameId,
          ScoreEntryMother.levelSubmitRequest('sort-001', 1200),
        );

        // Assert
        api.thenTheRequestIsRejected(400, NO_LEVELS).thenNothingIsStored();
      },
    );

    // A2
    it('should_reject_with_401_and_store_nothing_when_there_is_no_token', async () => {
      // Act
      await api.whenSomeoneSubmitsWithoutAToken(
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api.thenTheClientIsAskedForABearerToken().thenNothingIsStored();
    });

    // A2
    it('should_reject_with_401_and_store_nothing_when_the_token_is_not_one_the_server_issued', async () => {
      // Act
      await api.whenSomeoneSubmitsWithAForgedToken(
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api.thenTheClientIsAskedForABearerToken().thenNothingIsStored();
    });
  });

  describe('GET /games/:gameId/leaderboard', () => {
    // Read main flow, BR-102-4: public, one row per player with their best, best first
    it('should_answer_each_players_best_entry_best_first_when_anyone_reads_without_a_token', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenALoggedInPlayer('bob');
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(900),
      );
      await api.givenThePlayerSubmitted(
        'bob',
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1500),
      );

      // Act
      await api.whenSomeoneReads('hexa-lines');

      // Assert
      api.thenTheBoardIs([
        ScoreEntryMother.gameWideRow(1, 'Alice', 1500),
        ScoreEntryMother.gameWideRow(2, 'Bob', 1200),
      ]);
    });

    // BR-102-7
    it('should_show_one_row_when_a_player_resubmits_an_identical_result', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-merge',
        ScoreEntryMother.gameWideSubmitRequest(800),
      );
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-merge',
        ScoreEntryMother.gameWideSubmitRequest(800),
      );

      // Act
      await api.whenSomeoneReads('hexa-merge');

      // Assert
      api.thenTheBoardIs([ScoreEntryMother.gameWideRow(1, 'Alice', 800)]);
    });

    // BR-102-1, statement 3.6
    it('should_not_show_entries_of_another_game', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-merge',
        ScoreEntryMother.gameWideSubmitRequest(800),
      );

      // Act
      await api.whenSomeoneReads('hexa-lines');

      // Assert
      api.thenTheBoardIs([]);
    });

    // BR-102-2: the game-wide board leaves level entries out
    it('should_show_only_game_wide_entries_when_no_level_is_asked', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenALoggedInPlayer('bob');
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-sort',
        ScoreEntryMother.gameWideSubmitRequest(800),
      );
      await api.givenThePlayerSubmitted(
        'bob',
        'hexa-sort',
        ScoreEntryMother.levelSubmitRequest('sort-001', 4500),
      );

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheBoardIs([ScoreEntryMother.gameWideRow(1, 'Alice', 800)]);
    });

    // BR-102-2: a level board holds that level only
    it('should_show_only_that_level_when_a_level_is_asked', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenALoggedInPlayer('bob');
      await api.givenThePlayerSubmitted(
        'alice',
        'hexa-sort',
        ScoreEntryMother.levelSubmitRequest('sort-001', 4500),
      );
      await api.givenThePlayerSubmitted(
        'bob',
        'hexa-sort',
        ScoreEntryMother.levelSubmitRequest('sort-002', 7000),
      );
      await api.givenThePlayerSubmitted(
        'bob',
        'hexa-sort',
        ScoreEntryMother.gameWideSubmitRequest(9000),
      );

      // Act
      await api.whenSomeoneReads('hexa-sort', { levelId: 'sort-001' });

      // Assert
      api.thenTheBoardIs([ScoreEntryMother.levelRow(1, 'Alice', 4500)]);
    });

    // A3
    it('should_answer_an_empty_list_when_the_board_has_no_entries', async () => {
      // Act
      await api.whenSomeoneReads('hexa-sort', { levelId: 'sort-001' });

      // Assert
      api.thenTheBoardIs([]);
    });

    // BR-102-9
    it('should_answer_the_top_rows_only_when_a_limit_is_given', async () => {
      // Arrange
      await api.givenASortBoardOf(5);

      // Act
      await api.whenSomeoneReads('hexa-sort', { limit: '2' });

      // Assert
      api.thenTheBoardHasRows(2);
    });

    // BR-102-9: the default
    it('should_answer_at_most_50_rows_when_no_limit_is_given', async () => {
      // Arrange
      await api.givenASortBoardOf(51);

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheBoardHasRows(50);
    });

    // BR-102-9, boundary: the maximum
    it('should_answer_100_rows_when_the_limit_is_the_maximum', async () => {
      // Arrange
      await api.givenASortBoardOf(101);

      // Act
      await api.whenSomeoneReads('hexa-sort', { limit: '100' });

      // Assert
      api.thenTheBoardHasRows(100);
    });

    // BR-102-9, A1: a DomainError mapped to 400, not a 500
    it.each(['0', '101'])(
      'should_reject_with_400_when_the_limit_is_%s',
      async (limit) => {
        // Act
        await api.whenSomeoneReads('hexa-sort', { limit });

        // Assert
        api.thenTheRequestIsRejected(400, LIMIT_RANGE);
      },
    );

    // A1: invalid query
    it('should_reject_with_400_when_the_limit_is_not_a_number', async () => {
      // Act
      await api.whenSomeoneReads('hexa-sort', { limit: 'ten' });

      // Assert
      api.thenTheRequestIsRejected(400, 'limit must be an integer number');
    });

    // BR-102-10, A1
    it('should_reject_with_400_when_a_level_of_a_game_without_levels_is_asked', async () => {
      // Act
      await api.whenSomeoneReads('hexa-merge', { levelId: 'sort-001' });

      // Assert
      api.thenTheRequestIsRejected(400, NO_LEVELS);
    });

    // A1: unknown gameId
    it('should_reject_with_400_when_the_game_is_unknown', async () => {
      // Act
      await api.whenSomeoneReads('hexa-fit');

      // Assert
      api.thenTheRequestIsRejected(400, UNKNOWN_GAME);
    });
  });
});
