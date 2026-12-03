import { isIntegerAtLeast, isPlainObject } from './json-value';
import { InvalidLevelSpecError } from './level-errors';
import type { ILevelSpecValidator } from './level-spec-validator';

/**
 * Tile colours of the Hexa Sort engine (hexablock-app `TileColor`). A level
 * that lists another colour cannot be played, so a new colour is added in both
 * repositories.
 */
export const SORT_TILE_COLORS = [
  'red',
  'blue',
  'green',
  'yellow',
  'purple',
] as const;

const GOAL_FORMS =
  'spec.goal must be exactly one of {type: "score", target} or {type: "colors", required}.';

/**
 * Validates the Hexa Sort `spec` (schemas/level.schema.json, UC-103 BR-103-2):
 * - `colors` lists at least 2 tile colours, each once;
 * - `goal` is exactly one of `{type: "score", target: integer >= 1}` or
 *   `{type: "colors", required: {color: integer >= 1, ...}}` with at least one
 *   colour, only colours listed in `colors`, and no other properties;
 * - `seed` is a safe integer, so it reaches the Dart client unchanged.
 *
 * Other top-level properties of `spec` are allowed, as in the JSON schema.
 */
export class SortLevelSpecValidator implements ILevelSpecValidator {
  readonly gameId = 'hexa-sort' as const;

  validate(spec: unknown): void {
    if (!isPlainObject(spec)) {
      throw new InvalidLevelSpecError('spec must be an object.');
    }
    const colors = validateColors(spec.colors);
    validateGoal(spec.goal, colors);
    if (!Number.isSafeInteger(spec.seed)) {
      throw new InvalidLevelSpecError(
        'spec.seed must be an integer from -(2^53 - 1) to 2^53 - 1.',
      );
    }
  }
}

function validateColors(colors: unknown): readonly string[] {
  if (
    !Array.isArray(colors) ||
    colors.length < 2 ||
    !colors.every((color) => typeof color === 'string')
  ) {
    throw new InvalidLevelSpecError(
      'spec.colors must list at least 2 color names.',
    );
  }
  if (!colors.every(isTileColor)) {
    throw new InvalidLevelSpecError(
      `spec.colors may only list the tile colors ${SORT_TILE_COLORS.join(', ')}.`,
    );
  }
  if (new Set(colors).size !== colors.length) {
    throw new InvalidLevelSpecError('spec.colors must list each color once.');
  }
  return colors as string[];
}

function isTileColor(color: string): boolean {
  return (SORT_TILE_COLORS as readonly string[]).includes(color);
}

function validateGoal(goal: unknown, colors: readonly string[]): void {
  if (goal === undefined) {
    throw new InvalidLevelSpecError('spec.goal is required.');
  }
  if (!isPlainObject(goal)) {
    throw new InvalidLevelSpecError(GOAL_FORMS);
  }
  switch (goal.type) {
    case 'score':
      assertOnlyKeys(goal, ['type', 'target']);
      if (!isIntegerAtLeast(goal.target, 1)) {
        throw new InvalidLevelSpecError(
          'spec.goal.target must be an integer of at least 1.',
        );
      }
      return;
    case 'colors':
      assertOnlyKeys(goal, ['type', 'required']);
      if (
        !isPlainObject(goal.required) ||
        Object.keys(goal.required).length === 0 ||
        !Object.values(goal.required).every((count) =>
          isIntegerAtLeast(count, 1),
        )
      ) {
        throw new InvalidLevelSpecError(
          'spec.goal.required must map at least one color to an integer of at least 1.',
        );
      }
      // The message never names the colour: it would echo the input.
      if (
        !Object.keys(goal.required).every((color) => colors.includes(color))
      ) {
        throw new InvalidLevelSpecError(
          'spec.goal.required may only name colors listed in spec.colors.',
        );
      }
      return;
    default:
      throw new InvalidLevelSpecError(GOAL_FORMS);
  }
}

/** Rejects a goal that mixes both forms or carries unknown properties. */
function assertOnlyKeys(
  goal: Record<string, unknown>,
  allowed: readonly string[],
): void {
  if (Object.keys(goal).some((key) => !allowed.includes(key))) {
    throw new InvalidLevelSpecError(GOAL_FORMS);
  }
}
