import type { GameId } from '../../../domain/games/supported-games';
import type { IProgressMergePolicy } from '../../../domain/progress/progress-merge-policy';

/** Injection tokens of the progress use cases, so callers depend on `UseCase<I, O>` only. */
export const READ_PROGRESS_USE_CASE = Symbol('ReadProgressUseCase');
export const SYNC_PROGRESS_USE_CASE = Symbol('SyncProgressUseCase');

/** Injection token of the merge policy registered for each gameId. */
export const PROGRESS_MERGE_POLICIES = Symbol('ProgressMergePolicies');

/** Registered data merge policies, keyed by the gameId each one merges. */
export type ProgressMergePolicies = ReadonlyMap<GameId, IProgressMergePolicy>;
