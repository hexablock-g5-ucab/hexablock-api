import type { Prisma, PrismaClient } from '@prisma/client';
import type { ScoreRepository } from '../../application/ports/score-repository.port';
import {
  type GameId,
  isSupportedGame,
} from '../../domain/games/supported-games';
import { ScoreEntry } from '../../domain/leaderboard/score-entry';

/**
 * The part of the Prisma client this adapter uses. `PrismaService` extends
 * `PrismaClient`, so the module wiring can pass it through a factory.
 */
export type ScorePrismaClient = Pick<PrismaClient, 'score'>;

/** The columns a ScoreEntry needs; the row id stays in the database. */
const ENTRY_FIELDS = {
  userId: true,
  gameId: true,
  levelId: true,
  score: true,
  moves: true,
  elapsedMs: true,
  createdAt: true,
} as const satisfies Prisma.ScoreSelect;

type ScoreRow = Prisma.ScoreGetPayload<{ select: typeof ENTRY_FIELDS }>;

/**
 * Prisma adapter of the score port (UC-102). Every read filters by both
 * `gameId` and `levelId` (BR-102-1, BR-102-2, statement 3.6).
 *
 * The whole board is read and ranked in memory by the gameId's
 * IRankingStrategy (class model v6.3), so any strategy works. The cost grows
 * with the number of finished games on the board; AI-017 records the
 * measurements and the port change to make if that volume grows.
 */
export class PrismaScoreRepository implements ScoreRepository {
  constructor(private readonly prisma: ScorePrismaClient) {}

  /** `createdAt` is the server time set by the use case, not the column default. */
  async add(entry: ScoreEntry): Promise<void> {
    await this.prisma.score.create({
      data: {
        userId: entry.userId,
        gameId: entry.gameId,
        levelId: entry.levelId,
        score: entry.score,
        moves: entry.moves,
        elapsedMs: entry.elapsedMs,
        createdAt: entry.createdAt,
      },
      select: { id: true },
    });
  }

  /**
   * `levelId: null` becomes `"levelId" IS NULL`: only game-wide entries.
   * Rows come oldest first, then by id, so a full tie in the ranking
   * (BR-102-5) keeps the same order on every request.
   */
  async listByGame(
    gameId: GameId,
    levelId: string | null,
  ): Promise<ScoreEntry[]> {
    const rows = await this.prisma.score.findMany({
      where: { gameId, levelId },
      select: ENTRY_FIELDS,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toScoreEntry);
  }
}

/**
 * `gameId` and `levelId` come from the row, not from the arguments, so the
 * use case's own gameId and levelId filter still sees a row of another board
 * if a query ever filters wrongly.
 */
function toScoreEntry(row: ScoreRow): ScoreEntry {
  if (!isSupportedGame(row.gameId)) {
    throw new Error('A stored score has an unsupported gameId');
  }
  return new ScoreEntry({
    userId: row.userId,
    gameId: row.gameId,
    levelId: row.levelId,
    score: row.score,
    moves: row.moves,
    elapsedMs: row.elapsedMs,
    createdAt: row.createdAt,
  });
}
