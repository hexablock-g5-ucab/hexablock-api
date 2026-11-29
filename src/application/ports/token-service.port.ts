import type { Role } from '../../domain/users/user';

export const TOKEN_SERVICE = Symbol('TokenService');

export interface AccessTokenClaims {
  sub: string;
  role: Role;
}

export interface TokenService {
  sign(claims: AccessTokenClaims): Promise<string>;
  /**
   * Returns the claims of a token this service signed and that has not
   * expired. Returns null for any other token: malformed, expired, signed with
   * another key or algorithm, or with claims that are missing or unknown.
   */
  verify(token: string): Promise<AccessTokenClaims | null>;
}
