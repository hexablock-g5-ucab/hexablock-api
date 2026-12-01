/**
 * Jest `setupFiles` entry for the e2e suites: AppModule validates the startup
 * environment with `loadEnv` when it is compiled. Values already set, such as
 * DATABASE_URL and JWT_SECRET in CI, are kept. The e2e suites replace the
 * repositories they use and PrismaService connects lazily, so the default
 * DATABASE_URL is never connected to.
 */
process.env.DATABASE_URL ||=
  'postgresql://e2e:e2e@localhost:5432/never-connected';
process.env.JWT_SECRET ||= 'e2e-test-secret';
process.env.JWT_EXPIRES_IN ||= '1h';
