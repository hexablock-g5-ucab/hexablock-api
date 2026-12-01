import { ReadProgressUseCase } from '../../src/application/use-cases/progress/read-progress.use-case';
import { SyncProgressUseCase } from '../../src/application/use-cases/progress/sync-progress.use-case';
import type { GameId } from '../../src/domain/games/supported-games';
import { KeepLatestDataPolicy } from '../../src/domain/progress/keep-latest-data.policy';
import { Role } from '../../src/domain/users/user';
import type { AuthenticatedUser } from '../../src/interfaces/http/auth/authenticated-user';
import { ProgressController } from '../../src/interfaces/http/progress/progress.controller';
import type {
  GameProgressResponseDto,
  SyncProgressRequestDto,
} from '../../src/interfaces/http/progress/progress.dto';
import { InMemoryProgressRepository } from '../helpers/in-memory-progress-repository';
import { GameProgressMother } from '../mothers/game-progress.mother';

/** The player the verified token identifies in every scenario. */
const PLAYER: AuthenticatedUser = { userId: 'player-1', role: Role.PLAYER };
const OTHER_PLAYER_ID = 'player-2';

/**
 * UC-101 at the HTTP boundary, without Nest: the controller runs on the real
 * use cases and an in-memory repository. The guard and the gameId pipe are
 * covered by the e2e suite.
 */
export class ProgressControllerTestAPI {
  private readonly repository = new InMemoryProgressRepository();
  private readonly controller = new ProgressController(
    new ReadProgressUseCase(this.repository),
    new SyncProgressUseCase(
      this.repository,
      new Map([['hexa-sort', new KeepLatestDataPolicy()]]),
    ),
  );
  private response?: GameProgressResponseDto;

  givenThePlayerHasStoredSortProgress(): this {
    this.repository.seed(GameProgressMother.storedSortProgress(PLAYER.userId));
    return this;
  }

  givenAnotherPlayerHasStoredSortProgress(): this {
    this.repository.seed(
      GameProgressMother.storedSortProgress(OTHER_PLAYER_ID),
    );
    return this;
  }

  async whenThePlayerReads(gameId: GameId): Promise<this> {
    this.response = await this.controller.read(PLAYER, gameId);
    return this;
  }

  async whenThePlayerSyncs(
    gameId: GameId,
    body: SyncProgressRequestDto,
  ): Promise<this> {
    this.response = await this.controller.sync(PLAYER, gameId, body);
    return this;
  }

  thenTheResponseIs(expected: GameProgressResponseDto): this {
    expect(this.response).toEqual(expected);
    return this;
  }

  /** The stored level keeps the completion instant the client sent, as a Date. */
  thenThePlayersLevelIsCompletedAt(
    gameId: GameId,
    levelId: string,
    instant: string,
  ): this {
    const level = this.repository
      .stored(PLAYER.userId, gameId)
      ?.levels.find((item) => item.levelId === levelId);
    expect(level?.completedAt).toEqual(new Date(instant));
    return this;
  }

  thenTheOtherPlayersProgressIsUnchanged(): this {
    expect(this.repository.stored(OTHER_PLAYER_ID, 'hexa-sort')).toEqual(
      GameProgressMother.storedSortProgress(OTHER_PLAYER_ID),
    );
    return this;
  }
}
