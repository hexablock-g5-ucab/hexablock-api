import { Module } from '@nestjs/common';
import {
  LEVEL_REPOSITORY,
  type LevelRepository,
} from '../application/ports/level-repository.port';
import { GetLevelsUseCase } from '../application/use-cases/levels/get-levels.use-case';
import type { LevelSpecValidators } from '../application/use-cases/levels/level-spec-validators';
import {
  GET_LEVELS_USE_CASE,
  LEVEL_SPEC_VALIDATORS,
  UPSERT_LEVEL_USE_CASE,
} from '../application/use-cases/levels/level-use-case.tokens';
import { UpsertLevelUseCase } from '../application/use-cases/levels/upsert-level.use-case';
import { hasLevels, SUPPORTED_GAMES } from '../domain/games/supported-games';
import type { ILevelSpecValidator } from '../domain/levels/level-spec-validator';
import { SortLevelSpecValidator } from '../domain/levels/sort-level-spec.validator';
import { PrismaLevelRepository } from '../infrastructure/prisma/prisma-level.repository';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { LevelsController } from '../interfaces/http/levels/levels.controller';
import { AuthModule } from './auth.module';
import { PrismaModule } from './prisma.module';
import { withLogging } from './with-logging';

/**
 * The spec validator of each level-based game (BR-103-1), keyed by its gameId.
 * The keys must be exactly the games `hasLevels` names, the list the
 * leaderboard uses to accept a `levelId` (BR-102-10), so the two features never
 * disagree about which games have levels. A new level-based variant adds its
 * validator here and its gameId to LEVEL_BASED_GAMES; no use case changes.
 *
 * @throws Error at startup when the validators and `hasLevels` disagree.
 */
export function levelSpecValidators(
  validators: readonly ILevelSpecValidator[],
): LevelSpecValidators {
  const registry = new Map(
    validators.map((validator) => [validator.gameId, validator] as const),
  );
  const matches =
    registry.size === validators.length &&
    SUPPORTED_GAMES.every(
      (gameId) => registry.has(gameId) === hasLevels(gameId),
    );
  if (!matches) {
    throw new Error(
      'The level spec validators must cover exactly the games with levels.',
    );
  }
  return registry;
}

@Module({
  // AuthModule exports the token service that JwtAuthGuard needs.
  imports: [PrismaModule, AuthModule],
  controllers: [LevelsController],
  providers: [
    {
      provide: LEVEL_REPOSITORY,
      useFactory: (prisma: PrismaService) => new PrismaLevelRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: LEVEL_SPEC_VALIDATORS,
      useFactory: () => levelSpecValidators([new SortLevelSpecValidator()]),
    },
    {
      provide: GET_LEVELS_USE_CASE,
      useFactory: (levels: LevelRepository, validators: LevelSpecValidators) =>
        withLogging(
          new GetLevelsUseCase(levels, validators),
          'GetLevelsUseCase',
        ),
      inject: [LEVEL_REPOSITORY, LEVEL_SPEC_VALIDATORS],
    },
    {
      provide: UPSERT_LEVEL_USE_CASE,
      useFactory: (levels: LevelRepository, validators: LevelSpecValidators) =>
        withLogging(
          new UpsertLevelUseCase(levels, validators),
          'UpsertLevelUseCase',
        ),
      inject: [LEVEL_REPOSITORY, LEVEL_SPEC_VALIDATORS],
    },
  ],
})
export class LevelsModule {}
