import bcrypt from 'bcrypt';
import { BcryptPasswordHasher } from './bcrypt-password-hasher';

/**
 * Low so the suite stays fast, but above bcrypt's minimum (4), so a dummy hash
 * made at the minimum instead of the configured cost is caught. Production uses 12.
 */
const TEST_COST = 5;

describe('UC-104 Register, log in and read the player profile', () => {
  describe('BcryptPasswordHasher', () => {
    let hasher: BcryptPasswordHasher;

    beforeAll(async () => {
      hasher = await BcryptPasswordHasher.create(TEST_COST);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    // Log in step 3
    it.each([
      ['an ASCII password', 'correct-horse'],
      ['72 ASCII characters (72 bytes)', 'a'.repeat(72)],
      ['36 "ñ" (72 bytes)', 'ñ'.repeat(36)],
      ['a password made of spaces', '        '],
    ])(
      'should_accept_password_when_it_matches_its_hash_for_%s',
      async (_case, password) => {
        // Arrange
        const stored = await hasher.hash(password);

        // Act
        const valid = await hasher.verify(password, stored);

        // Assert
        expect(valid).toBe(true);
      },
    );

    // A3
    it('should_reject_password_when_it_differs_from_the_hash', async () => {
      // Arrange
      const stored = await hasher.hash('correct-horse');

      // Act
      const valid = await hasher.verify('correct-horsE', stored);

      // Assert
      expect(valid).toBe(false);
    });

    // BR-104-3
    it('should_not_store_the_password_when_hashing', async () => {
      // Act
      const stored = await hasher.hash('correct-horse');

      // Assert
      expect(stored).not.toContain('correct-horse');
      expect(bcrypt.getRounds(stored)).toBe(TEST_COST);
    });

    // Port contract: a null hash never matches.
    it.each([
      ['a typical password', 'correct-horse'],
      ['an empty password', ''],
      ['72 bytes', 'a'.repeat(72)],
    ])(
      'should_reject_any_password_when_no_account_matches_for_%s',
      async (_case, password) => {
        // Act
        const valid = await hasher.verify(password, null);

        // Assert
        expect(valid).toBe(false);
      },
    );

    // BR-104-4: an unknown email costs one comparison, like a wrong password.
    it('should_compare_exactly_once_with_the_configured_cost_when_no_account_matches', async () => {
      // Arrange
      const compare = jest.spyOn(bcrypt, 'compare');
      const hash = jest.spyOn(bcrypt, 'hash');

      // Act
      await hasher.verify('correct-horse', null);

      // Assert
      expect(compare).toHaveBeenCalledTimes(1);
      expect(bcrypt.getRounds(compare.mock.calls[0][1])).toBe(TEST_COST);
      expect(hash).not.toHaveBeenCalled();
    });

    // UC-104 open question 1: bcrypt alone ignores every byte after the 72nd.
    it('should_reject_password_when_only_its_first_72_bytes_match', async () => {
      // Arrange
      const stored = await hasher.hash('a'.repeat(72));

      // Act
      const valid = await hasher.verify(`${'a'.repeat(72)}b`, stored);

      // Assert
      expect(valid).toBe(false);
    });

    // BR-104-4
    it('should_compare_exactly_once_when_password_exceeds_72_bytes', async () => {
      // Arrange
      const stored = await hasher.hash('a'.repeat(72));
      const compare = jest.spyOn(bcrypt, 'compare');

      // Act
      await hasher.verify(`${'a'.repeat(72)}b`, stored);

      // Assert
      expect(compare).toHaveBeenCalledTimes(1);
    });

    // BR-104-3: never store a hash that silently ignores part of the password.
    it('should_refuse_to_hash_password_when_it_exceeds_72_bytes', async () => {
      // Act
      const result = hasher.hash('ñ'.repeat(37));

      // Assert
      await expect(result).rejects.toThrow(
        'The password exceeds 72 bytes when UTF-8 encoded.',
      );
    });
  });
});
