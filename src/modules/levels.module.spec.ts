import { LevelsModuleTestAPI } from '../../test/testing-api/levels-module.testing-api';

describe('UC-103 Read and publish level definitions (module wiring)', () => {
  let api: LevelsModuleTestAPI;

  beforeEach(() => {
    api = new LevelsModuleTestAPI();
  });

  afterEach(async () => {
    await api.stop();
  });

  // Publish main flow, step 4, BR-103-5: stored through PrismaService in one write
  it('should_store_the_level_in_the_database_when_the_admin_publishes', async () => {
    // Act
    await api.whenTheAdminPublishesTheFirstSortLevel();

    // Assert
    api.thenTheDatabaseHoldsTheFirstSortLevel();
  });

  // Read main flow, step 3: the levels come through PrismaService
  it('should_read_the_levels_from_the_database_when_someone_reads', async () => {
    // Arrange
    api.givenTheFirstSortLevelIsStored();

    // Act
    await api.whenSomeoneReads('hexa-sort');

    // Assert
    api.thenTheFirstSortLevelIsReadFromTheDatabase();
  });

  // BR-103-1: a level-based game has its spec validator registered
  it('should_accept_the_read_when_someone_reads_the_levels_of_hexa-sort', async () => {
    // Act
    await api.whenSomeoneReads('hexa-sort');

    // Assert
    api.thenTheReadIsAccepted();
  });

  // BR-103-1, A1: a game without levels has no spec validator
  it.each(['hexa-lines', 'hexa-merge'] as const)(
    'should_reject_the_read_when_someone_reads_the_levels_of_%s',
    async (gameId) => {
      // Act
      await api.whenSomeoneReads(gameId);

      // Assert
      api.thenTheReadIsRejectedAsAGameWithoutLevels();
    },
  );

  // BR-103-1, BR-102-10: levels and leaderboard agree on which games have levels
  it('should_register_the_validators_when_they_cover_exactly_the_level_based_games', () => {
    // Act
    api.whenValidatorsAreRegisteredFor(['hexa-sort']);

    // Assert
    api.thenTheValidatorsAreKeyedBy(['hexa-sort']);
  });

  // BR-103-1: a game without levels must not accept levels
  it('should_refuse_to_start_when_a_game_without_levels_registers_a_validator', () => {
    // Act
    api.whenValidatorsAreRegisteredFor(['hexa-sort', 'hexa-lines']);

    // Assert
    api.thenStartupIsRefused();
  });

  // BR-103-1: a level-based game must be able to publish levels
  it('should_refuse_to_start_when_a_level_based_game_has_no_validator', () => {
    // Act
    api.whenValidatorsAreRegisteredFor([]);

    // Assert
    api.thenStartupIsRefused();
  });

  // BR-103-1: one validator per game, so no registration silently replaces another
  it('should_refuse_to_start_when_a_game_registers_two_validators', () => {
    // Act
    api.whenValidatorsAreRegisteredFor(['hexa-sort', 'hexa-sort']);

    // Assert
    api.thenStartupIsRefused();
  });

  // AGENTS.md: use cases are wrapped for logging
  it('should_log_the_publish_when_the_admin_publishes', async () => {
    // Act
    await api.whenTheAdminPublishesTheFirstSortLevel();

    // Assert
    api.thenTheUseCaseWasLogged('UpsertLevelUseCase');
  });

  // AGENTS.md: use cases are wrapped for logging
  it('should_log_the_read_when_someone_reads', async () => {
    // Act
    await api.whenSomeoneReads('hexa-sort');

    // Assert
    api.thenTheUseCaseWasLogged('GetLevelsUseCase');
  });
});
