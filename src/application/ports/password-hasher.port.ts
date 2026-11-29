export const PASSWORD_HASHER = Symbol('PasswordHasher');

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /**
   * `hash` is null when no account matches. The adapter then does the work of
   * one real verification, against a dummy hash of the same cost prepared
   * before the first request, and resolves false whatever `plain` is. So an
   * unknown email costs the same as a wrong password. A password longer than
   * the algorithm can read is handled the same way: it never matches.
   */
  verify(plain: string, hash: string | null): Promise<boolean>;
}
