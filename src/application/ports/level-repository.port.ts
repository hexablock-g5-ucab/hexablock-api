import type { GameId } from '../../domain/games/supported-games';
import type { LevelDefinition } from '../../domain/levels/level-definition';

/** Injection token for {@link LevelRepository}. */
export const LEVEL_REPOSITORY = Symbol('LevelRepository');

/**
 * Port for published level definitions (UC-103). Every query filters by
 * gameId: an adapter never returns a level of another game (statement 3.6).
 *
 * Concurrency: UpsertLevelUseCase calls `find`, computes the next version in
 * memory, then calls `save`. Two publishes of the same level can interleave
 * and both write the same version; the last write wins. This is accepted
 * because publishing is admin-only (AI-018). If more than one admin publishes,
 * the path is an atomic `update(gameId, levelId, change)` that locks the row,
 * as the progress port does.
 */
export interface LevelRepository {
  /** Every level of `gameId`, in no guaranteed order. */
  listByGame(gameId: GameId): Promise<LevelDefinition[]>;

  /** The level stored under `(gameId, levelId)`, or null if none. */
  find(gameId: GameId, levelId: string): Promise<LevelDefinition | null>;

  /**
   * Creates or replaces the level under `(level.gameId, level.levelId)`,
   * storing its board and spec together in one operation.
   */
  save(level: LevelDefinition): Promise<void>;
}
