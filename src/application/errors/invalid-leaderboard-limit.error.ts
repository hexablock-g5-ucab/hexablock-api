import { DomainError } from '../../domain/errors/domain.error';

/** BR-102-9: the leaderboard `limit` is out of range. The message never echoes the value. */
export class InvalidLeaderboardLimitError extends DomainError {
  override name = 'InvalidLeaderboardLimitError';
  readonly kind = 'invalid_input';

  constructor() {
    super('limit must be an integer from 1 to 100.');
  }
}
