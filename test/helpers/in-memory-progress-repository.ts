import type {
  ProgressChange,
  ProgressRepository,
} from '../../src/application/ports/progress-repository.port';
import type { GameId } from '../../src/domain/games/supported-games';
import type { GameProgress } from '../../src/domain/progress/game-progress';

/**
 * Test double of the progress port, keyed by (userId, gameId). Records every call.
 * `update` is atomic like the real adapter must be: it reads, applies the change
 * and writes before it returns, with no await in between, so overlapping
 * updates of the same player and game run one after another.
 */
export class InMemoryProgressRepository implements ProgressRepository {
  readonly findCalls: { userId: string; gameId: GameId }[] = [];
  readonly updateCalls: { userId: string; gameId: GameId }[] = [];
  private readonly rows = new Map<string, GameProgress>();

  find(userId: string, gameId: GameId): Promise<GameProgress | null> {
    this.findCalls.push({ userId, gameId });
    return Promise.resolve(this.rows.get(key(userId, gameId)) ?? null);
  }

  update(
    userId: string,
    gameId: GameId,
    change: ProgressChange,
  ): Promise<GameProgress> {
    this.updateCalls.push({ userId, gameId });
    try {
      const next = change(this.rows.get(key(userId, gameId)) ?? null);
      if (next.userId !== userId || next.gameId !== gameId) {
        throw new Error(
          'A change cannot move progress to another player or game',
        );
      }
      this.rows.set(key(userId, gameId), next);
      return Promise.resolve(next);
    } catch (error) {
      return Promise.reject(error as Error);
    }
  }

  /** Arrange helper: stores progress without recording a call. */
  seed(...progress: GameProgress[]): this {
    for (const item of progress) {
      this.rows.set(key(item.userId, item.gameId), item);
    }
    return this;
  }

  /** Assert helper: reads a row without recording a call. */
  stored(userId: string, gameId: GameId): GameProgress | null {
    return this.rows.get(key(userId, gameId)) ?? null;
  }
}

function key(userId: string, gameId: GameId): string {
  return JSON.stringify([userId, gameId]);
}
