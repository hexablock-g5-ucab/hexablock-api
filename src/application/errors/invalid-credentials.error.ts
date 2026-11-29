import { DomainError } from '../../domain/errors/domain.error';

/**
 * Raised for an unknown email and for a wrong password alike, with the same
 * message, so a caller cannot tell which accounts exist.
 */
export class InvalidCredentialsError extends DomainError {
  override name = 'InvalidCredentialsError';
  readonly kind = 'unauthenticated';

  constructor() {
    super('Invalid email or password.');
  }
}
