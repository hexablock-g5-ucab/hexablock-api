import { DomainError } from '../../domain/errors/domain.error';

/** The email is already in use. The message never includes the email itself. */
export class EmailAlreadyRegisteredError extends DomainError {
  override name = 'EmailAlreadyRegisteredError';
  readonly kind = 'conflict';

  constructor() {
    super('The email is already registered.');
  }
}
