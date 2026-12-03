import { GetLeaderboardUseCase } from '../../src/application/use-cases/leaderboard/get-leaderboard.use-case';
import { SubmitScoreUseCase } from '../../src/application/use-cases/leaderboard/submit-score.use-case';
import type { GameId } from '../../src/domain/games/supported-games';
import { Role } from '../../src/domain/users/user';
import type { AuthenticatedUser } from '../../src/interfaces/http/auth/authenticated-user';
import { LeaderboardController } from '../../src/interfaces/http/leaderboard/leaderboard.controller';
import type {
  LeaderboardQueryDto,
  RankedEntryResponseDto,
  ScoreEntryResponseDto,
  SubmitScoreRequestDto,
} from '../../src/interfaces/http/leaderboard/leaderboard.dto';
import { FixedClock } from '../helpers/fixed-clock';
import { InMemoryPlayerNames } from '../helpers/in-memory-player-names';
import { InMemoryScoreRepository } from '../helpers/in-memory-score-repository';
import { InMemoryUserRepository } from '../helpers/in-memory-user-repository';
import { ScoreEntryMother } from '../mothers/score-entry.mother';

/** The in-memory user repository numbers ids from 1 in creation order. */
const ALICE_ID = 'user-1';
const BOB_ID = 'user-2';
/** The player the verified token identifies in every scenario: Alice. */
const PLAYER: AuthenticatedUser = { userId: ALICE_ID, role: Role.PLAYER };

/**
 * UC-102 at the HTTP boundary, without Nest: the controller runs on the real
 * use cases, in-memory repositories and a fixed clock. The guard, the pipes
 * and validation are covered by the e2e suite.
 */
export class LeaderboardControllerTestAPI {
  private readonly users = new InMemoryUserRepository();
  private readonly scores = new InMemoryScoreRepository();
  private readonly controller = new LeaderboardController(
    new SubmitScoreUseCase(
      this.scores,
      new FixedClock(ScoreEntryMother.submittedAt()),
    ),
    new GetLeaderboardUseCase(this.scores),
    new InMemoryPlayerNames(this.users),
  );
  private submitted?: ScoreEntryResponseDto;
  private board?: RankedEntryResponseDto[];

  /** Alice and Bob have accounts, in that order. */
  async givenAliceAndBobAreRegistered(): Promise<this> {
    for (const name of ['Alice', 'Bob']) {
      await this.users.create({
        email: `${name.toLowerCase()}@example.com`,
        passwordHash: 'not-used-here',
        displayName: name,
        role: Role.PLAYER,
      });
    }
    return this;
  }

  /** Bob holds the better game-wide Sort entry. */
  givenBothFinishedSortGames(): this {
    void this.scores.add(
      ScoreEntryMother.storedGameWideEntry(ALICE_ID, 'hexa-sort', 900),
    );
    void this.scores.add(
      ScoreEntryMother.storedGameWideEntry(BOB_ID, 'hexa-sort', 1500),
    );
    return this;
  }

  givenBothFinishedSortLevels(): this {
    void this.scores.add(
      ScoreEntryMother.storedSortLevelEntry(ALICE_ID, 'sort-001', 4500),
    );
    void this.scores.add(
      ScoreEntryMother.storedSortLevelEntry(BOB_ID, 'sort-002', 7000),
    );
    return this;
  }

  givenBobFinishedALinesGame(): this {
    void this.scores.add(
      ScoreEntryMother.storedGameWideEntry(BOB_ID, 'hexa-lines', 700),
    );
    return this;
  }

  async whenThePlayerSubmits(
    gameId: GameId,
    body: SubmitScoreRequestDto,
  ): Promise<this> {
    this.submitted = await this.controller.submitScore(PLAYER, gameId, body);
    return this;
  }

  async whenSomeoneReads(
    gameId: GameId,
    query: LeaderboardQueryDto = {},
  ): Promise<this> {
    this.board = await this.controller.leaderboard(gameId, query);
    return this;
  }

  thenTheSubmitAnswerIs(expected: ScoreEntryResponseDto): this {
    expect(this.submitted).toEqual(expected);
    return this;
  }

  thenTheBoardIs(expected: RankedEntryResponseDto[]): this {
    expect(this.board).toEqual(expected);
    return this;
  }

  /** The entry is stored under the token's player, at the clock's time. */
  thenTheEntryIsStoredForThePlayer(gameId: GameId, score: number): this {
    const mine = this.scores
      .all()
      .filter((entry) => entry.userId === PLAYER.userId);
    expect(mine).toEqual([
      ScoreEntryMother.storedGameWideEntry(PLAYER.userId, gameId, score),
    ]);
    return this;
  }

  thenBobsEntryIsUnchanged(): this {
    const bobs = this.scores.all().filter((entry) => entry.userId === BOB_ID);
    expect(bobs).toEqual([
      ScoreEntryMother.storedGameWideEntry(BOB_ID, 'hexa-lines', 700),
    ]);
    return this;
  }
}
