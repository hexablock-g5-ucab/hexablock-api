import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type { SyncProgressInput } from '../../../application/use-cases/progress/sync-progress.use-case';
import type { GameId } from '../../../domain/games/supported-games';
import type { GameProgress } from '../../../domain/progress/game-progress';

/** Scores are stored in PostgreSQL `integer` columns. */
const MAX_SCORE = 2_147_483_647;

const GAME_DATA_DESCRIPTION =
  "Game-specific progress data, merged by the game's IProgressMergePolicy";

export class LevelProgressDto {
  @ApiProperty({ example: 'sort-001' })
  @IsString()
  @IsNotEmpty()
  levelId: string;

  @ApiProperty({ minimum: 0, maximum: MAX_SCORE, example: 1200 })
  @IsInt()
  @Min(0)
  @Max(MAX_SCORE)
  bestScore: number;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When the level was first completed; absent if not completed',
  })
  @IsOptional()
  @IsDateString()
  completedAt?: string | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Level-specific data of the game',
  })
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}

export class SyncProgressRequestDto {
  @ApiProperty({ minimum: 0, maximum: MAX_SCORE, example: 4500 })
  @IsInt()
  @Min(0)
  @Max(MAX_SCORE)
  bestScore: number;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: GAME_DATA_DESCRIPTION,
  })
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @ApiPropertyOptional({
    type: [LevelProgressDto],
    description: 'Per-level progress; only level-based games send it',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LevelProgressDto)
  levels?: LevelProgressDto[];
}

export class GameProgressResponseDto {
  @ApiProperty({ example: 'hexa-sort' })
  gameId: string;

  @ApiProperty({ minimum: 0, example: 4500 })
  bestScore: number;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: GAME_DATA_DESCRIPTION,
  })
  data: Record<string, unknown>;

  @ApiProperty({ type: [LevelProgressDto] })
  levels: LevelProgressDto[];
}

/**
 * The use-case input of a sync. The player comes from the verified token and
 * the gameId from the path, never from the body (BR-101-4).
 */
export function toSyncProgressInput(
  userId: string,
  gameId: GameId,
  body: SyncProgressRequestDto,
): SyncProgressInput {
  return {
    userId,
    gameId,
    bestScore: body.bestScore,
    data: body.data,
    levels: body.levels?.map((level) => ({
      levelId: level.levelId,
      bestScore: level.bestScore,
      completedAt: level.completedAt ? new Date(level.completedAt) : null,
      data: level.data,
    })),
  };
}

/** The wire shape of stored progress; instants leave as ISO 8601 strings. */
export function toGameProgressResponse(
  progress: GameProgress,
): GameProgressResponseDto {
  return {
    gameId: progress.gameId,
    bestScore: progress.bestScore,
    data: { ...progress.data },
    levels: progress.levels.map((level) => ({
      levelId: level.levelId,
      bestScore: level.bestScore,
      completedAt: level.completedAt?.toISOString() ?? null,
      data: { ...level.data },
    })),
  };
}
