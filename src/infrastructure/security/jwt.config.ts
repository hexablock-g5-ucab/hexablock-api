export const JWT_CONFIG = Symbol('JwtConfig');

const DEFAULT_JWT_EXPIRES_IN = '1h';

export interface JwtConfig {
  secret: string;
  /** A number of seconds or a timespan such as `1h` or `15m`. */
  expiresIn: string;
}

/**
 * Reads the JWT settings. Blank values count as unset, and the error names the
 * variable, never its value. Mirrors `loadEnv` of PR #23, which will replace
 * this function once both are merged.
 */
export function readJwtConfig(
  source: NodeJS.ProcessEnv = process.env,
): JwtConfig {
  const read = (name: string) => source[name]?.trim() || undefined;

  const secret = read('JWT_SECRET');
  if (!secret) {
    throw new Error('Invalid environment: JWT_SECRET is required.');
  }
  return {
    secret,
    expiresIn: read('JWT_EXPIRES_IN') ?? DEFAULT_JWT_EXPIRES_IN,
  };
}
