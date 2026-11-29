import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import type { PasswordHasher } from '../../application/ports/password-hasher.port';

/** bcrypt reads at most 72 bytes of the password and silently ignores the rest. */
export const BCRYPT_MAX_BYTES = 72;

function exceedsBcryptLimit(plain: string): boolean {
  return Buffer.byteLength(plain, 'utf8') > BCRYPT_MAX_BYTES;
}

/**
 * Every `verify` does exactly one bcrypt comparison, so an unknown email, a
 * wrong password and an over-long password take the same time (BR-104-4).
 */
export class BcryptPasswordHasher implements PasswordHasher {
  private constructor(
    private readonly cost: number,
    /** Hash of a random secret nobody knows, so it never matches. */
    private readonly dummyHash: string,
  ) {}

  /** Prepares the dummy hash before the first request, at the same cost as real hashes. */
  static async create(cost: number): Promise<BcryptPasswordHasher> {
    const dummyHash = await bcrypt.hash(
      randomBytes(32).toString('base64'),
      cost,
    );
    return new BcryptPasswordHasher(cost, dummyHash);
  }

  /** Rejects passwords over 72 bytes instead of storing a hash that ignores their end. */
  async hash(plain: string): Promise<string> {
    if (exceedsBcryptLimit(plain)) {
      throw new RangeError(
        `The password exceeds ${BCRYPT_MAX_BYTES} bytes when UTF-8 encoded.`,
      );
    }
    return bcrypt.hash(plain, this.cost);
  }

  async verify(plain: string, hash: string | null): Promise<boolean> {
    if (hash === null || exceedsBcryptLimit(plain)) {
      // Spend the cost of a real check, then fail whatever the result.
      await bcrypt.compare(plain, this.dummyHash);
      return false;
    }
    return bcrypt.compare(plain, hash);
  }
}
