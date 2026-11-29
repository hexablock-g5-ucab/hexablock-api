import { isDeepStrictEqual } from 'node:util';
import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  ProgressChange,
  ProgressRepository,
} from '../../application/ports/progress-repository.port';
import type { GameId } from '../../domain/games/supported-games';
import { GameProgress } from '../../domain/progress/game-progress';
import type { LevelProgress } from '../../domain/progress/level-progress';
import type { ProgressData } from '../../domain/progress/progress-merge-policy';

/**
 * The part of the Prisma client this adapter uses. `PrismaService` extends
 * `PrismaClient`, so the module wiring can pass it through a factory.
 */
export type ProgressPrismaClient = Pick<
  PrismaClient,
  '$transaction' | 'gameProgress' | 'levelProgress'
>;

type GameProgressRow = Prisma.GameProgressGetPayload<object>;
type LevelProgressRow = Prisma.LevelProgressGetPayload<object>;

/**
 * Prisma adapter of the progress port (UC-101). Every query filters by both
 * `userId` and `gameId` (BR-101-4, statement 3.6).
 */
export class PrismaProgressRepository implements ProgressRepository {
  constructor(private readonly prisma: ProgressPrismaClient) {}

  async find(userId: string, gameId: GameId): Promise<GameProgress | null> {
    const [game, levels] = await this.prisma.$transaction([
      this.prisma.gameProgress.findUnique({
        where: { userId_gameId: { userId, gameId } },
      }),
      this.prisma.levelProgress.findMany({ where: { userId, gameId } }),
    ]);
    return game === null ? null : toGameProgress(userId, gameId, game, levels);
  }

  /**
   * One interactive transaction (BR-101-5):
   * 1. insert an empty row if none exists, so the first sync also has a row to lock;
   * 2. lock the row with `SELECT … FOR UPDATE`: an overlapping update of the
   *    same player and game waits here until this transaction ends;
   * 3. read the stored progress, apply `change`, write the game row and only
   *    the levels that changed.
   * It relies on the default READ COMMITTED isolation: after waiting for the
   * lock, each statement sees what the previous update committed.
   */
  update(
    userId: string,
    gameId: GameId,
    change: ProgressChange,
  ): Promise<GameProgress> {
    return this.prisma.$transaction(async (tx) => {
      const { count: created } = await tx.gameProgress.createMany({
        data: [{ userId, gameId }],
        skipDuplicates: true,
      });
      await tx.$queryRaw`SELECT 1 FROM "GameProgress" WHERE "userId" = ${userId} AND "gameId" = ${gameId} FOR UPDATE`;
      const levelRows = await tx.levelProgress.findMany({
        where: { userId, gameId },
      });
      const stored =
        created > 0
          ? null
          : toGameProgress(
              userId,
              gameId,
              await tx.gameProgress.findUniqueOrThrow({
                where: { userId_gameId: { userId, gameId } },
              }),
              levelRows,
            );

      const next = change(stored);
      if (next.userId !== userId || next.gameId !== gameId) {
        throw new Error(
          'A progress change cannot move progress to another player or game',
        );
      }

      await tx.gameProgress.update({
        where: { userId_gameId: { userId, gameId } },
        data: { bestScore: next.bestScore, data: toJson(next.data) },
      });
      await writeChangedLevels(tx, userId, gameId, levelRows, next.levels);
      return next;
    });
  }
}

async function writeChangedLevels(
  tx: Prisma.TransactionClient,
  userId: string,
  gameId: GameId,
  storedRows: readonly LevelProgressRow[],
  levels: readonly LevelProgress[],
): Promise<void> {
  const rowsById = new Map(storedRows.map((row) => [row.levelId, row]));
  const created = levels.filter((level) => !rowsById.has(level.levelId));
  const changed = levels.filter((level) => {
    const row = rowsById.get(level.levelId);
    return row !== undefined && !sameLevel(row, level);
  });

  if (created.length > 0) {
    await tx.levelProgress.createMany({
      data: created.map((level) => ({
        userId,
        gameId,
        levelId: level.levelId,
        ...levelFields(level),
      })),
    });
  }
  for (const level of changed) {
    await tx.levelProgress.update({
      where: {
        userId_gameId_levelId: { userId, gameId, levelId: level.levelId },
      },
      data: levelFields(level),
    });
  }
}

function levelFields(level: LevelProgress) {
  return {
    bestScore: level.bestScore,
    completedAt: level.completedAt,
    data: toJson(level.data),
  };
}

/** True when the stored row already holds `level`. JSON key order does not matter. */
function sameLevel(row: LevelProgressRow, level: LevelProgress): boolean {
  return (
    row.bestScore === level.bestScore &&
    (row.completedAt?.getTime() ?? null) ===
      (level.completedAt?.getTime() ?? null) &&
    isDeepStrictEqual(row.data, level.data)
  );
}

/** Rows are already filtered by userId and gameId; the arguments keep the GameId type. */
function toGameProgress(
  userId: string,
  gameId: GameId,
  game: GameProgressRow,
  levels: readonly LevelProgressRow[],
): GameProgress {
  return GameProgress.create({
    userId,
    gameId,
    bestScore: game.bestScore,
    data: toProgressData(game.data),
    levels: levels.map((row) => ({
      levelId: row.levelId,
      bestScore: row.bestScore,
      completedAt: row.completedAt,
      data: toProgressData(row.data),
    })),
  });
}

/** D5: a stored value that is not a JSON object is corruption, never read as `{}`. */
function toProgressData(value: Prisma.JsonValue): ProgressData {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Stored progress data is not a JSON object');
  }
  return value;
}

function toJson(data: ProgressData): Prisma.InputJsonObject {
  return data as Prisma.InputJsonObject;
}
