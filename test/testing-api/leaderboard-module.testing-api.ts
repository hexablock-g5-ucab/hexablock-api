import { ConsoleLogger, Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PASSWORD_HASHER } from '../../src/application/ports/password-hasher.port';
import { TOKEN_SERVICE } from '../../src/application/ports/token-service.port';
import type { GameId } from '../../src/domain/games/supported-games';
import { Role } from '../../src/domain/users/user';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { LeaderboardController } from '../../src/interfaces/http/leaderboard/leaderboard.controller';
import type { RankedEntryResponseDto } from '../../src/interfaces/http/leaderboard/leaderboard.dto';
import { LeaderboardModule } from '../../src/modules/leaderboard.module';
import { CapturingLogger } from '../helpers/capturing-logger';
import { FakePasswordHasher } from '../helpers/fake-password-hasher';
import { FakeTokenService } from '../helpers/fake-token-service';
import { StubScorePrisma } from '../helpers/stub-score-prisma';
import { StubUserPrisma } from '../helpers/stub-user-prisma';
import { ScoreEntryMother } from '../mothers/score-entry.mother';

const ALICE_ID = 'player-1';
const BOB_ID = 'player-2';
const REGISTERED_AT = new Date('2026-11-20T09:00:00.000Z');
const EARLY = new Date('2026-11-30T09:00:00.000Z');
const LATE = new Date('2026-11-30T18:00:00.000Z');

/**
 * UC-102 wiring: the real LeaderboardModule, with PrismaService replaced by
 * stubs of the score and user tables that never touch a database. The auth
 * adapters it imports are replaced by fakes, since no guard runs here. The
 * controller is taken from the module, so its use cases, clock, ranking and
 * player names are the ones the module binds.
 */
export class LeaderboardModuleTestAPI {
  private readonly scoreTable = new StubScorePrisma();
  private readonly userTable = new StubUserPrisma();
  private readonly logger = new CapturingLogger();
  private moduleRef?: TestingModule;
  private board?: RankedEntryResponseDto[];
  private startedAt?: Date;
  private finishedAt?: Date;

  givenAliceAndBobAreRegistered(): this {
    this.userTable.seed([
      {
        id: ALICE_ID,
        email: 'alice@example.com',
        passwordHash: 'stored-hash',
        displayName: 'Alice',
        role: 'PLAYER',
        createdAt: REGISTERED_AT,
      },
      {
        id: BOB_ID,
        email: 'bob@example.com',
        passwordHash: 'stored-hash',
        displayName: 'Bob',
        role: 'PLAYER',
        createdAt: REGISTERED_AT,
      },
    ]);
    return this;
  }

  /**
   * Alice finished first with a low score in few moves; Bob later with a high
   * score in many. Only the best-score rule puts Bob first: storage order and
   * a fewest-moves rule both put Alice first.
   */
  givenBothFinishedAGameOf(gameId: GameId): this {
    this.scoreTable.seed([
      {
        id: 'score-1',
        userId: ALICE_ID,
        gameId,
        levelId: null,
        score: 100,
        moves: 5,
        elapsedMs: 30_000,
        createdAt: EARLY,
      },
      {
        id: 'score-2',
        userId: BOB_ID,
        gameId,
        levelId: null,
        score: 900,
        moves: 40,
        elapsedMs: 90_000,
        createdAt: LATE,
      },
    ]);
    return this;
  }

  async whenTheModuleStarts(): Promise<this> {
    this.moduleRef = await Test.createTestingModule({
      imports: [LeaderboardModule],
    })
      // Replaces the testing logger, which keeps only errors.
      .setLogger(this.logger)
      .overrideProvider(PrismaService)
      .useValue({ score: this.scoreTable.score, user: this.userTable.user })
      .overrideProvider(TOKEN_SERVICE)
      .useValue(new FakeTokenService())
      .overrideProvider(PASSWORD_HASHER)
      .useValue(new FakePasswordHasher())
      .compile();
    return this;
  }

  async whenAliceSubmits(gameId: GameId): Promise<this> {
    await this.whenTheModuleStarts();
    this.startedAt = new Date();
    await this.controller().submitScore(
      { userId: ALICE_ID, role: Role.PLAYER },
      gameId,
      ScoreEntryMother.gameWideSubmitRequest(1200),
    );
    this.finishedAt = new Date();
    return this;
  }

  async whenSomeoneReads(gameId: GameId): Promise<this> {
    await this.whenTheModuleStarts();
    this.board = await this.controller().leaderboard(gameId, {});
    return this;
  }

  async stop(): Promise<void> {
    await this.moduleRef?.close();
    Logger.overrideLogger(new ConsoleLogger());
  }

  /** The submission went through PrismaService, stamped by the server clock. */
  thenTheDatabaseHoldsAlicesScoreAtServerTime(gameId: GameId): this {
    const rows = this.scoreTable.rows();
    expect(rows).toEqual([
      expect.objectContaining({
        userId: ALICE_ID,
        gameId,
        levelId: null,
        score: 1200,
        moves: 30,
        elapsedMs: 80_000,
      }),
    ]);
    const storedAt = rows[0].createdAt.getTime();
    expect(storedAt).toBeGreaterThanOrEqual(this.startedAt?.getTime() ?? NaN);
    expect(storedAt).toBeLessThanOrEqual(this.finishedAt?.getTime() ?? NaN);
    return this;
  }

  /** Rows, numbers and names all come from the stubbed tables. */
  thenTheBoardIsReadFromTheDatabase(): this {
    expect(this.board).toEqual([
      {
        rank: 1,
        displayName: 'Bob',
        score: 900,
        moves: 40,
        elapsedMs: 90_000,
        createdAt: LATE.toISOString(),
      },
      {
        rank: 2,
        displayName: 'Alice',
        score: 100,
        moves: 5,
        elapsedMs: 30_000,
        createdAt: EARLY.toISOString(),
      },
    ]);
    return this;
  }

  thenTheBoardIsRankedByBestScore(): this {
    expect(this.board?.map((row) => row.displayName)).toEqual(['Bob', 'Alice']);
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

  private controller(): LeaderboardController {
    if (!this.moduleRef) throw new Error('The module has not started');
    return this.moduleRef.get(LeaderboardController);
  }
}
