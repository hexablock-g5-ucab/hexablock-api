import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EmailAlreadyRegisteredError } from '../../application/errors/email-already-registered.error';
import type {
  NewUser,
  UserCredentials,
  UserRepository,
} from '../../application/ports/user-repository.port';
import type { User } from '../../domain/users/user';
import { PrismaService } from './prisma.service';

/** Prisma error code for a unique-constraint violation. */
const UNIQUE_VIOLATION = 'P2002';

const USER_FIELDS = {
  id: true,
  email: true,
  displayName: true,
  role: true,
} as const satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof USER_FIELDS }>;

/** Copies only the User fields, so the hash or any other column never leaves by accident. */
function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
  };
}

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({
      where: { email },
      select: USER_FIELDS,
    });
    return row ? toUser(row) : null;
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: USER_FIELDS,
    });
    return row ? toUser(row) : null;
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const row = await this.prisma.user.findUnique({
      where: { email },
      select: { ...USER_FIELDS, passwordHash: true },
    });
    return row ? { user: toUser(row), passwordHash: row.passwordHash } : null;
  }

  async create(user: NewUser): Promise<User> {
    try {
      const row = await this.prisma.user.create({
        data: {
          email: user.email,
          passwordHash: user.passwordHash,
          displayName: user.displayName,
          role: user.role,
        },
        select: USER_FIELDS,
      });
      return toUser(row);
    } catch (error) {
      // `email` is the only unique column the client controls, so a
      // concurrent registration of the same email ends here (A2).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }
}
