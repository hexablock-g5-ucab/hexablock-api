import type { GameId } from '../../src/domain/games/supported-games';
import type { ILevelSpecValidator } from '../../src/domain/levels/level-spec-validator';

/** A spec validator registered for `gameId` that accepts any spec. */
export class FakeLevelSpecValidator implements ILevelSpecValidator {
  constructor(readonly gameId: GameId) {}

  validate(): void {}
}
