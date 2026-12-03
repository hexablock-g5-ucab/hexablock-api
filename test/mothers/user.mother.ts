import { Role } from '../../src/domain/users/user';
import type { AuthenticatedUser } from '../../src/interfaces/http/auth/authenticated-user';

/** Account data of the scenarios that need an identity. */
export interface AccountRegistration {
  email: string;
  password: string;
  displayName: string;
}

/**
 * Users of UC-103. Registration data and the account a verified token
 * identifies come from separate methods.
 */
export class UserMother {
  /** The account a token of an admin identifies. */
  static authenticatedAdmin(): AuthenticatedUser {
    return { userId: 'user-admin', role: Role.ADMIN };
  }

  /** The account a token of a player identifies. */
  static authenticatedPlayer(): AuthenticatedUser {
    return { userId: 'user-player', role: Role.PLAYER };
  }

  /** The admin's credentials; the account is promoted outside the API (D1). */
  static adminRegistration(): AccountRegistration {
    return {
      email: 'admin@example.com',
      password: 'admin-correct-horse',
      displayName: 'Admin',
    };
  }

  /** A player who registers through the API. */
  static playerRegistration(): AccountRegistration {
    return {
      email: 'alice@example.com',
      password: 'correct-horse',
      displayName: 'Alice',
    };
  }
}
