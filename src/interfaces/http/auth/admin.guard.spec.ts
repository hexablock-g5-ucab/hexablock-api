import { AdminGuardTestAPI } from '../../../../test/testing-api/admin-guard.testing-api';

describe('UC-103 Read and publish level definitions (AdminGuard)', () => {
  // Precondition (publish): the token's account has the admin role
  it('should_let_the_publish_through_when_the_token_identifies_an_admin', () => {
    // Arrange
    const api = new AdminGuardTestAPI().givenTheTokenIdentifiesAnAdmin();

    // Act
    api.whenTheGuardChecksThePublish();

    // Assert
    api.thenThePublishIsLetThrough();
  });

  // A4
  it('should_forbid_the_publish_when_the_token_identifies_a_player', () => {
    // Arrange
    const api = new AdminGuardTestAPI().givenTheTokenIdentifiesAPlayer();

    // Act
    api.whenTheGuardChecksThePublish();

    // Assert
    api.thenThePublishIsForbidden();
  });

  // A3, fail closed: used without JwtAuthGuard the guard lets nobody through
  it('should_reject_the_publish_as_unauthenticated_when_no_account_is_attached', () => {
    // Arrange
    const api = new AdminGuardTestAPI().givenNoAccountIsAttached();

    // Act
    api.whenTheGuardChecksThePublish();

    // Assert
    api.thenThePublishIsRejectedAsUnauthenticated();
  });
});
