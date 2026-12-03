import { Module } from '@nestjs/common';
import { CLOCK, type Clock } from '../application/ports/clock.port';
import { PLAYER_NAMES } from '../application/ports/player-names.port';
import {
  SCORE_REPOSITORY,
  type ScoreRepository,
} from '../application/ports/score-repository.port';
import { GetLeaderboardUseCase } from '../application/use-cases/leaderboard/get-leaderboard.use-case';
import {
  GET_LEADERBOARD_USE_CASE,
  RANKING_STRATEGIES,
  type RankingStrategies,
  SUBMIT_SCORE_USE_CASE,
} from '../application/use-cases/leaderboard/leaderboard-use-case.tokens';
import { SubmitScoreUseCase } from '../application/use-cases/leaderboard/submit-score.use-case';
import { SUPPORTED_GAMES } from '../domain/games/supported-games';
import { BestScoreRanking } from '../domain/leaderboard/best-score-ranking';
import { SystemClock } from '../infrastructure/clock/system-clock';
import { PrismaPlayerNames } from '../infrastructure/prisma/prisma-player-names';
import { PrismaScoreRepository } from '../infrastructure/prisma/prisma-score.repository';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { LeaderboardController } from '../interfaces/http/leaderboard/leaderboard.controller';
import { AuthModule } from './auth.module';
import { PrismaModule } from './prisma.module';
import { withLogging } from './with-logging';

/**
 * The ranking rule of each game (BR-102-3). Every assessed game ranks by best
 * score; a variant that wins by fewer moves or less time replaces its entry
 * here and no use case changes.
 */
function rankingStrategies(): RankingStrategies {
  return new Map(
    SUPPORTED_GAMES.map((gameId) => [gameId, new BestScoreRanking()]),
  );
}

@Module({
  // AuthModule exports the token service that JwtAuthGuard needs.
  imports: [PrismaModule, AuthModule],
  controllers: [LeaderboardController],
  providers: [
    {
      provide: SCORE_REPOSITORY,
      useFactory: (prisma: PrismaService) => new PrismaScoreRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: PLAYER_NAMES,
      useFactory: (prisma: PrismaService) => new PrismaPlayerNames(prisma),
      inject: [PrismaService],
    },
    { provide: CLOCK, useClass: SystemClock },
    { provide: RANKING_STRATEGIES, useFactory: rankingStrategies },
    {
      provide: SUBMIT_SCORE_USE_CASE,
      useFactory: (scores: ScoreRepository, clock: Clock) =>
        withLogging(
          new SubmitScoreUseCase(scores, clock),
          'SubmitScoreUseCase',
        ),
      inject: [SCORE_REPOSITORY, CLOCK],
    },
    {
      provide: GET_LEADERBOARD_USE_CASE,
      useFactory: (scores: ScoreRepository, strategies: RankingStrategies) =>
        withLogging(
          new GetLeaderboardUseCase(scores, strategies),
          'GetLeaderboardUseCase',
        ),
      inject: [SCORE_REPOSITORY, RANKING_STRATEGIES],
    },
  ],
})
export class LeaderboardModule {}
