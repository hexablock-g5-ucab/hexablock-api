import { SUPPORTED_GAMES } from '../domain/games/supported-games';
import { LeaderboardModuleTestAPI } from '../../test/testing-api/leaderboard-module.testing-api';

describe('UC-102 Submit a score and read the leaderboard of a game (module wiring)', () => {
  let api: LeaderboardModuleTestAPI;

  beforeEach(() => {
    api = new LeaderboardModuleTestAPI();
  });

  afterEach(async () => {
    await api.stop();
  });

  // Submit main flow, step 3: stored through PrismaService with the server clock
  it('should_store_the_score_in_the_database_at_server_time_when_the_player_submits', async () => {
    // Act
    await api.whenAliceSubmits('hexa-lines');

    // Assert
    api.thenTheDatabaseHoldsAlicesScoreAtServerTime('hexa-lines');
  });

  // Read main flow, steps 3-5: entries and names come through PrismaService
  it('should_read_the_board_and_the_names_from_the_database_when_someone_reads', async () => {
    // Arrange
    api.givenAliceAndBobAreRegistered().givenBothFinishedAGameOf('hexa-sort');

    // Act
    await api.whenSomeoneReads('hexa-sort');

    // Assert
    api.thenTheBoardIsReadFromTheDatabase();
  });

  // BR-102-3, BR-102-4: every supported game is registered with BestScoreRanking
  it.each(SUPPORTED_GAMES)(
    'should_rank_by_best_score_when_someone_reads_%s',
    async (gameId) => {
      // Arrange
      api.givenAliceAndBobAreRegistered().givenBothFinishedAGameOf(gameId);

      // Act
      await api.whenSomeoneReads(gameId);

      // Assert
      api.thenTheBoardIsRankedByBestScore();
    },
  );

  // AGENTS.md: use cases are wrapped for logging
  it('should_log_the_submission_when_the_player_submits', async () => {
    // Act
    await api.whenAliceSubmits('hexa-merge');

    // Assert
    api.thenTheUseCaseWasLogged('SubmitScoreUseCase');
  });

  // AGENTS.md: use cases are wrapped for logging
  it('should_log_the_read_when_someone_reads', async () => {
    // Act
    await api.whenSomeoneReads('hexa-merge');

    // Assert
    api.thenTheUseCaseWasLogged('GetLeaderboardUseCase');
  });
});
