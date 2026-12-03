import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  DEFAULT_LEADERBOARD_LIMIT,
  type LeaderboardQuery,
  MAX_LEADERBOARD_LIMIT,
} from '../../../application/use-cases/leaderboard/get-leaderboard.use-case';
import type { SubmitScoreInput } from '../../../application/use-cases/leaderboard/submit-score.use-case';
import type { GameId } from '../../../domain/games/supported-games';
import type { RankedEntry } from '../../../domain/leaderboard/ranked-entry';
import type { ScoreEntry } from '../../../domain/leaderboard/score-entry';

/** Scores, moves and durations are stored in PostgreSQL `integer` columns. */
const MAX_INT32 = 2_147_483_647;

export class SubmitScoreRequestDto {
  @ApiProperty({ minimum: 0, maximum: MAX_INT32, example: 4500 })
  @IsInt()
  @Min(0)
  @Max(MAX_INT32)
  score: number;

  @ApiProperty({ minimum: 0, maximum: MAX_INT32, example: 37 })
  @IsInt()
  @Min(0)
  @Max(MAX_INT32)
  moves: number;

  @ApiProperty({
    minimum: 0,
    maximum: MAX_INT32,
    example: 95000,
    description: 'Duration in ms',
  })
  @IsInt()
  @Min(0)
  @Max(MAX_INT32)
  elapsedMs: number;

  @ApiPropertyOptional({
    example: 'sort-001',
    description:
      'Level of a level-based game (hexa-sort); omit for games without levels',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  levelId?: string;
}

/** A stored score. The database id is not part of the contract (UC-102). */
export class ScoreEntryResponseDto {
  @ApiProperty({ example: 'hexa-sort' })
  gameId: string;

  @ApiProperty({ type: String, nullable: true, example: 'sort-001' })
  levelId: string | null;

  @ApiProperty({ example: 4500 })
  score: number;

  @ApiProperty({ example: 37 })
  moves: number;

  @ApiProperty({ example: 95000 })
  elapsedMs: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class LeaderboardQueryDto {
  @ApiPropertyOptional({
    example: 'sort-001',
    description:
      'Rank one level of a level-based game; omit for the game-wide leaderboard',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  levelId?: string;

  /** The range itself is checked by GetLeaderboardUseCase (BR-102-9). */
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: MAX_LEADERBOARD_LIMIT,
    default: DEFAULT_LEADERBOARD_LIMIT,
    description: 'How many ranked rows to return',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}

export class RankedEntryResponseDto {
  @ApiProperty({ minimum: 1, example: 1 })
  rank: number;

  @ApiProperty({ example: 'Daniel' })
  displayName: string;

  @ApiProperty({ example: 4500 })
  score: number;

  @ApiProperty({ example: 37 })
  moves: number;

  @ApiProperty({ example: 95000 })
  elapsedMs: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

/**
 * The use-case input of a submission. The player comes from the verified
 * token and the gameId from the path, never from the body.
 */
export function toSubmitScoreInput(
  userId: string,
  gameId: GameId,
  body: SubmitScoreRequestDto,
): SubmitScoreInput {
  return {
    userId,
    gameId,
    levelId: body.levelId,
    score: body.score,
    moves: body.moves,
    elapsedMs: body.elapsedMs,
  };
}

/** The wire shape of a stored entry; the instant leaves as an ISO 8601 string. */
export function toScoreEntryResponse(entry: ScoreEntry): ScoreEntryResponseDto {
  return {
    gameId: entry.gameId,
    levelId: entry.levelId,
    score: entry.score,
    moves: entry.moves,
    elapsedMs: entry.elapsedMs,
    createdAt: entry.createdAt.toISOString(),
  };
}

export function toLeaderboardQuery(
  gameId: GameId,
  query: LeaderboardQueryDto,
): LeaderboardQuery {
  return { gameId, levelId: query.levelId, limit: query.limit };
}

/**
 * Names each ranked row. Every score row references an existing user, so a
 * missing name means inconsistent data and fails the request.
 */
export function toRankedEntryResponses(
  rows: readonly RankedEntry[],
  names: ReadonlyMap<string, string>,
): RankedEntryResponseDto[] {
  return rows.map((row) => {
    const displayName = names.get(row.userId);
    if (displayName === undefined) {
      throw new Error('A ranked player has no display name');
    }
    return {
      rank: row.rank,
      displayName,
      score: row.score,
      moves: row.moves,
      elapsedMs: row.elapsedMs,
      createdAt: row.createdAt.toISOString(),
    };
  });
}
