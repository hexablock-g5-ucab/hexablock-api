import { DomainError } from '../errors/domain.error';

/**
 * The spec section of a level is invalid for its gameId. The message names
 * the offending field path only: it never echoes a value or key from the input.
 */
export class InvalidLevelSpecError extends DomainError {
  override name = 'InvalidLevelSpecError';
  readonly kind = 'invalid_input';
}

/**
 * The board of a level is invalid. The message names the offending field path
 * only: it never echoes a value or key from the input.
 */
export class InvalidLevelBoardError extends DomainError {
  override name = 'InvalidLevelBoardError';
  readonly kind = 'invalid_input';
}
