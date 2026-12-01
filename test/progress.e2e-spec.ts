import { GameProgressMother } from './mothers/game-progress.mother';
import { ProgressHttpTestAPI } from './testing-api/progress-http.testing-api';

describe('UC-101 Synchronise progress for one game (e2e)', () => {
  let api: ProgressHttpTestAPI;

  beforeEach(async () => {
    api = await new ProgressHttpTestAPI().start();
  });

  afterEach(async () => {
    await api.stop();
  });

  describe('PUT /progress/:gameId', () => {
    // Main flow
    it('should_answer_with_the_stored_progress_when_a_logged_in_player_syncs', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Assert
      api.thenTheProgressIs(GameProgressMother.sortProgressResponse());
    });

    // BR-101-1, BR-101-2: a later, lower sync from another device loses nothing
    it('should_keep_the_best_progress_when_a_lower_score_is_synced_later', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenThePlayerSynced(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.lowerScoreSyncRequest(),
      );

      // Assert
      api.thenTheProgressIs(GameProgressMother.sortProgressResponse());
    });

    // BR-101-3
    it('should_answer_with_the_same_progress_when_the_same_sync_is_sent_twice', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenThePlayerSynced(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Assert
      api.thenTheProgressIs(GameProgressMother.sortProgressResponse());
    });

    // A1: unknown gameId
    it('should_reject_with_400_and_store_nothing_when_the_game_is_unknown', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-fit',
        GameProgressMother.sortSyncRequest(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(
          400,
          'gameId must be one of: hexa-lines, hexa-sort, hexa-merge',
        )
        .thenNothingIsStored();
    });

    // A1: invalid body
    it('should_reject_with_400_and_store_nothing_when_the_score_is_negative', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.syncRequestWithNegativeScore(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'bestScore must not be less than 0')
        .thenNothingIsStoredFor('alice', 'hexa-sort');
    });

    // Precondition, BR-101-4: the player is never a field of the body
    it('should_reject_with_400_and_store_nothing_when_the_body_names_a_player', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.syncRequestNamingAPlayer(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(400, 'property userId should not exist')
        .thenNothingIsStoredFor('alice', 'hexa-sort');
    });

    // A1, boundary: scores are PostgreSQL integers
    it('should_reject_with_400_and_store_nothing_when_the_score_exceeds_the_integer_range', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.syncRequestAboveTheScoreRange(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(
          400,
          'bestScore must not be greater than 2147483647',
        )
        .thenNothingIsStoredFor('alice', 'hexa-sort');
    });

    // A1, boundary: level scores are PostgreSQL integers
    it('should_reject_with_400_and_store_nothing_when_a_level_score_exceeds_the_integer_range', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.syncRequestWithALevelAboveTheScoreRange(),
      );

      // Assert
      api
        .thenTheRequestIsRejected(
          400,
          'levels.0.bestScore must not be greater than 2147483647',
        )
        .thenNothingIsStoredFor('alice', 'hexa-sort');
    });

    // Boundary: the largest integer is still accepted
    it('should_store_the_scores_when_they_are_the_largest_integer', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerSyncs(
        'alice',
        'hexa-sort',
        GameProgressMother.syncRequestAtTheTopOfTheScoreRange(),
      );

      // Assert
      api.thenTheProgressIs(GameProgressMother.topOfTheScoreRangeResponse());
    });

    // A2
    it('should_reject_with_401_and_store_nothing_when_there_is_no_token', async () => {
      // Act
      await api.whenSomeoneSyncsWithoutAToken(
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Assert
      api.thenTheClientIsAskedForABearerToken().thenNothingIsStored();
    });
  });

  describe('GET /progress/:gameId', () => {
    // A3, main flow step 5: what was synced is read back
    it('should_answer_with_the_synced_progress_when_the_player_reads_it', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenThePlayerSynced(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Act
      await api.whenThePlayerReads('alice', 'hexa-sort');

      // Assert
      api.thenTheProgressIs(GameProgressMother.sortProgressResponse());
    });

    // A3
    it('should_answer_with_empty_progress_when_the_player_has_not_synced', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerReads('alice', 'hexa-merge');

      // Assert
      api.thenTheProgressIs(
        GameProgressMother.emptyProgressResponse('hexa-merge'),
      );
    });

    // BR-101-4: another player
    it('should_not_show_a_players_progress_to_another_player', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenALoggedInPlayer('bob');
      await api.givenThePlayerSynced(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Act
      await api.whenThePlayerReads('bob', 'hexa-sort');

      // Assert
      api.thenTheProgressIs(
        GameProgressMother.emptyProgressResponse('hexa-sort'),
      );
    });

    // BR-101-4: a sync is stored under the token's player only
    it('should_not_change_a_players_progress_when_another_player_syncs', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenALoggedInPlayer('bob');
      await api.givenThePlayerSynced(
        'bob',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Act
      await api.whenThePlayerReads('alice', 'hexa-sort');

      // Assert
      api.thenTheProgressIs(
        GameProgressMother.emptyProgressResponse('hexa-sort'),
      );
    });

    // BR-101-4, statement 3.6: another game
    it('should_not_show_a_games_progress_under_another_game', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');
      await api.givenThePlayerSynced(
        'alice',
        'hexa-sort',
        GameProgressMother.sortSyncRequest(),
      );

      // Act
      await api.whenThePlayerReads('alice', 'hexa-lines');

      // Assert
      api.thenTheProgressIs(
        GameProgressMother.emptyProgressResponse('hexa-lines'),
      );
    });

    // A1
    it('should_reject_with_400_when_the_game_is_unknown', async () => {
      // Arrange
      await api.givenALoggedInPlayer('alice');

      // Act
      await api.whenThePlayerReads('alice', 'hexa-fit');

      // Assert
      api.thenTheRequestIsRejected(
        400,
        'gameId must be one of: hexa-lines, hexa-sort, hexa-merge',
      );
    });

    // A2
    it('should_reject_with_401_when_there_is_no_token', async () => {
      // Act
      await api.whenSomeoneReadsWithoutAToken('hexa-sort');

      // Assert
      api.thenTheClientIsAskedForABearerToken();
    });

    // A2
    it('should_reject_with_401_when_the_token_is_not_one_the_server_issued', async () => {
      // Act
      await api.whenSomeoneReadsWithAForgedToken('hexa-sort');

      // Assert
      api.thenTheClientIsAskedForABearerToken();
    });
  });
});
