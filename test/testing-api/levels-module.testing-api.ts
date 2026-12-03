import { ConsoleLogger, Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { UnsupportedLevelGameError } from '../../src/application/errors/unsupported-level-game.error';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import { TOKEN_SERVICE } from '../../src/application/ports/token-service.port';
import type { LevelSpecValidators } from '../../src/application/use-cases/levels/level-spec-validators';
import type { GameId } from '../../src/domain/games/supported-games';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { LevelsController } from '../../src/interfaces/http/levels/levels.controller';
import type { LevelDefinitionResponseDto } from '../../src/interfaces/http/levels/levels.dto';
import {
  LevelsModule,
  levelSpecValidators,
} from '../../src/modules/levels.module';
import { CapturingLogger } from '../helpers/capturing-logger';
import { FakeLevelSpecValidator } from '../helpers/fake-level-spec-validator';
import { FakePasswordHasher } from '../helpers/fake-password-hasher';
import { FakeTokenService } from '../helpers/fake-token-service';
import { StubLevelPrisma } from '../helpers/stub-level-prisma';
import { LevelDefinitionMother } from '../mothers/level-definition.mother';

/**
 * UC-103 wiring: the real LevelsModule, with PrismaService replaced by a stub
 * of the Level table that never touches a database. The auth adapters it
 * imports are replaced by fakes, since no guard runs here. The controller is
 * taken from the module, so its use cases, validators and repository are the
 * ones the module binds.
 */
export class LevelsModuleTestAPI {
  private readonly levelTable = new StubLevelPrisma();
  private readonly logger = new CapturingLogger();
  private moduleRef?: TestingModule;
  private published?: LevelDefinitionResponseDto;
  private list?: LevelDefinitionResponseDto[];
  private validators?: LevelSpecValidators;
  private error?: unknown;

  givenTheFirstSortLevelIsStored(): this {
    this.levelTable.seed([LevelDefinitionMother.storedSortLevelRow()]);
    return this;
  }

  async whenTheModuleStarts(): Promise<this> {
    this.moduleRef = await Test.createTestingModule({
      imports: [LevelsModule],
    })
      // Replaces the testing logger, which keeps only errors.
      .setLogger(this.logger)
      .overrideProvider(PrismaService)
      .useValue({ level: this.levelTable.level })
      .overrideProvider(TOKEN_SERVICE)
      .useValue(new FakeTokenService())
      .overrideProvider(PASSWORD_HASHER)
      .useValue(new FakePasswordHasher())
      .compile();
    return this;
  }

  async whenTheAdminPublishesTheFirstSortLevel(): Promise<this> {
    await this.whenTheModuleStarts();
    this.published = await this.controller().upsert(
      'hexa-sort',
      'sort-001',
      LevelDefinitionMother.sortScoreGoalRequest(),
    );
    return this;
  }

  async whenSomeoneReads(gameId: GameId): Promise<this> {
    await this.whenTheModuleStarts();
    try {
      this.list = await this.controller().list(gameId);
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  /** The module's registration of spec validators, given one per gameId. */
  whenValidatorsAreRegisteredFor(gameIds: GameId[]): this {
    try {
      this.validators = levelSpecValidators(
        gameIds.map((gameId) => new FakeLevelSpecValidator(gameId)),
      );
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  async stop(): Promise<void> {
    await this.moduleRef?.close();
    Logger.overrideLogger(new ConsoleLogger());
  }

  /** BR-103-5: one write through PrismaService holds the whole level. */
  thenTheDatabaseHoldsTheFirstSortLevel(): this {
    expect(this.published).toEqual(
      LevelDefinitionMother.sortScoreGoalResponse(1),
    );
    expect(this.levelTable.writes()).toEqual(['level.upsert']);
    expect(this.levelTable.rows()).toEqual([
      LevelDefinitionMother.storedSortLevelRow(),
    ]);
    return this;
  }

  thenTheFirstSortLevelIsReadFromTheDatabase(): this {
    expect(this.list).toEqual([LevelDefinitionMother.sortScoreGoalResponse(1)]);
    return this;
  }

  thenTheReadIsAccepted(): this {
    expect(this.error).toBeUndefined();
    expect(this.list).toEqual([]);
    return this;
  }

  /** BR-103-1: no validator is registered for the game. */
  thenTheReadIsRejectedAsAGameWithoutLevels(): this {
    expect(this.list).toBeUndefined();
    expect(this.error).toBeInstanceOf(UnsupportedLevelGameError);
    return this;
  }

  thenTheValidatorsAreKeyedBy(gameIds: GameId[]): this {
    expect(this.error).toBeUndefined();
    expect([...(this.validators?.keys() ?? [])]).toEqual(gameIds);
    return this;
  }

  /**
   * The validators disagree with `hasLevels`: the module must not start. The
   * message is checked so that any other failure cannot pass for this one.
   */
  thenStartupIsRefused(): this {
    expect(this.validators).toBeUndefined();
    expect(this.error).toBeInstanceOf(Error);
    expect((this.error as Error).message).toBe(
      'The level spec validators must cover exactly the games with levels.',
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

  private controller(): LevelsController {
    if (!this.moduleRef) throw new Error('The module has not started');
    return this.moduleRef.get(LevelsController);
  }
}
