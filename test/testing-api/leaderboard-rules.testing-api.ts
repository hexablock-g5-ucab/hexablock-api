import { GameWithoutLevelsError } from '../../src/application/errors/game-without-levels.error';
import { InvalidLeaderboardLimitError } from '../../src/application/errors/invalid-leaderboard-limit.error';
import { GetLeaderboardUseCase } from '../../src/application/use-cases/leaderboard/get-leaderboard.use-case';
import { SubmitScoreUseCase } from '../../src/application/use-cases/leaderboard/submit-score.use-case';
import type { GameId } from '../../src/domain/games/supported-games';
import type { RankedEntry } from '../../src/domain/leaderboard/ranked-entry';
import type { ScoreEntry } from '../../src/domain/leaderboard/score-entry';
import { FixedClock } from '../helpers/fixed-clock';
import { InMemoryScoreRepository } from '../helpers/in-memory-score-repository';
import { ScoreEntryMother } from '../mothers/score-entry.mother';

const PLAYER_ID = 'player-1';
const OTHER_PLAYER_ID = 'player-2';

/** What a leaderboard query names besides the gameId. */
interface BoardQuery {
  levelId?: string;
  limit?: number;
}

/**
 * UC-102 application rules: the real use cases on an in-memory repository
 * and a fixed clock. HTTP mapping is covered by the controller and e2e suites.
 */
export class LeaderboardRulesTestAPI {
  private readonly scores = new InMemoryScoreRepository();
  private readonly submitScore = new SubmitScoreUseCase(
    this.scores,
    new FixedClock(ScoreEntryMother.submittedAt()),
  );
  private readonly getLeaderboard = new GetLeaderboardUseCase(this.scores);
  private rows?: RankedEntry[];
  private submitted?: ScoreEntry;
  private error?: unknown;

  /** One game-wide entry per player, each with a different score. */
  givenABoardOfPlayers(count: number): this {
    const userIds = Array.from({ length: count }, (_, i) => `player-${i}`);
    for (const entry of ScoreEntryMother.storedBoard('hexa-sort', userIds)) {
      void this.scores.add(entry);
    }
    return this;
  }

  givenAnotherPlayerFinishedSortLevels(): this {
    void this.scores.add(
      ScoreEntryMother.storedSortLevelEntry(OTHER_PLAYER_ID, 'sort-001', 4100),
    );
    void this.scores.add(
      ScoreEntryMother.storedSortLevelEntry(OTHER_PLAYER_ID, 'sort-002', 7000),
    );
    return this;
  }

  async whenSomeoneReads(
    gameId: GameId,
    query: BoardQuery = {},
  ): Promise<this> {
    try {
      this.rows = await this.getLeaderboard.execute({ gameId, ...query });
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  async whenThePlayerSubmits(gameId: GameId, levelId?: string): Promise<this> {
    try {
      this.submitted = await this.submitScore.execute(
        ScoreEntryMother.submitInput(PLAYER_ID, gameId, levelId),
      );
    } catch (error) {
      this.error = error;
    }
    return this;
  }

  /** BR-102-9: an out-of-range limit is invalid input, which the API answers with 400. */
  thenTheQueryIsRejectedForItsLimit(): this {
    expect(this.error).toBeInstanceOf(InvalidLeaderboardLimitError);
    expect(this.error).toMatchObject({
      kind: 'invalid_input',
      message: 'limit must be an integer from 1 to 100.',
    });
    expect(this.rows).toBeUndefined();
    return this;
  }

  /** BR-102-10: a level of a game without levels is invalid input. */
  thenTheRequestIsRejectedForItsLevel(): this {
    expect(this.error).toBeInstanceOf(GameWithoutLevelsError);
    expect(this.error).toMatchObject({
      kind: 'invalid_input',
      message: 'This game has no levels; omit levelId.',
    });
    return this;
  }

  thenNothingIsStored(): this {
    expect(this.submitted).toBeUndefined();
    expect(this.scores.all()).toEqual([]);
    return this;
  }

  /** The board holds `count` rows, ranked 1 to `count`. */
  thenTheBoardHasRows(count: number): this {
    expect(this.error).toBeUndefined();
    expect(this.rows?.map((row) => row.rank)).toEqual(
      Array.from({ length: count }, (_, i) => i + 1),
    );
    return this;
  }

  thenTheBoardShowsOnly(userId: string, score: number): this {
    expect(this.error).toBeUndefined();
    expect(this.rows).toEqual([expect.objectContaining({ userId, score })]);
    return this;
  }

  thenTheEntryIsStoredForLevel(levelId: string): this {
    expect(this.error).toBeUndefined();
    expect(this.submitted).toMatchObject({ userId: PLAYER_ID, levelId });
    expect(this.scores.all()).toEqual([this.submitted]);
    return this;
  }
}
