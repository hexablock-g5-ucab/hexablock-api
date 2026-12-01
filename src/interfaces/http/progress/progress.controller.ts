import {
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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  READ_PROGRESS_USE_CASE,
  SYNC_PROGRESS_USE_CASE,
} from '../../../application/use-cases/progress/progress-use-case.tokens';
import type { ReadProgressInput } from '../../../application/use-cases/progress/read-progress.use-case';
import type { SyncProgressInput } from '../../../application/use-cases/progress/sync-progress.use-case';
import type { UseCase } from '../../../application/use-cases/use-case';
import type { GameId } from '../../../domain/games/supported-games';
import type { GameProgress } from '../../../domain/progress/game-progress';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiProblemResponses } from '../filters/api-problem-responses.decorator';
import { ApiGameIdParam, GameIdPipe } from '../game-id.pipe';
import {
  GameProgressResponseDto,
  SyncProgressRequestDto,
  toGameProgressResponse,
  toSyncProgressInput,
} from './progress.dto';

/**
 * UC-101. The guard runs before the gameId pipe, so a request without a valid
 * token gets 401 whatever its gameId. The player is always the token's
 * subject (BR-101-4).
 */
@ApiTags('progress')
@ApiBearerAuth()
@ApiGameIdParam()
@UseGuards(JwtAuthGuard)
@Controller('progress/:gameId')
export class ProgressController {
  constructor(
    @Inject(READ_PROGRESS_USE_CASE)
    private readonly readProgress: UseCase<ReadProgressInput, GameProgress>,
    @Inject(SYNC_PROGRESS_USE_CASE)
    private readonly syncProgress: UseCase<SyncProgressInput, GameProgress>,
  ) {}

  @Get()
  @ApiOperation({ summary: "Read the authenticated player's progress" })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Stored progress for this game',
    type: GameProgressResponseDto,
  })
  @ApiProblemResponses(400, 401)
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('gameId', GameIdPipe) gameId: GameId,
  ): Promise<GameProgressResponseDto> {
    const progress = await this.readProgress.execute({
      userId: user.userId,
      gameId,
    });
    return toGameProgressResponse(progress);
  }

  @Put()
  @ApiOperation({
    summary: 'Synchronise progress',
    description:
      'Merges monotonically: best scores take the maximum and completed levels the union.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Merged progress',
    type: GameProgressResponseDto,
  })
  @ApiProblemResponses(400, 401)
  async sync(
    @CurrentUser() user: AuthenticatedUser,
    @Param('gameId', GameIdPipe) gameId: GameId,
    @Body() body: SyncProgressRequestDto,
  ): Promise<GameProgressResponseDto> {
    const progress = await this.syncProgress.execute(
      toSyncProgressInput(user.userId, gameId, body),
    );
    return toGameProgressResponse(progress);
  }
}
