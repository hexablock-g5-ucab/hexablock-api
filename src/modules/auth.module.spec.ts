import { AuthModuleTestAPI } from '../../test/testing-api/auth-module.testing-api';

describe('AuthModule startup environment', () => {
  let api: AuthModuleTestAPI;

  beforeEach(() => {
    api = new AuthModuleTestAPI();
  });

  afterEach(async () => {
    await api.stop();
  });

  it('should_issue_tokens_when_the_environment_is_valid', async () => {
    // Act
    await api.whenTheModuleStarts();

    // Assert
    await api.thenTheTokenServiceWorks();
  });

  it('should_refuse_to_start_naming_the_variable_when_jwt_secret_is_missing', async () => {
    // Arrange
    api.givenTheEnvironmentLacks('JWT_SECRET');

    // Act
    await api.whenTheModuleStarts();

    // Assert
    api.thenStartupFailsNaming('JWT_SECRET is required');
  });

  // The module reads the same validated environment as main.ts (loadEnv)
  it('should_refuse_to_start_naming_the_variable_when_database_url_is_missing', async () => {
    // Arrange
    api.givenTheEnvironmentLacks('DATABASE_URL');

    // Act
    await api.whenTheModuleStarts();

    // Assert
    api.thenStartupFailsNaming('DATABASE_URL is required');
  });

  // The module applies the production secret length of loadEnv
  it('should_refuse_to_start_when_the_secret_is_short_in_production', async () => {
    // Arrange
    api.givenAShortSecretInProduction();

    // Act
    await api.whenTheModuleStarts();

    // Assert
    api.thenStartupFailsNaming('JWT_SECRET must be at least 32 characters');
  });
});
