import type { PrismaClient } from '@prisma/client';
import type { PlayerNames } from '../../application/ports/player-names.port';

/**
 * The part of the Prisma client this adapter uses. `PrismaService` extends
 * `PrismaClient`, so the module wiring can pass it through a factory.
 */
export type PlayerNamesPrismaClient = Pick<PrismaClient, 'user'>;

/**
 * Prisma adapter of the PlayerNames port (UC-102 read step 5). One query for
 * the whole board, reading only `id` and `displayName`: no email, hash or
 * role leaves the user table.
 */
export class PrismaPlayerNames implements PlayerNames {
  constructor(private readonly prisma: PlayerNamesPrismaClient) {}

  async displayNamesOf(
    userIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { id: true, displayName: true },
    });
    return new Map(rows.map((row) => [row.id, row.displayName]));
  }
}
