import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type {
  AccessTokenClaims,
  TokenService,
} from '../../application/ports/token-service.port';
import { Role } from '../../domain/users/user';

/** One algorithm for signing and checking, so a token cannot choose its own. */
const ALGORITHM = 'HS256';

/** JWT settings, read at startup by `loadEnv`. */
export interface JwtConfig {
  secret: string;
  /** A number of seconds or a timespan such as `1h` or `15m`. */
  expiresIn: string;
}

const ROLES: ReadonlySet<unknown> = new Set(Object.values(Role));

function isClaims(payload: unknown): payload is AccessTokenClaims {
  if (typeof payload !== 'object' || payload === null) return false;
  const { sub, role } = payload as Record<string, unknown>;
  return typeof sub === 'string' && sub.length > 0 && ROLES.has(role);
}

export class JwtTokenService implements TokenService {
  private readonly jwt: JwtService;

  constructor(config: JwtConfig) {
    this.jwt = new JwtService({
      secret: config.secret,
      signOptions: {
        algorithm: ALGORITHM,
        expiresIn: config.expiresIn as JwtSignOptions['expiresIn'],
      },
      verifyOptions: { algorithms: [ALGORITHM] },
    });
  }

  sign({ sub, role }: AccessTokenClaims): Promise<string> {
    return this.jwt.signAsync({ sub, role });
  }

  async verify(token: string): Promise<AccessTokenClaims | null> {
    let payload: unknown;
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      // Malformed, expired, or signed with another key or algorithm.
      return null;
    }
    return isClaims(payload) ? { sub: payload.sub, role: payload.role } : null;
  }
}
