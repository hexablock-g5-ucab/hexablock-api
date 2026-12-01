import { Module } from '@nestjs/common';
import {
  PROGRESS_REPOSITORY,
  type ProgressRepository,
} from '../application/ports/progress-repository.port';
import {
  PROGRESS_MERGE_POLICIES,
  type ProgressMergePolicies,
  READ_PROGRESS_USE_CASE,
  SYNC_PROGRESS_USE_CASE,
} from '../application/use-cases/progress/progress-use-case.tokens';
import { ReadProgressUseCase } from '../application/use-cases/progress/read-progress.use-case';
import { SyncProgressUseCase } from '../application/use-cases/progress/sync-progress.use-case';
import { SUPPORTED_GAMES } from '../domain/games/supported-games';
import { KeepLatestDataPolicy } from '../domain/progress/keep-latest-data.policy';
import { PrismaProgressRepository } from '../infrastructure/prisma/prisma-progress.repository';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { ProgressController } from '../interfaces/http/progress/progress.controller';
import { AuthModule } from './auth.module';
import { PrismaModule } from './prisma.module';
import { withLogging } from './with-logging';

/**
 * The data merge policy of each game (BR-101-2). Every assessed game uses the
 * default; a variant with its own policy replaces its entry here and no use
 * case changes.
 */
function progressMergePolicies(): ProgressMergePolicies {
  return new Map(
    SUPPORTED_GAMES.map((gameId) => [gameId, new KeepLatestDataPolicy()]),
  );
}

@Module({
  // AuthModule exports the token service that JwtAuthGuard needs.
  imports: [PrismaModule, AuthModule],
  controllers: [ProgressController],
  providers: [
    {
      provide: PROGRESS_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        new PrismaProgressRepository(prisma),
      inject: [PrismaService],
    },
    { provide: PROGRESS_MERGE_POLICIES, useFactory: progressMergePolicies },
    {
      provide: READ_PROGRESS_USE_CASE,
      useFactory: (progress: ProgressRepository) =>
        withLogging(new ReadProgressUseCase(progress), 'ReadProgressUseCase'),
      inject: [PROGRESS_REPOSITORY],
    },
    {
      provide: SYNC_PROGRESS_USE_CASE,
      useFactory: (
        progress: ProgressRepository,
        policies: ProgressMergePolicies,
      ) =>
        withLogging(
          new SyncProgressUseCase(progress, policies),
          'SyncProgressUseCase',
        ),
      inject: [PROGRESS_REPOSITORY, PROGRESS_MERGE_POLICIES],
    },
  ],
})
export class ProgressModule {}
