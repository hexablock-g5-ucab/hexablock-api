import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Role } from '../../../domain/users/user';
import type { AuthenticatedRequest } from './authenticated-user';

/**
 * Lets a request through only when the account attached by `JwtAuthGuard` has
 * the admin role (UC-103 A4): a player gets 403 problem+json. It runs after
 * `JwtAuthGuard` (`@UseGuards(JwtAuthGuard, AdminGuard)`), so the role is the
 * one signed into the token at login. Used without `JwtAuthGuard` it fails
 * closed with 401, as `CurrentUser` does.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) {
      throw new UnauthorizedException(
        'Missing, invalid or expired access token.',
      );
    }
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException('Admin role required.');
    }
    return true;
  }
}
