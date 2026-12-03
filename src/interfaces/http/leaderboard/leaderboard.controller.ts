import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  PLAYER_NAMES,
  type PlayerNames,
} from '../../../application/ports/player-names.port';
import type { LeaderboardQuery } from '../../../application/use-cases/leaderboard/get-leaderboard.use-case';
import {
  GET_LEADERBOARD_USE_CASE,
  SUBMIT_SCORE_USE_CASE,
} from '../../../application/use-cases/leaderboard/leaderboard-use-case.tokens';
import type { SubmitScoreInput } from '../../../application/use-cases/leaderboard/submit-score.use-case';
import type { UseCase } from '../../../application/use-cases/use-case';
import type { GameId } from '../../../domain/games/supported-games';
import type { RankedEntry } from '../../../domain/leaderboard/ranked-entry';
import type { ScoreEntry } from '../../../domain/leaderboard/score-entry';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiProblemResponses } from '../filters/api-problem-responses.decorator';
import { ApiGameIdParam, GameIdPipe } from '../game-id.pipe';
import {
  LeaderboardQueryDto,
  RankedEntryResponseDto,
  ScoreEntryResponseDto,
  SubmitScoreRequestDto,
  toLeaderboardQuery,
  toRankedEntryResponses,
  toScoreEntryResponse,
  toSubmitScoreInput,
} from './leaderboard.dto';

/**
 * UC-102. Submitting needs a token: the guard runs before the gameId pipe, so
 * a request without a valid token gets 401 whatever its gameId, and the
 * player is always the token's subject. The leaderboard is public.
 */
@ApiTags('leaderboard')
@ApiGameIdParam()
@Controller('games/:gameId')
export class LeaderboardController {
  constructor(
    @Inject(SUBMIT_SCORE_USE_CASE)
    private readonly submitScoreUseCase: UseCase<SubmitScoreInput, ScoreEntry>,
    @Inject(GET_LEADERBOARD_USE_CASE)
    private readonly getLeaderboard: UseCase<LeaderboardQuery, RankedEntry[]>,
    @Inject(PLAYER_NAMES)
    private readonly playerNames: PlayerNames,
  ) {}

  @Post('scores')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a finished game score' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Score recorded',
    type: ScoreEntryResponseDto,
  })
  @ApiProblemResponses(400, 401)
  async submitScore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('gameId', GameIdPipe) gameId: GameId,
    @Body() body: SubmitScoreRequestDto,
  ): Promise<ScoreEntryResponseDto> {
    const entry = await this.submitScoreUseCase.execute(
      toSubmitScoreInput(user.userId, gameId, body),
    );
    return toScoreEntryResponse(entry);
  }

  @Get('leaderboard')
  @ApiOperation({
    summary: 'Read the leaderboard of a game or one of its levels',
    description:
      "Ordered by the game's IRankingStrategy: one row per player, best first.",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Ranked entries, best first',
    type: [RankedEntryResponseDto],
  })
  @ApiProblemResponses(400)
  async leaderboard(
    @Param('gameId', GameIdPipe) gameId: GameId,
    @Query() query: LeaderboardQueryDto,
  ): Promise<RankedEntryResponseDto[]> {
    const rows = await this.getLeaderboard.execute(
      toLeaderboardQuery(gameId, query),
    );
    const names = await this.playerNames.displayNamesOf(
      rows.map((row) => row.userId),
    );
    return toRankedEntryResponses(rows, names);
  }
}
