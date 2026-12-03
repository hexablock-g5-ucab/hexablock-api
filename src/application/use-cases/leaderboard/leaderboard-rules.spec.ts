import { LeaderboardRulesTestAPI } from '../../../../test/testing-api/leaderboard-rules.testing-api';

describe('UC-102 Submit a score and read the leaderboard of a game (rules)', () => {
  // BR-102-9, A1: replaces the RangeError, which the API answered with 500
  it.each([0, -1, 1.5, Number.NaN, 101])(
    'should_reject_the_query_as_invalid_input_when_the_limit_is_%s',
    async (limit) => {
      // Arrange
      const api = new LeaderboardRulesTestAPI().givenABoardOfPlayers(3);

      // Act
      await api.whenSomeoneReads('hexa-sort', { limit });

      // Assert
      api.thenTheQueryIsRejectedForItsLimit();
    },
  );

  // BR-102-9, boundary
  it.each([1, 100])(
    'should_return_exactly_the_limit_when_the_limit_is_%s_and_more_players_have_entries',
    async (limit) => {
      // Arrange
      const api = new LeaderboardRulesTestAPI().givenABoardOfPlayers(101);

      // Act
      await api.whenSomeoneReads('hexa-sort', { limit });

      // Assert
      api.thenTheBoardHasRows(limit);
    },
  );

  // BR-102-10, A1
  it.each(['hexa-lines', 'hexa-merge'] as const)(
    'should_reject_the_query_when_a_level_of_%s_is_asked',
    async (gameId) => {
      // Arrange
      const api = new LeaderboardRulesTestAPI();

      // Act
      await api.whenSomeoneReads(gameId, { levelId: 'sort-001' });

      // Assert
      api.thenTheRequestIsRejectedForItsLevel();
    },
  );

  // BR-102-10, A1, postcondition (failure): nothing is stored
  it.each(['hexa-lines', 'hexa-merge'] as const)(
    'should_reject_and_store_nothing_when_a_level_score_of_%s_is_submitted',
    async (gameId) => {
      // Arrange
      const api = new LeaderboardRulesTestAPI();

      // Act
      await api.whenThePlayerSubmits(gameId, 'sort-001');

      // Assert
      api.thenTheRequestIsRejectedForItsLevel().thenNothingIsStored();
    },
  );

  // BR-102-10: Sort is level-based
  it('should_store_the_level_entry_when_a_sort_level_score_is_submitted', async () => {
    // Arrange
    const api = new LeaderboardRulesTestAPI();

    // Act
    await api.whenThePlayerSubmits('hexa-sort', 'sort-001');

    // Assert
    api.thenTheEntryIsStoredForLevel('sort-001');
  });

  // BR-102-10, BR-102-2: Sort is level-based
  it('should_rank_that_level_when_a_sort_level_is_asked', async () => {
    // Arrange
    const api =
      new LeaderboardRulesTestAPI().givenAnotherPlayerFinishedSortLevels();

    // Act
    await api.whenSomeoneReads('hexa-sort', { levelId: 'sort-002' });

    // Assert
    api.thenTheBoardShowsOnly('player-2', 7000);
  });
});
