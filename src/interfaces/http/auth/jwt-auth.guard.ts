import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  TOKEN_SERVICE,
  type TokenService,
} from '../../../application/ports/token-service.port';
import type { AuthenticatedRequest } from './authenticated-user';

/** RFC 6750 credentials: the scheme is case-insensitive, the token has no spaces. */
const BEARER = /^Bearer +(\S+) *$/i;

/**
 * Lets a request through only with a valid access token, and attaches the
 * account it identifies. The 401 carries `WWW-Authenticate: Bearer`, added by
 * `ProblemDetailsFilter` (UC-104 A4).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(TOKEN_SERVICE) private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    const claims = token ? await this.tokens.verify(token) : null;
    if (!claims) {
      // One message for every case, so a client learns nothing about the token.
      throw new UnauthorizedException(
        'Missing, invalid or expired access token.',
      );
    }
    request.user = { userId: claims.sub, role: claims.role };
    return true;
  }
}
