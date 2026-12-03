import type { GameId } from '../../../domain/games/supported-games';
import type { IRankingStrategy } from '../../../domain/leaderboard/ranking-strategy';

/** Injection tokens of the leaderboard use cases, so callers depend on `UseCase<I, O>` only. */
export const SUBMIT_SCORE_USE_CASE = Symbol('SubmitScoreUseCase');
export const GET_LEADERBOARD_USE_CASE = Symbol('GetLeaderboardUseCase');

/** Injection token of the ranking strategy registered for each gameId. */
export const RANKING_STRATEGIES = Symbol('RankingStrategies');

/** Registered ranking strategies, keyed by the gameId each one ranks. */
export type RankingStrategies = ReadonlyMap<GameId, IRankingStrategy>;
