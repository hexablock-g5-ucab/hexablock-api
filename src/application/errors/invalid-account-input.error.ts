import { DomainError } from '../../domain/errors/domain.error';

export type AccountField = 'email' | 'password' | 'displayName';

/** A required account field is missing or blank. The message names the field, never its value. */
export class InvalidAccountInputError extends DomainError {
  override name = 'InvalidAccountInputError';
  readonly kind = 'invalid_input';

  constructor(readonly field: AccountField) {
    super(`The ${field} is required.`);
  }
}
