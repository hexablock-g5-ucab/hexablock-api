import type {
  AccessTokenClaims,
  TokenService,
} from '../../src/application/ports/token-service.port';

/** Accepts only the tokens it signed itself, as a real signature check would. */
export class FakeTokenService implements TokenService {
  readonly signed: AccessTokenClaims[] = [];
  private readonly claimsByToken = new Map<string, AccessTokenClaims>();

  sign(claims: AccessTokenClaims): Promise<string> {
    this.signed.push({ ...claims });
    const token = `token:${claims.sub}:${claims.role}`;
    this.claimsByToken.set(token, { ...claims });
    return Promise.resolve(token);
  }

  verify(token: string): Promise<AccessTokenClaims | null> {
    const claims = this.claimsByToken.get(token);
    return Promise.resolve(claims ? { ...claims } : null);
  }
}
