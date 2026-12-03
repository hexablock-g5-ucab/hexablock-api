import {
  type PlayerNamesPrismaClient,
  PrismaPlayerNames,
} from '../../src/infrastructure/prisma/prisma-player-names';
import { StubUserPrisma } from '../helpers/stub-user-prisma';

const REGISTERED_AT = new Date('2026-11-20T09:00:00.000Z');
const DATABASE_DOWN = new Error('connection lost');

/**
 * UC-102 read step 5: the Prisma adapter of the PlayerNames port on a stub of
 * the user table that never touches a database.
 */
export class PlayerNamesAdapterTestAPI {
  private readonly userTable = new StubUserPrisma();
  private readonly adapter = new PrismaPlayerNames(
    this.userTable as unknown as PlayerNamesPrismaClient,
  );
  private names?: ReadonlyMap<string, string>;
  private error?: unknown;

  givenThreeRegisteredPlayers(): this {
    this.userTable.seed(
      ['Alice', 'Bob', 'Carol'].map((displayName, index) => ({
        id: `player-${index + 1}`,
        email: `${displayName.toLowerCase()}@example.com`,
        passwordHash: 'stored-hash',
        displayName,
        role: 'PLAYER' as const,
        createdAt: REGISTERED_AT,
      })),
    );
    return this;
  }

  givenTheDatabaseFailsTheRead(): this {
    this.userTable.failNextRead(DATABASE_DOWN);
    return this;
  }

  async whenTheNamesAreAskedFor(userIds: readonly string[]): Promise<this> {
    try {
      this.names = await this.adapter.displayNamesOf(userIds);
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  /** The names found, by player id; nothing else is returned. */
  thenTheNamesAre(expected: Record<string, string>): this {
    expect(this.error).toBeUndefined();
    expect(Object.fromEntries(this.names ?? new Map())).toEqual(expected);
    return this;
  }

  thenTheDatabaseErrorIsPassedOn(): this {
    expect(this.error).toBe(DATABASE_DOWN);
    expect(this.names).toBeUndefined();
    return this;
  }
}
