const VALID_ENVIRONMENT = {
  DATABASE_URL: 'postgresql://user:db-password@localhost:5432/hexablock',
  JWT_SECRET: 's'.repeat(32),
  NODE_ENV: 'production',
};

/** The entry has no exports: loading it runs it, as `node check-env.js` does. */
function runCheck(): void {
  jest.isolateModules(() => {
    require('./check-env');
  });
}

describe('Environment check before migrating', () => {
  const originalEnv = process.env;
  const originalExitCode = process.exitCode;
  let report: jest.SpyInstance;

  beforeEach(() => {
    report = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    process.exitCode = originalExitCode;
    jest.restoreAllMocks();
  });

  it('should_exit_with_1_naming_the_variable_when_the_secret_is_short', () => {
    // Arrange
    process.env = { ...VALID_ENVIRONMENT, JWT_SECRET: 'too-short' };

    // Act
    runCheck();

    // Assert
    expect(process.exitCode).toBe(1);
    expect(report.mock.calls).toEqual([
      [
        'Invalid environment: JWT_SECRET must be at least 32 characters when NODE_ENV is production.',
      ],
    ]);
  });

  it('should_report_nothing_when_the_environment_is_valid', () => {
    // Arrange
    process.env = { ...VALID_ENVIRONMENT };

    // Act
    runCheck();

    // Assert
    expect(process.exitCode).toBe(originalExitCode);
    expect(report).not.toHaveBeenCalled();
  });
});
