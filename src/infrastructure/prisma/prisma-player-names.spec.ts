import { PlayerNamesAdapterTestAPI } from '../../../test/testing-api/player-names-adapter.testing-api';

describe('UC-102 Submit a score and read the leaderboard of a game', () => {
  describe('PrismaPlayerNames.displayNamesOf', () => {
    // Read step 5: only the ranked players' names are read
    it('should_return_the_display_name_of_each_requested_player_only', async () => {
      // Arrange
      const api = new PlayerNamesAdapterTestAPI().givenThreeRegisteredPlayers();

      // Act
      await api.whenTheNamesAreAskedFor(['player-1', 'player-3']);

      // Assert
      api.thenTheNamesAre({ 'player-1': 'Alice', 'player-3': 'Carol' });
    });

    // A3: an empty board asks for no names
    it('should_return_no_names_when_no_player_is_asked_for', async () => {
      // Arrange
      const api = new PlayerNamesAdapterTestAPI().givenThreeRegisteredPlayers();

      // Act
      await api.whenTheNamesAreAskedFor([]);

      // Assert
      api.thenTheNamesAre({});
    });

    // Boundary: an id with no account has no name
    it('should_return_no_name_when_the_player_does_not_exist', async () => {
      // Arrange
      const api = new PlayerNamesAdapterTestAPI().givenThreeRegisteredPlayers();

      // Act
      await api.whenTheNamesAreAskedFor(['player-9']);

      // Assert
      api.thenTheNamesAre({});
    });

    // Failure: a database error is not hidden
    it('should_pass_on_the_error_when_the_database_read_fails', async () => {
      // Arrange
      const api = new PlayerNamesAdapterTestAPI()
        .givenThreeRegisteredPlayers()
        .givenTheDatabaseFailsTheRead();

      // Act
      await api.whenTheNamesAreAskedFor(['player-1']);

      // Assert
      api.thenTheDatabaseErrorIsPassedOn();
    });
  });
});
