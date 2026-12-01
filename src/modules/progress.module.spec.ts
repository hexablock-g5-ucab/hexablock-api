import { SUPPORTED_GAMES } from '../domain/games/supported-games';
import { ProgressModuleTestAPI } from '../../test/testing-api/progress-module.testing-api';

describe('UC-101 Synchronise progress for one game (module wiring)', () => {
  let api: ProgressModuleTestAPI;

  beforeEach(() => {
    api = new ProgressModuleTestAPI();
  });

  afterEach(async () => {
    await api.stop();
  });

  // Main flow, step 4: the sync is stored through PrismaService
  it('should_store_the_progress_in_the_database_when_the_player_syncs', async () => {
    // Act
    await api.whenThePlayerSyncs('hexa-merge', 4500);

    // Assert
    api.thenTheDatabaseHoldsTheBestScore('hexa-merge', 4500);
  });

  // A3: the read goes through PrismaService
  it('should_read_the_progress_from_the_database_when_the_player_reads', async () => {
    // Arrange
    api.givenThePlayerStoredDataFor('hexa-lines');

    // Act
    await api.whenThePlayerReads('hexa-lines');

    // Assert
    api.thenTheStoredProgressIsRead('hexa-lines');
  });

  // BR-101-2: each supported game has a data policy that keeps stored data on `{}`
  it.each(SUPPORTED_GAMES)(
    'should_keep_the_stored_data_when_a_fresh_install_syncs_%s',
    async (gameId) => {
      // Arrange
      api.givenThePlayerStoredDataFor(gameId);

      // Act
      await api.whenAFreshInstallSyncs(gameId);

      // Assert
      api.thenTheStoredDataIsKept(gameId);
    },
  );

  // AGENTS.md: use cases are wrapped for logging
  it('should_log_the_sync_when_the_player_syncs', async () => {
    // Act
    await api.whenThePlayerSyncs('hexa-sort', 10);

    // Assert
    api.thenTheUseCaseWasLogged('SyncProgressUseCase');
  });

  // AGENTS.md: use cases are wrapped for logging
  it('should_log_the_read_when_the_player_reads', async () => {
    // Act
    await api.whenThePlayerReads('hexa-sort');

    // Assert
    api.thenTheUseCaseWasLogged('ReadProgressUseCase');
  });
});
