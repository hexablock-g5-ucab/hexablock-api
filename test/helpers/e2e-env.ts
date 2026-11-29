/**
 * Jest `setupFiles` entry for the e2e suites: AppModule reads the JWT settings
 * when it is compiled. Values already set, such as JWT_SECRET in CI, are kept.
 */
process.env.JWT_SECRET ||= 'e2e-test-secret';
process.env.JWT_EXPIRES_IN ||= '1h';
