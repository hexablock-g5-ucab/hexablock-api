/** Injection tokens of the level use cases, so callers depend on `UseCase<I, O>` only. */
export const GET_LEVELS_USE_CASE = Symbol('GetLevelsUseCase');
export const UPSERT_LEVEL_USE_CASE = Symbol('UpsertLevelUseCase');

/** Injection token of the spec validator registered for each level-based gameId. */
export const LEVEL_SPEC_VALIDATORS = Symbol('LevelSpecValidators');
