import type { Request } from 'express';
import type { Role } from '../../../domain/users/user';

/** The account a verified access token identifies (BR-104-8). */
export interface AuthenticatedUser {
  userId: string;
  role: Role;
}

/** A request after `JwtAuthGuard` has run. */
export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };
