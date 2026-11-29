import {
  createParamDecorator,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from './authenticated-user';

/**
 * The account attached by `JwtAuthGuard`. Used on a route without the guard it
 * fails closed with 401 rather than returning nothing.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) {
      throw new UnauthorizedException(
        'Missing, invalid or expired access token.',
      );
    }
    return user;
  },
);
