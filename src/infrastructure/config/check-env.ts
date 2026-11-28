import { loadEnv } from './env';

// The container runs this before `prisma migrate deploy`, so a bad environment
// stops the start before the database is touched.
try {
  loadEnv();
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
