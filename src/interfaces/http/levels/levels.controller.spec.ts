import { LevelDefinitionMother } from '../../../../test/mothers/level-definition.mother';
import { LevelsControllerTestAPI } from '../../../../test/testing-api/levels-controller.testing-api';

describe('UC-103 Read and publish level definitions (controller)', () => {
  describe('publish', () => {
    // Publish main flow, steps 4-5: the answer is the stored envelope with its version
    it('should_answer_with_the_stored_envelope_at_version_1_when_the_admin_publishes_a_new_level', async () => {
      // Arrange
      const api = new LevelsControllerTestAPI();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequest(),
      );

      // Assert
      api.thenThePublishAnswerIs(
        LevelDefinitionMother.sortScoreGoalResponse(1),
      );
    });

    // Publish main flow, step 1: gameId and levelId come from the path
    it('should_store_the_level_under_the_path_ids_when_the_body_omits_them', async () => {
      // Arrange
      const api = new LevelsControllerTestAPI();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequestWithoutIds(),
      );

      // Assert
      api.thenTheLevelIsStoredUnder('hexa-sort', 'sort-001', 1);
    });

    // Publish main flow, step 1, BR-103-7: a client version is ignored
    it('should_answer_with_the_server_version_when_the_body_carries_another_version', async () => {
      // Arrange
      const api = new LevelsControllerTestAPI();

      // Act
      await api.whenTheAdminPublishes(
        'hexa-sort',
        'sort-001',
        LevelDefinitionMother.sortScoreGoalRequestWithVersion(7),
      );

      // Assert
      api.thenThePublishAnswerIs(
        LevelDefinitionMother.sortScoreGoalResponse(1),
      );
    });
  });

  describe('read', () => {
    // Read main flow, step 3, BR-103-6, BR-103-9: envelopes in order
    it('should_answer_with_the_envelopes_in_order_when_someone_reads', async () => {
      // Arrange
      const api =
        new LevelsControllerTestAPI().givenSortLevelsStoredOutOfOrder();

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheListIs(LevelDefinitionMother.sortLevelsInOrderResponse());
    });

    // BR-103-9: the schema has no null difficulty, so a read-back can be sent unchanged
    it('should_leave_out_the_difficulty_when_the_level_has_none', async () => {
      // Arrange
      const api =
        new LevelsControllerTestAPI().givenASortLevelStoredWithoutDifficulty();

      // Act
      await api.whenSomeoneReads('hexa-sort');

      // Assert
      api.thenTheListedLevelHasNoDifficultyField();
    });
  });
});
