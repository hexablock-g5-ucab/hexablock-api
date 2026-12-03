import type { SubmitScoreInput } from '../../src/application/use-cases/leaderboard/submit-score.use-case';
import type { GameId } from '../../src/domain/games/supported-games';
import { ScoreEntry } from '../../src/domain/leaderboard/score-entry';
import type {
  RankedEntryResponseDto,
  ScoreEntryResponseDto,
  SubmitScoreRequestDto,
} from '../../src/interfaces/http/leaderboard/leaderboard.dto';

/** The server time of every submission in the scenarios (the fixed clock). */
const SUBMITTED_AT = '2026-12-02T10:00:00.000Z';
/** When the entries of a seeded board were stored, before any submission. */
const BOARD_STORED_AT = '2026-12-01T09:00:00.000Z';
/** The largest value of a PostgreSQL `integer` column. */
const MAX_INT32 = 2_147_483_647;

/**
 * Score data of UC-102. Stored entries, use-case input, request bodies and
 * expected responses come from separate methods, never from one spread object.
 */
export class ScoreEntryMother {
  /** The instant the fixed clock of the scenarios returns. */
  static submittedAt(): Date {
    return new Date(SUBMITTED_AT);
  }

  /** A game-wide entry of `userId`, as the repository holds it after a game-wide submission. */
  static storedGameWideEntry(
    userId: string,
    gameId: GameId,
    score: number,
  ): ScoreEntry {
    return new ScoreEntry({
      userId,
      gameId,
      levelId: null,
      score,
      moves: 30,
      elapsedMs: 80_000,
      createdAt: new Date(SUBMITTED_AT),
    });
  }

  /** A Sort level entry of `userId`, as the repository already holds it. */
  static storedSortLevelEntry(
    userId: string,
    levelId: string,
    score: number,
  ): ScoreEntry {
    return new ScoreEntry({
      userId,
      gameId: 'hexa-sort',
      levelId,
      score,
      moves: 37,
      elapsedMs: 95_000,
      createdAt: new Date(BOARD_STORED_AT),
    });
  }

  /**
   * One game-wide entry for each of `userIds`, stored earlier. The first player
   * has the lowest score, so the ranking reverses the given order.
   */
  static storedBoard(gameId: GameId, userIds: readonly string[]): ScoreEntry[] {
    return userIds.map(
      (userId, index) =>
        new ScoreEntry({
          userId,
          gameId,
          levelId: null,
          score: 100 + index,
          moves: 25,
          elapsedMs: 70_000,
          createdAt: new Date(BOARD_STORED_AT),
        }),
    );
  }

  /** What the client asks to store for `userId`: a finished game, with a level when given. */
  static submitInput(
    userId: string,
    gameId: GameId,
    levelId?: string,
  ): SubmitScoreInput {
    return {
      userId,
      gameId,
      levelId,
      score: 2400,
      moves: 33,
      elapsedMs: 90_000,
    };
  }

  /** What the app sends after finishing the first Sort level. */
  static sortLevelSubmitRequest(): SubmitScoreRequestDto {
    return { score: 4500, moves: 37, elapsedMs: 95_000, levelId: 'sort-001' };
  }

  /** What the server answers after storing `sortLevelSubmitRequest`. */
  static sortLevelSubmitResponse(): ScoreEntryResponseDto {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      score: 4500,
      moves: 37,
      elapsedMs: 95_000,
      createdAt: SUBMITTED_AT,
    };
  }

  /** What the app sends after finishing a game without levels. */
  static gameWideSubmitRequest(score: number): SubmitScoreRequestDto {
    return { score, moves: 30, elapsedMs: 80_000 };
  }

  /** What the app sends after finishing level `levelId` of a Sort game. */
  static levelSubmitRequest(
    levelId: string,
    score: number,
  ): SubmitScoreRequestDto {
    return { score, moves: 37, elapsedMs: 95_000, levelId };
  }

  /** What the server answers after storing `gameWideSubmitRequest(score)`. */
  static gameWideSubmitResponse(
    gameId: GameId,
    score: number,
  ): ScoreEntryResponseDto {
    return {
      gameId,
      levelId: null,
      score,
      moves: 30,
      elapsedMs: 80_000,
      createdAt: SUBMITTED_AT,
    };
  }

  /** The leaderboard row of a player whose best is `gameWideSubmitRequest(score)`. */
  static gameWideRow(
    rank: number,
    displayName: string,
    score: number,
  ): RankedEntryResponseDto {
    return {
      rank,
      displayName,
      score,
      moves: 30,
      elapsedMs: 80_000,
      createdAt: SUBMITTED_AT,
    };
  }

  /** The leaderboard row of a player whose best is `levelSubmitRequest(levelId, score)`. */
  static levelRow(
    rank: number,
    displayName: string,
    score: number,
  ): RankedEntryResponseDto {
    return {
      rank,
      displayName,
      score,
      moves: 37,
      elapsedMs: 95_000,
      createdAt: SUBMITTED_AT,
    };
  }

  /** The leaderboard row of a Sort level entry stored by `storedSortLevelEntry`. */
  static storedLevelRow(
    rank: number,
    displayName: string,
    score: number,
  ): RankedEntryResponseDto {
    return {
      rank,
      displayName,
      score,
      moves: 37,
      elapsedMs: 95_000,
      createdAt: BOARD_STORED_AT,
    };
  }

  /** Invalid request input: a negative score. */
  static submitRequestWithNegativeScore(): object {
    return { score: -1, moves: 30, elapsedMs: 80_000 };
  }

  /** Invalid request input: the body tries to name the player. */
  static submitRequestNamingAPlayer(): object {
    return { score: 1200, moves: 30, elapsedMs: 80_000, userId: 'someone' };
  }

  /** Invalid request input: negative moves, no elapsedMs and an unknown field. */
  static submitRequestWithSeveralErrors(): object {
    return { score: 10, moves: -1, stars: 3 };
  }

  /** Invalid request input: `field` just above a PostgreSQL integer. */
  static submitRequestAboveTheIntegerRange(
    field: 'score' | 'moves' | 'elapsedMs',
  ): object {
    return {
      score: 1200,
      moves: 30,
      elapsedMs: 80_000,
      [field]: MAX_INT32 + 1,
    };
  }

  /** Valid request input: every number at the top of a PostgreSQL integer. */
  static submitRequestAtTheTopOfTheIntegerRange(): SubmitScoreRequestDto {
    return { score: MAX_INT32, moves: MAX_INT32, elapsedMs: MAX_INT32 };
  }

  /** What the server answers after storing `submitRequestAtTheTopOfTheIntegerRange`. */
  static topOfTheIntegerRangeResponse(gameId: GameId): ScoreEntryResponseDto {
    return {
      gameId,
      levelId: null,
      score: MAX_INT32,
      moves: MAX_INT32,
      elapsedMs: MAX_INT32,
      createdAt: SUBMITTED_AT,
    };
  }
}
