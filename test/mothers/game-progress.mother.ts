import type { GameId } from '../../src/domain/games/supported-games';
import { GameProgress } from '../../src/domain/progress/game-progress';
import type {
  GameProgressResponseDto,
  SyncProgressRequestDto,
} from '../../src/interfaces/http/progress/progress.dto';

const COMPLETED_AT = '2026-11-25T10:00:00.000Z';
/** The largest value of a PostgreSQL `integer` column. */
const MAX_INT32 = 2_147_483_647;

/**
 * Progress data of UC-101. Stored progress, request bodies and expected
 * responses come from separate methods, never from one spread object.
 */
export class GameProgressMother {
  /** Sort progress of `userId` as the repository already holds it. */
  static storedSortProgress(userId: string): GameProgress {
    return GameProgress.create({
      userId,
      gameId: 'hexa-sort',
      bestScore: 800,
      data: { theme: 'dark' },
      levels: [
        {
          levelId: 'sort-001',
          bestScore: 800,
          completedAt: new Date('2026-11-15T12:00:00.000Z'),
          data: { moves: 20 },
        },
      ],
    });
  }

  /** What the server answers when reading `storedSortProgress`. */
  static storedSortProgressResponse(): GameProgressResponseDto {
    return {
      gameId: 'hexa-sort',
      bestScore: 800,
      data: { theme: 'dark' },
      levels: [
        {
          levelId: 'sort-001',
          bestScore: 800,
          completedAt: '2026-11-15T12:00:00.000Z',
          data: { moves: 20 },
        },
      ],
    };
  }

  /** Progress of `userId` for `gameId` with game data only, as stored. */
  static storedProgressWithData(userId: string, gameId: GameId): GameProgress {
    return GameProgress.create({
      userId,
      gameId,
      bestScore: 300,
      data: { theme: 'dark' },
      levels: [],
    });
  }

  /** What the app sends after completing the first Sort level. */
  static sortSyncRequest(): SyncProgressRequestDto {
    return {
      bestScore: 1200,
      data: { coins: 3 },
      levels: [
        {
          levelId: 'sort-001',
          bestScore: 1200,
          completedAt: COMPLETED_AT,
          data: { moves: 12 },
        },
      ],
    };
  }

  /** What the server answers after storing `sortSyncRequest` on empty progress. */
  static sortProgressResponse(): GameProgressResponseDto {
    return {
      gameId: 'hexa-sort',
      bestScore: 1200,
      data: { coins: 3 },
      levels: [
        {
          levelId: 'sort-001',
          bestScore: 1200,
          completedAt: COMPLETED_AT,
          data: { moves: 12 },
        },
      ],
    };
  }

  /** A later sync from another device: a lower score and no level data. */
  static lowerScoreSyncRequest(): SyncProgressRequestDto {
    return {
      bestScore: 500,
      levels: [{ levelId: 'sort-001', bestScore: 400 }],
    };
  }

  /** A fresh install that syncs before it pulls: no score and empty data. */
  static freshInstallSyncRequest(): SyncProgressRequestDto {
    return { bestScore: 0, data: {} };
  }

  /** What the server answers for a player who has not synced `gameId` yet. */
  static emptyProgressResponse(gameId: GameId): GameProgressResponseDto {
    return { gameId, bestScore: 0, data: {}, levels: [] };
  }

  /** Invalid request input: the body tries to name the player. */
  static syncRequestNamingAPlayer(): object {
    return { bestScore: 1200, userId: 'someone-else' };
  }

  /** Invalid request input: a negative score. */
  static syncRequestWithNegativeScore(): object {
    return { bestScore: -1 };
  }

  /** Invalid request input: a game score just above a PostgreSQL integer. */
  static syncRequestAboveTheScoreRange(): object {
    return { bestScore: MAX_INT32 + 1 };
  }

  /** Invalid request input: a level score just above a PostgreSQL integer. */
  static syncRequestWithALevelAboveTheScoreRange(): object {
    return {
      bestScore: 10,
      levels: [{ levelId: 'sort-001', bestScore: MAX_INT32 + 1 }],
    };
  }

  /** Valid request input: both scores at the top of a PostgreSQL integer. */
  static syncRequestAtTheTopOfTheScoreRange(): SyncProgressRequestDto {
    return {
      bestScore: MAX_INT32,
      levels: [{ levelId: 'sort-001', bestScore: MAX_INT32 }],
    };
  }

  /** What the server answers after storing `syncRequestAtTheTopOfTheScoreRange` on empty progress. */
  static topOfTheScoreRangeResponse(): GameProgressResponseDto {
    return {
      gameId: 'hexa-sort',
      bestScore: MAX_INT32,
      data: {},
      levels: [
        {
          levelId: 'sort-001',
          bestScore: MAX_INT32,
          completedAt: null,
          data: {},
        },
      ],
    };
  }
}
