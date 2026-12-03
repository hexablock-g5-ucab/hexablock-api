import { LeaderboardControllerTestAPI } from '../../../../test/testing-api/leaderboard-controller.testing-api';
import { ScoreEntryMother } from '../../../../test/mothers/score-entry.mother';

describe('UC-102 Submit a score and read the leaderboard of a game (controller)', () => {
  describe('submit', () => {
    // Main flow, steps 1-4: the answer has no database id
    it('should_answer_with_the_stored_entry_when_the_player_submits_a_level_score', async () => {
      // Arrange
      const api =
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered();

      // Act
      await api.whenThePlayerSubmits(
        'hexa-sort',
        ScoreEntryMother.sortLevelSubmitRequest(),
      );

      // Assert
      api.thenTheSubmitAnswerIs(ScoreEntryMother.sortLevelSubmitResponse());
    });

    // Main flow, step 3: a game without levels stores a game-wide entry
    it('should_answer_with_a_game_wide_entry_when_the_score_has_no_level', async () => {
      // Arrange
      const api =
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered();

      // Act
      await api.whenThePlayerSubmits(
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api.thenTheSubmitAnswerIs(
        ScoreEntryMother.gameWideSubmitResponse('hexa-lines', 1200),
      );
    });

    // Precondition, BR-102-6: stored under the token's player, nobody else's entry changes
    it('should_store_the_entry_under_the_token_player_when_the_player_submits', async () => {
      // Arrange
      const api = (
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered()
      ).givenBobFinishedALinesGame();

      // Act
      await api.whenThePlayerSubmits(
        'hexa-lines',
        ScoreEntryMother.gameWideSubmitRequest(1200),
      );

      // Assert
      api
        .thenTheEntryIsStoredForThePlayer('hexa-lines', 1200)
        .thenBobsEntryIsUnchanged();
    });
  });

  describe('read', () => {
    // Read main flow, steps 3-5: names come from PlayerNames, instants leave as ISO strings
    it('should_answer_with_ranked_rows_named_by_display_name_when_the_board_has_entries', async () => {
      // Arrange
      const api = (
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered()
      ).givenBothFinishedSortGames();

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheBoardIs([
        ScoreEntryMother.gameWideRow(1, 'Bob', 1500),
        ScoreEntryMother.gameWideRow(2, 'Alice', 900),
      ]);
    });

    // BR-102-2: the query's levelId reaches the use case
    it('should_answer_with_that_level_only_when_a_level_is_asked', async () => {
      // Arrange
      const api = (
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered()
      ).givenBothFinishedSortLevels();

      // Act
      await api.whenSomeoneReads('hexa-sort', { levelId: 'sort-001' });

      // Assert
      api.thenTheBoardIs([ScoreEntryMother.storedLevelRow(1, 'Alice', 4500)]);
    });

    // BR-102-9: the query's limit reaches the use case
    it('should_answer_with_the_top_rows_only_when_a_limit_is_given', async () => {
      // Arrange
      const api = (
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered()
      ).givenBothFinishedSortGames();

      // Act
      await api.whenSomeoneReads('hexa-sort', { limit: 1 });

      // Assert
      api.thenTheBoardIs([ScoreEntryMother.gameWideRow(1, 'Bob', 1500)]);
    });

    // A3
    it('should_answer_with_an_empty_list_when_the_board_has_no_entries', async () => {
      // Arrange
      const api =
        await new LeaderboardControllerTestAPI().givenAliceAndBobAreRegistered();

      // Act
      await api.whenSomeoneReads('hexa-merge');

      // Assert
      api.thenTheBoardIs([]);
    });
  });
});
