import type { GameId } from '../../../domain/games/supported-games';
import {
  GameProgress,
  type IncomingProgress,
} from '../../../domain/progress/game-progress';
import { KeepLatestDataPolicy } from '../../../domain/progress/keep-latest-data.policy';
import type { IProgressMergePolicy } from '../../../domain/progress/progress-merge-policy';
import type { ProgressRepository } from '../../ports/progress-repository.port';
import type { UseCase } from '../use-case';

export interface SyncProgressInput extends IncomingProgress {
  /** Subject of the verified token, never a field of the request body. */
  readonly userId: string;
  readonly gameId: GameId;
}

/**
 * UC-101 main flow: merge the incoming progress into the stored progress, as
 * one atomic update so overlapping syncs never lose progress (BR-101-5).
 */
export class SyncProgressUseCase implements UseCase<
  SyncProgressInput,
  GameProgress
> {
  private readonly defaultPolicy: IProgressMergePolicy =
    new KeepLatestDataPolicy();

  /** @param policies merge policy per gameId; a gameId without one uses KeepLatestDataPolicy. */
  constructor(
    private readonly repository: ProgressRepository,
    private readonly policies: ReadonlyMap<GameId, IProgressMergePolicy>,
  ) {}

  execute(input: SyncProgressInput): Promise<GameProgress> {
    const { userId, gameId, ...incoming } = input;
    const policy = this.policies.get(gameId) ?? this.defaultPolicy;

    return this.repository.update(userId, gameId, (stored) =>
      (stored ?? GameProgress.empty(userId, gameId)).mergeMonotonic(
        incoming,
        policy,
      ),
    );
  }
}
