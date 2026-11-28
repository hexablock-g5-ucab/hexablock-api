const DEFAULT_PORT = 3000;
const DEFAULT_JWT_EXPIRES_IN = '1h';
const MIN_PRODUCTION_SECRET_LENGTH = 32;

export interface Env {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  jwtExpiresIn: string;
}

/**
 * Reads and validates the process environment once, at startup. Blank values
 * count as unset. Error messages name the variables and never their values,
 * because they end up in the hosting provider's logs.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const read = (name: string) => source[name]?.trim() || undefined;
  const problems: string[] = [];

  const databaseUrl = read('DATABASE_URL');
  if (!databaseUrl) {
    problems.push('DATABASE_URL is required');
  }

  const jwtSecret = read('JWT_SECRET');
  if (!jwtSecret) {
    problems.push('JWT_SECRET is required');
  } else if (
    source.NODE_ENV === 'production' &&
    jwtSecret.length < MIN_PRODUCTION_SECRET_LENGTH
  ) {
    problems.push(
      `JWT_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters when NODE_ENV is production`,
    );
  }

  const port = Number(read('PORT') ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be an integer from 1 to 65535');
  }

  if (!databaseUrl || !jwtSecret || problems.length > 0) {
    throw new Error(`Invalid environment: ${problems.join('; ')}.`);
  }

  return {
    databaseUrl,
    jwtSecret,
    port,
    jwtExpiresIn: read('JWT_EXPIRES_IN') ?? DEFAULT_JWT_EXPIRES_IN,
  };
}
