import { Prisma } from '@prisma/client';
import { EmailAlreadyRegisteredError } from '../../application/errors/email-already-registered.error';
import { Role } from '../../domain/users/user';
import { PrismaUserRepository } from './prisma-user.repository';
import type { PrismaService } from './prisma.service';

/** A full database row: more than a User, including the hash. */
const ROW = {
  id: 'user-1',
  email: 'player@example.com',
  passwordHash: '$2b$12$stored-hash',
  displayName: 'Player',
  role: 'PLAYER',
  createdAt: new Date('2026-11-29T10:00:00.000Z'),
};

const NEW_USER = {
  email: 'player@example.com',
  passwordHash: '$2b$12$stored-hash',
  displayName: 'Player',
  role: Role.PLAYER,
};

/**
 * Stub of the Prisma user delegate. It ignores `select` and returns whole rows,
 * so the tests show what the adapter itself lets out.
 */
function repositoryWith(user: {
  findUnique?: jest.Mock;
  create?: jest.Mock;
}): PrismaUserRepository {
  return new PrismaUserRepository({ user } as unknown as PrismaService);
}

function uniqueViolation(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    'Unique constraint failed on the fields: (`email`)',
    { code: 'P2002', clientVersion: Prisma.prismaVersion.client },
  );
}

describe('UC-104 Register, log in and read the player profile', () => {
  describe('PrismaUserRepository', () => {
    // BR-104-3
    it('should_return_profile_fields_without_hash_when_finding_by_email', async () => {
      // Arrange
      const users = repositoryWith({
        findUnique: jest.fn().mockResolvedValue(ROW),
      });

      // Act
      const user = await users.findByEmail('player@example.com');

      // Assert
      expect(user).toEqual({
        id: 'user-1',
        email: 'player@example.com',
        displayName: 'Player',
        role: Role.PLAYER,
      });
    });

    // BR-104-3, read profile step 2
    it('should_return_profile_fields_without_hash_when_finding_by_id', async () => {
      // Arrange
      const users = repositoryWith({
        findUnique: jest.fn().mockResolvedValue(ROW),
      });

      // Act
      const user = await users.findById('user-1');

      // Assert
      expect(user).toEqual({
        id: 'user-1',
        email: 'player@example.com',
        displayName: 'Player',
        role: Role.PLAYER,
      });
    });

    // A3, A5
    it.each([
      [
        'findByEmail',
        (u: PrismaUserRepository) => u.findByEmail('nobody@example.com'),
      ],
      ['findById', (u: PrismaUserRepository) => u.findById('user-404')],
      [
        'findCredentialsByEmail',
        (u: PrismaUserRepository) =>
          u.findCredentialsByEmail('nobody@example.com'),
      ],
    ])('should_return_null_when_%s_finds_no_account', async (_case, find) => {
      // Arrange
      const users = repositoryWith({
        findUnique: jest.fn().mockResolvedValue(null),
      });

      // Act
      const result = await find(users);

      // Assert
      expect(result).toBeNull();
    });

    // Log in step 3
    it('should_return_hash_with_user_when_reading_credentials', async () => {
      // Arrange
      const users = repositoryWith({
        findUnique: jest.fn().mockResolvedValue(ROW),
      });

      // Act
      const credentials =
        await users.findCredentialsByEmail('player@example.com');

      // Assert
      expect(credentials).toEqual({
        user: {
          id: 'user-1',
          email: 'player@example.com',
          displayName: 'Player',
          role: Role.PLAYER,
        },
        passwordHash: '$2b$12$stored-hash',
      });
    });

    // BR-104-2: the adapter stores the role chosen by the use case.
    it('should_persist_the_role_chosen_by_the_use_case_when_creating', async () => {
      // Arrange
      const users = repositoryWith({
        create: jest.fn(({ data }: { data: typeof NEW_USER }) =>
          Promise.resolve({ ...ROW, ...data, id: 'user-2' }),
        ),
      });

      // Act
      const user = await users.create({ ...NEW_USER, role: Role.ADMIN });

      // Assert
      expect(user).toEqual({
        id: 'user-2',
        email: 'player@example.com',
        displayName: 'Player',
        role: Role.ADMIN,
      });
    });

    // A2, BR-104-1: the database unique index decides a concurrent registration.
    it('should_report_email_taken_when_database_rejects_a_duplicate', async () => {
      // Arrange
      const users = repositoryWith({
        create: jest.fn().mockRejectedValue(uniqueViolation()),
      });

      // Act
      const result = users.create(NEW_USER);

      // Assert
      await expect(result).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
    });

    it.each([
      [
        'another Prisma error',
        new Prisma.PrismaClientKnownRequestError('Foreign key failed', {
          code: 'P2003',
          clientVersion: Prisma.prismaVersion.client,
        }),
      ],
      ['a connection error', new Error('connection refused')],
    ])(
      'should_rethrow_unchanged_when_database_fails_with_%s',
      async (_case, failure) => {
        // Arrange
        const users = repositoryWith({
          create: jest.fn().mockRejectedValue(failure),
        });

        // Act
        const result = users.create(NEW_USER);

        // Assert
        await expect(result).rejects.toBe(failure);
      },
    );
  });
});
