import { ProgressControllerTestAPI } from '../../../../test/testing-api/progress-controller.testing-api';
import { GameProgressMother } from '../../../../test/mothers/game-progress.mother';

describe('UC-101 Synchronise progress for one game (controller)', () => {
  // Main flow, steps 1-5
  it('should_answer_with_the_stored_progress_when_the_player_syncs_for_the_first_time', async () => {
    // Arrange
    const api = new ProgressControllerTestAPI();

    // Act
    await api.whenThePlayerSyncs(
      'hexa-sort',
      GameProgressMother.sortSyncRequest(),
    );

    // Assert
    api.thenTheResponseIs(GameProgressMother.sortProgressResponse());
  });

  // Main flow, step 4: completedAt crosses the boundary as an instant
  it('should_store_the_completion_instant_when_the_player_syncs_a_completed_level', async () => {
    // Arrange
    const api = new ProgressControllerTestAPI();

    // Act
    await api.whenThePlayerSyncs(
      'hexa-sort',
      GameProgressMother.sortSyncRequest(),
    );

    // Assert
    api.thenThePlayersLevelIsCompletedAt(
      'hexa-sort',
      'sort-001',
      '2026-11-25T10:00:00.000Z',
    );
  });

  // A3
  it('should_answer_with_empty_progress_when_the_player_has_not_synced_the_game', async () => {
    // Arrange
    const api = new ProgressControllerTestAPI();

    // Act
    await api.whenThePlayerReads('hexa-lines');

    // Assert
    api.thenTheResponseIs(
      GameProgressMother.emptyProgressResponse('hexa-lines'),
    );
  });

  // A3: dates leave the boundary as ISO strings
  it('should_answer_with_the_stored_levels_when_the_player_reads_synced_progress', async () => {
    // Arrange
    const api =
      new ProgressControllerTestAPI().givenThePlayerHasStoredSortProgress();

    // Act
    await api.whenThePlayerReads('hexa-sort');

    // Assert
    api.thenTheResponseIs(GameProgressMother.storedSortProgressResponse());
  });

  // BR-101-4: the player comes from the token, never from stored data of another player
  it('should_not_answer_with_another_players_progress_when_the_player_reads', async () => {
    // Arrange
    const api =
      new ProgressControllerTestAPI().givenAnotherPlayerHasStoredSortProgress();

    // Act
    await api.whenThePlayerReads('hexa-sort');

    // Assert
    api.thenTheResponseIs(
      GameProgressMother.emptyProgressResponse('hexa-sort'),
    );
  });

  // BR-101-4
  it('should_leave_another_players_progress_unchanged_when_the_player_syncs', async () => {
    // Arrange
    const api =
      new ProgressControllerTestAPI().givenAnotherPlayerHasStoredSortProgress();

    // Act
    await api.whenThePlayerSyncs(
      'hexa-sort',
      GameProgressMother.sortSyncRequest(),
    );

    // Assert
    api
      .thenTheResponseIs(GameProgressMother.sortProgressResponse())
      .thenTheOtherPlayersProgressIsUnchanged();
  });
});
