import { DomainError } from '../../domain/errors/domain.error';

/**
 * The account of the authenticated user no longer exists, so the token
 * identifies nobody: unauthenticated rather than not found (UC-104 A5).
 * The message never includes the user id.
 */
export class UserNotFoundError extends DomainError {
  override name = 'UserNotFoundError';
  readonly kind = 'unauthenticated';

  constructor() {
    super('User not found.');
  }
}
