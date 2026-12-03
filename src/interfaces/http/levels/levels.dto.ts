import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import type { UpsertLevelInput } from '../../../application/use-cases/levels/upsert-level.use-case';
import type { GameId } from '../../../domain/games/supported-games';
import {
  LEVEL_DIFFICULTIES,
  type LevelDefinition,
  type LevelDifficulty,
} from '../../../domain/levels/level-definition';

/** `order` is stored in a PostgreSQL `integer` column (`sortOrder`). */
const MAX_INT32 = 2_147_483_647;

const BOARD_DESCRIPTION =
  'Board shape, e.g. { "shape": "hexagon", "radius": 3 } (schemas/level.schema.json)';
const SPEC_DESCRIPTION =
  "Game-specific section, validated by the game's ILevelSpecValidator";

/**
 * Level envelope the admin publishes. gameId and levelId come from the path;
 * they may also appear in the body so a level read back can be sent unchanged.
 * For the same reason the body may carry `version`, which the server ignores.
 */
export class UpsertLevelRequestDto {
  @ApiPropertyOptional({
    example: 'hexa-sort',
    description: 'Optional; must equal the gameId in the path',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  gameId?: string;

  @ApiPropertyOptional({
    example: 'sort-001',
    description: 'Optional; must equal the levelId in the path',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  levelId?: string;

  @ApiProperty({ minimum: 1, example: 1, description: 'Wire format version' })
  @IsInt()
  @Min(1)
  schemaVersion: number;

  @ApiPropertyOptional({
    minimum: 1,
    example: 1,
    description:
      'Optional and ignored; the content revision is managed by the server',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;

  @ApiProperty({
    minimum: 1,
    maximum: MAX_INT32,
    example: 1,
    description: 'Position in the list',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_INT32)
  order: number;

  @ApiPropertyOptional({
    enum: LEVEL_DIFFICULTIES,
    description: 'Omitted means none; a republish without it clears it',
  })
  @IsOptional()
  @IsIn(LEVEL_DIFFICULTIES)
  difficulty?: LevelDifficulty;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: BOARD_DESCRIPTION,
  })
  @IsObject()
  board: Record<string, unknown>;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: SPEC_DESCRIPTION,
  })
  @IsObject()
  spec: Record<string, unknown>;
}

export class LevelDefinitionResponseDto {
  @ApiProperty({ example: 'hexa-sort' })
  gameId: string;

  @ApiProperty({ example: 'sort-001' })
  levelId: string;

  @ApiProperty({ example: 1, description: 'Wire format version' })
  schemaVersion: number;

  @ApiProperty({
    example: 1,
    description: 'Content revision, managed by the server',
  })
  version: number;

  @ApiProperty({ example: 1 })
  order: number;

  @ApiPropertyOptional({
    enum: LEVEL_DIFFICULTIES,
    description: 'Left out when the level has none',
  })
  difficulty?: LevelDifficulty;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: BOARD_DESCRIPTION,
  })
  board: Record<string, unknown>;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: SPEC_DESCRIPTION,
  })
  spec: Record<string, unknown>;
}

/**
 * The use-case input of a publication. gameId and levelId come from the path
 * (the controller has checked that the body repeats them unchanged); a
 * `version` in the body is dropped, because the server manages it (BR-103-7).
 */
export function toUpsertLevelInput(
  gameId: GameId,
  levelId: string,
  body: UpsertLevelRequestDto,
): UpsertLevelInput {
  return {
    gameId,
    levelId,
    schemaVersion: body.schemaVersion,
    order: body.order,
    difficulty: body.difficulty,
    board: body.board,
    spec: body.spec,
  };
}

/**
 * The wire envelope of a stored level (BR-103-9). A level without difficulty
 * leaves the field out: the schema has no null difficulty, and a read-back
 * sent unchanged then keeps it empty.
 */
export function toLevelResponse(
  level: LevelDefinition,
): LevelDefinitionResponseDto {
  return {
    gameId: level.gameId,
    levelId: level.levelId,
    schemaVersion: level.schemaVersion,
    version: level.version,
    order: level.order,
    ...(level.difficulty === null ? {} : { difficulty: level.difficulty }),
    board: level.board,
    spec: level.spec,
  };
}

export function toLevelResponses(
  levels: readonly LevelDefinition[],
): LevelDefinitionResponseDto[] {
  return levels.map(toLevelResponse);
}
