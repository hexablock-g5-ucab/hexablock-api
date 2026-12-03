import { DomainError } from '../../domain/errors/domain.error';

/** The gameId has no registered ILevelSpecValidator, so it has no levels (UC-103 BR-103-1). */
export class UnsupportedLevelGameError extends DomainError {
  override name = 'UnsupportedLevelGameError';
  readonly kind = 'invalid_input';

  constructor() {
    super('This game does not support level definitions.');
  }
}
