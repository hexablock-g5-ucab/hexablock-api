import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { GetLevelsInput } from '../../../application/use-cases/levels/get-levels.use-case';
import {
  GET_LEVELS_USE_CASE,
  UPSERT_LEVEL_USE_CASE,
} from '../../../application/use-cases/levels/level-use-case.tokens';
import type { UpsertLevelInput } from '../../../application/use-cases/levels/upsert-level.use-case';
import type { UseCase } from '../../../application/use-cases/use-case';
import type { GameId } from '../../../domain/games/supported-games';
import type { LevelDefinition } from '../../../domain/levels/level-definition';
import { AdminGuard } from '../auth/admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiProblemResponses } from '../filters/api-problem-responses.decorator';
import { ApiGameIdParam, GameIdPipe } from '../game-id.pipe';
import {
  LevelDefinitionResponseDto,
  toLevelResponse,
  toLevelResponses,
  toUpsertLevelInput,
  UpsertLevelRequestDto,
} from './levels.dto';

/**
 * UC-103. Reading is public. Publishing needs a token of an admin: the guards
 * run before the pipes and body validation, so a request without a valid
 * token gets 401 and a player gets 403 whatever its path or body. Create and
 * update both answer 200 with the stored level, and an identical republish
 * keeps its version (BR-103-7).
 */
@ApiTags('levels')
@ApiGameIdParam()
@Controller('games/:gameId/levels')
export class LevelsController {
  constructor(
    @Inject(GET_LEVELS_USE_CASE)
    private readonly getLevels: UseCase<GetLevelsInput, LevelDefinition[]>,
    @Inject(UPSERT_LEVEL_USE_CASE)
    private readonly upsertLevel: UseCase<UpsertLevelInput, LevelDefinition>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List the level definitions of a game' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Level definitions ordered by order',
    type: [LevelDefinitionResponseDto],
  })
  @ApiProblemResponses(400)
  async list(
    @Param('gameId', GameIdPipe) gameId: GameId,
  ): Promise<LevelDefinitionResponseDto[]> {
    return toLevelResponses(await this.getLevels.execute({ gameId }));
  }

  @Put(':levelId')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Publish or update a level definition (admin)',
    description:
      'Stores board and spec together under (gameId, levelId). Idempotent: the version goes up only when the content changes.',
  })
  @ApiParam({ name: 'levelId', example: 'sort-001' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Stored level definition, on create and on update',
    type: LevelDefinitionResponseDto,
  })
  @ApiProblemResponses(400, 401, 403)
  async upsert(
    @Param('gameId', GameIdPipe) gameId: GameId,
    @Param('levelId') levelId: string,
    @Body() body: UpsertLevelRequestDto,
  ): Promise<LevelDefinitionResponseDto> {
    assertEnvelopeMatchesPath(body, gameId, levelId);
    const level = await this.upsertLevel.execute(
      toUpsertLevelInput(gameId, levelId, body),
    );
    return toLevelResponse(level);
  }
}

/** A body that repeats the envelope ids must name the same level as the path. */
function assertEnvelopeMatchesPath(
  body: UpsertLevelRequestDto,
  gameId: GameId,
  levelId: string,
): void {
  if (body.gameId !== undefined && body.gameId !== gameId) {
    throw new BadRequestException('gameId in the body must match the path');
  }
  if (body.levelId !== undefined && body.levelId !== levelId) {
    throw new BadRequestException('levelId in the body must match the path');
  }
}
