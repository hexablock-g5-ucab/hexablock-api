import type { GameId } from '../../domain/games/supported-games';
import type { GameProgress } from '../../domain/progress/game-progress';

/** Injection token for {@link ProgressRepository}. */
export const PROGRESS_REPOSITORY = Symbol('ProgressRepository');

/**
 * Computes the new progress from the stored one, or from null if none is
 * stored. It runs inside the adapter's atomic update, so it must be pure and
 * synchronous: no I/O and no other side effects.
 */
export type ProgressChange = (stored: GameProgress | null) => GameProgress;

/**
 * Port for player progress (UC-101). Every operation is scoped to one player
 * and one gameId: an adapter never returns or changes data of another player
 * or another game (statement 3.6).
 */
export interface ProgressRepository {
  /** Stored progress of `userId` for `gameId`, including its levels, or null if none. */
  find(userId: string, gameId: GameId): Promise<GameProgress | null>;

  /**
   * Atomically reads the progress of `userId` for `gameId`, applies `change`
   * and stores its result, levels included (BR-101-5). Updates of the same
   * player and game run one after another: `change` always receives the result
   * of the previous update, so no update is lost, `data` included.
   *
   * Resolves to the stored result. Rejects and stores nothing when `change`
   * throws or returns progress of another player or game.
   */
  update(
    userId: string,
    gameId: GameId,
    change: ProgressChange,
  ): Promise<GameProgress>;
}
