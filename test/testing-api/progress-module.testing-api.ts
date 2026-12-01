import { ConsoleLogger, Logger, type LoggerService } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import { TOKEN_SERVICE } from '../../src/application/ports/token-service.port';
import {
  READ_PROGRESS_USE_CASE,
  SYNC_PROGRESS_USE_CASE,
} from '../../src/application/use-cases/progress/progress-use-case.tokens';
import type { ReadProgressInput } from '../../src/application/use-cases/progress/read-progress.use-case';
import type { SyncProgressInput } from '../../src/application/use-cases/progress/sync-progress.use-case';
import type { UseCase } from '../../src/application/use-cases/use-case';
import type { GameId } from '../../src/domain/games/supported-games';
import type { GameProgress } from '../../src/domain/progress/game-progress';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { ProgressModule } from '../../src/modules/progress.module';
import { FakePasswordHasher } from '../helpers/fake-password-hasher';
import { FakeTokenService } from '../helpers/fake-token-service';
import { StubProgressPrisma } from '../helpers/stub-progress-prisma';
import { GameProgressMother } from '../mothers/game-progress.mother';

const PLAYER_ID = 'player-1';
/** The `updatedAt` column of a seeded row; the domain never reads it. */
const STORED_AT = new Date('2026-11-20T09:00:00.000Z');

/** Keeps every message the use-case logger writes. */
class CapturingLogger implements LoggerService {
  readonly messages: string[] = [];
  log(message: unknown): void {
    this.messages.push(String(message));
  }
  error(message: unknown): void {
    this.messages.push(String(message));
  }
  warn(): void {}
}

/**
 * UC-101 wiring: the real ProgressModule, with PrismaService replaced by a
 * Prisma stub that never touches a database. The auth adapters it imports are
 * replaced by fakes, since no route runs here.
 */
export class ProgressModuleTestAPI {
  private readonly prisma = new StubProgressPrisma();
  private readonly logger = new CapturingLogger();
  private moduleRef?: TestingModule;
  private result?: GameProgress;

  givenThePlayerStoredDataFor(gameId: GameId): this {
    const stored = GameProgressMother.storedProgressWithData(PLAYER_ID, gameId);
    this.prisma.seed({
      games: [
        {
          userId: stored.userId,
          gameId: stored.gameId,
          bestScore: stored.bestScore,
          data: stored.data,
          updatedAt: STORED_AT,
        },
      ],
    });
    return this;
  }

  async whenTheModuleStarts(): Promise<this> {
    this.moduleRef = await Test.createTestingModule({
      imports: [ProgressModule],
    })
      // Replaces the testing logger, which keeps only errors.
      .setLogger(this.logger)
      .overrideProvider(PrismaService)
      .useValue(this.prisma)
      .overrideProvider(TOKEN_SERVICE)
      .useValue(new FakeTokenService())
      .overrideProvider(PASSWORD_HASHER)
      .useValue(new FakePasswordHasher())
      .compile();
    return this;
  }

  async whenThePlayerSyncs(gameId: GameId, bestScore: number): Promise<this> {
    await this.whenTheModuleStarts();
    this.result = await this.useCase<SyncProgressInput>(
      SYNC_PROGRESS_USE_CASE,
    ).execute({ userId: PLAYER_ID, gameId, bestScore });
    return this;
  }

  async whenAFreshInstallSyncs(gameId: GameId): Promise<this> {
    await this.whenTheModuleStarts();
    this.result = await this.useCase<SyncProgressInput>(
      SYNC_PROGRESS_USE_CASE,
    ).execute({ userId: PLAYER_ID, gameId, bestScore: 0, data: {} });
    return this;
  }

  async whenThePlayerReads(gameId: GameId): Promise<this> {
    await this.whenTheModuleStarts();
    this.result = await this.useCase<ReadProgressInput>(
      READ_PROGRESS_USE_CASE,
    ).execute({ userId: PLAYER_ID, gameId });
    return this;
  }

  async stop(): Promise<void> {
    await this.moduleRef?.close();
    Logger.overrideLogger(new ConsoleLogger());
  }

  /** The sync went through PrismaService: the stub holds the new row. */
  thenTheDatabaseHoldsTheBestScore(gameId: GameId, bestScore: number): this {
    expect(this.prisma.rows().games).toEqual([
      expect.objectContaining({ userId: PLAYER_ID, gameId, bestScore }),
    ]);
    return this;
  }

  thenTheStoredDataIsKept(gameId: GameId): this {
    const { data } = GameProgressMother.storedProgressWithData(
      PLAYER_ID,
      gameId,
    );
    expect(this.result?.data).toEqual(data);
    expect(this.prisma.rows().games).toEqual([
      expect.objectContaining({ gameId, data }),
    ]);
    return this;
  }

  thenTheStoredProgressIsRead(gameId: GameId): this {
    expect(this.result).toEqual(
      GameProgressMother.storedProgressWithData(PLAYER_ID, gameId),
    );
    return this;
  }

  /** The logging aspect wraps the use case under its fixed name. */
  thenTheUseCaseWasLogged(name: string): this {
    expect(this.logger.messages).toEqual(
      expect.arrayContaining([
        `${name} started in 0 ms`,
        expect.stringMatching(new RegExp(`^${name} succeeded in \\d+ ms$`)),
      ]),
    );
    return this;
  }

  private useCase<I>(token: symbol): UseCase<I, GameProgress> {
    if (!this.moduleRef) throw new Error('The module has not started');
    return this.moduleRef.get<UseCase<I, GameProgress>>(token);
  }
}
