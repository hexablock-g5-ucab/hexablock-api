/**
 * What went wrong, in domain terms. An outer layer maps a kind to its own
 * status codes without knowing the concrete error classes.
 */
export type DomainErrorKind =
  'invalid_input' | 'conflict' | 'unauthenticated' | 'not_found';

/**
 * Base of the errors a caller is expected to handle. Their messages are shown
 * to the client, so they never carry submitted values or internal identifiers.
 */
export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;
}
