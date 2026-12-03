import { DomainError } from '../../domain/errors/domain.error';

/** BR-102-10: a `levelId` was given for a game that has no levels. */
export class GameWithoutLevelsError extends DomainError {
  override name = 'GameWithoutLevelsError';
  readonly kind = 'invalid_input';

  constructor() {
    super('This game has no levels; omit levelId.');
  }
}
