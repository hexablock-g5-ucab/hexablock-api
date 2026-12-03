import { LevelDefinition } from '../../src/domain/levels/level-definition';
import type {
  LevelDefinitionResponseDto,
  UpsertLevelRequestDto,
} from '../../src/interfaces/http/levels/levels.dto';
import { DATABASE_NOW, type LevelRow } from '../helpers/stub-level-prisma';

/** The largest value of a PostgreSQL `integer` column (`sortOrder`). */
const MAX_INT32 = 2_147_483_647;

/** A goal colour no level lists; the API must never echo it back. */
const UNLISTED_GOAL_COLOR = 'unlisted-colour-x';

/**
 * Level data of UC-103, taken from the bundled Sort levels of the app
 * (`sort-001`: score goal; `sort-010`: colours goal; both radius 2, as in the
 * frozen model). Stored levels, database rows, request bodies, expected
 * responses and specs come from separate methods, never from one spread object.
 */
export class LevelDefinitionMother {
  // ---- Stored levels (what the repository already holds) ----

  /** `sort-001` as the repository holds it after its first publication. */
  static publishedSortLevel(): LevelDefinition {
    return LevelDefinition.create({
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      schemaVersion: 1,
      version: 1,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    });
  }

  /** A stored Sort level published without a difficulty. */
  static publishedSortLevelWithoutDifficulty(): LevelDefinition {
    return LevelDefinition.create({
      gameId: 'hexa-sort',
      levelId: 'sort-002',
      schemaVersion: 1,
      version: 1,
      order: 2,
      difficulty: null,
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 300 },
        colors: ['red', 'blue', 'green'],
        seed: 1002,
      },
    });
  }

  /**
   * Three Sort levels in storage order sort-003, sort-002, sort-001. sort-002
   * and sort-003 share order 2, so only BR-103-6 gives sort-001, sort-002,
   * sort-003.
   */
  static storedSortLevelsOutOfOrder(): LevelDefinition[] {
    return [
      LevelDefinition.create({
        gameId: 'hexa-sort',
        levelId: 'sort-003',
        schemaVersion: 1,
        version: 1,
        order: 2,
        difficulty: 'easy',
        board: { shape: 'hexagon', radius: 2 },
        spec: {
          goal: { type: 'score', target: 450 },
          colors: ['red', 'blue', 'green'],
          seed: 1003,
        },
      }),
      LevelDefinition.create({
        gameId: 'hexa-sort',
        levelId: 'sort-002',
        schemaVersion: 1,
        version: 1,
        order: 2,
        difficulty: 'easy',
        board: { shape: 'hexagon', radius: 2 },
        spec: {
          goal: { type: 'score', target: 300 },
          colors: ['red', 'blue', 'green'],
          seed: 1002,
        },
      }),
      LevelDefinition.create({
        gameId: 'hexa-sort',
        levelId: 'sort-001',
        schemaVersion: 1,
        version: 1,
        order: 1,
        difficulty: 'easy',
        board: { shape: 'hexagon', radius: 2 },
        spec: {
          goal: { type: 'score', target: 200 },
          colors: ['red', 'blue'],
          seed: 1001,
        },
      }),
    ];
  }

  /** A level stored under another game with a Sort levelId (BR-103-8). */
  static storedLevelOfAnotherGame(): LevelDefinition {
    return LevelDefinition.create({
      gameId: 'hexa-lines',
      levelId: 'sort-001',
      schemaVersion: 1,
      version: 4,
      order: 1,
      difficulty: 'hard',
      board: { shape: 'hexagon', radius: 5 },
      spec: { anything: true },
    });
  }

  // ---- Database rows ----

  /** `sort-001` as the Level table holds it after its first publication. */
  static storedSortLevelRow(): LevelRow {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      version: 1,
      schemaVersion: 1,
      sortOrder: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
      updatedAt: DATABASE_NOW,
    };
  }

  // ---- Request bodies (what the admin sends) ----

  /** The app's `sort-001.json`, unchanged: the envelope repeats the ids. */
  static sortScoreGoalRequest(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** `sort-001` without the envelope ids: they come from the path. */
  static sortScoreGoalRequestWithoutIds(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** `sort-001` carrying a client `version`, which the server ignores. */
  static sortScoreGoalRequestWithVersion(
    version: number,
  ): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      version,
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** `sort-001` with another seed: a content change (BR-103-7). */
  static changedSortScoreGoalRequest(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1999,
      },
    };
  }

  /** The app's `sort-010.json`, unchanged: a colours goal. */
  static sortColorsGoalRequest(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      gameId: 'hexa-sort',
      levelId: 'sort-010',
      order: 10,
      difficulty: 'hard',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: {
          type: 'colors',
          required: { red: 40, blue: 40, green: 30, purple: 30 },
        },
        colors: ['red', 'blue', 'green', 'yellow', 'purple'],
        seed: 1010,
      },
    };
  }

  /** Invalid request input: an unsupported wire format (BR-103-3). */
  static requestWithSchemaVersion(
    schemaVersion: number,
  ): UpsertLevelRequestDto {
    return {
      schemaVersion,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** Invalid request input: a hexagon of radius 0 (BR-103-4). */
  static requestWithInvalidBoard(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 0 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** Invalid request input: a Sort spec without a goal (BR-103-2). */
  static requestWithoutGoal(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: { colors: ['red', 'blue'], seed: 1001 },
    };
  }

  /** Invalid request input: the goal requires a colour the level does not list. */
  static requestWithUnlistedGoalColor(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      order: 6,
      difficulty: 'medium',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: {
          type: 'colors',
          required: { red: 20, [UNLISTED_GOAL_COLOR]: 20 },
        },
        colors: ['red', 'blue', 'green'],
        seed: 1006,
      },
    };
  }

  /** The unlisted goal colour of {@link requestWithUnlistedGoalColor}. */
  static unlistedGoalColor(): string {
    return UNLISTED_GOAL_COLOR;
  }

  /** Invalid request input: order 0 breaks the DTO (`order >= 1`). */
  static requestWithInvalidOrder(): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      order: 0,
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** `sort-001` placed at `order`, to probe the integer column bound. */
  static requestWithOrder(order: number): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      order,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** The largest order the database stores. */
  static largestOrder(): number {
    return MAX_INT32;
  }

  /** One past the largest order the database stores. */
  static orderBeyondTheDatabase(): number {
    return MAX_INT32 + 1;
  }

  /** Invalid request input: the body names a level other than `sort-001` of Sort. */
  static requestNamingAnotherLevel(
    field: 'gameId' | 'levelId',
  ): UpsertLevelRequestDto {
    return {
      schemaVersion: 1,
      gameId: field === 'gameId' ? 'hexa-merge' : 'hexa-sort',
      levelId: field === 'levelId' ? 'sort-002' : 'sort-001',
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  // ---- Expected responses ----

  /** The envelope of `sort-001` at `version`. */
  static sortScoreGoalResponse(version: number): LevelDefinitionResponseDto {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      schemaVersion: 1,
      version,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** The envelope of `sort-001` with seed 1999 at `version`. */
  static changedSortScoreGoalResponse(
    version: number,
  ): LevelDefinitionResponseDto {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      schemaVersion: 1,
      version,
      order: 1,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1999,
      },
    };
  }

  /** The envelope of `sort-010` at `version`. */
  static sortColorsGoalResponse(version: number): LevelDefinitionResponseDto {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-010',
      schemaVersion: 1,
      version,
      order: 10,
      difficulty: 'hard',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: {
          type: 'colors',
          required: { red: 40, blue: 40, green: 30, purple: 30 },
        },
        colors: ['red', 'blue', 'green', 'yellow', 'purple'],
        seed: 1010,
      },
    };
  }

  /** `sort-001` published at the largest order the database stores. */
  static largestOrderResponse(): LevelDefinitionResponseDto {
    return {
      gameId: 'hexa-sort',
      levelId: 'sort-001',
      schemaVersion: 1,
      version: 1,
      order: MAX_INT32,
      difficulty: 'easy',
      board: { shape: 'hexagon', radius: 2 },
      spec: {
        goal: { type: 'score', target: 200 },
        colors: ['red', 'blue'],
        seed: 1001,
      },
    };
  }

  /** {@link storedSortLevelsOutOfOrder} as GET answers it (BR-103-6). */
  static sortLevelsInOrderResponse(): LevelDefinitionResponseDto[] {
    return [
      {
        gameId: 'hexa-sort',
        levelId: 'sort-001',
        schemaVersion: 1,
        version: 1,
        order: 1,
        difficulty: 'easy',
        board: { shape: 'hexagon', radius: 2 },
        spec: {
          goal: { type: 'score', target: 200 },
          colors: ['red', 'blue'],
          seed: 1001,
        },
      },
      {
        gameId: 'hexa-sort',
        levelId: 'sort-002',
        schemaVersion: 1,
        version: 1,
        order: 2,
        difficulty: 'easy',
        board: { shape: 'hexagon', radius: 2 },
        spec: {
          goal: { type: 'score', target: 300 },
          colors: ['red', 'blue', 'green'],
          seed: 1002,
        },
      },
      {
        gameId: 'hexa-sort',
        levelId: 'sort-003',
        schemaVersion: 1,
        version: 1,
        order: 2,
        difficulty: 'easy',
        board: { shape: 'hexagon', radius: 2 },
        spec: {
          goal: { type: 'score', target: 450 },
          colors: ['red', 'blue', 'green'],
          seed: 1003,
        },
      },
    ];
  }

  // ---- Sort specs (domain) ----

  /** The spec of `sort-010`: four required colours out of five listed. */
  static sortColorsGoalSpec(): Record<string, unknown> {
    return {
      goal: {
        type: 'colors',
        required: { red: 40, blue: 40, green: 30, purple: 30 },
      },
      colors: ['red', 'blue', 'green', 'yellow', 'purple'],
      seed: 1010,
    };
  }

  /** Boundary: the goal requires every listed colour. */
  static sortSpecRequiringEveryListedColor(): Record<string, unknown> {
    return {
      goal: { type: 'colors', required: { green: 30, yellow: 20 } },
      colors: ['green', 'yellow'],
      seed: 1007,
    };
  }

  /** Invalid request input: the goal requires a colour the level does not list. */
  static sortSpecWithUnlistedGoalColor(): Record<string, unknown> {
    return {
      goal: {
        type: 'colors',
        required: { red: 20, [UNLISTED_GOAL_COLOR]: 20 },
      },
      colors: ['red', 'blue', 'green'],
      seed: 1006,
    };
  }

  /** Invalid request input: the goal requires a palette colour the level does not list. */
  static sortSpecRequiringAPaletteColorThatIsNotListed(): Record<
    string,
    unknown
  > {
    return {
      goal: { type: 'colors', required: { red: 20, purple: 20 } },
      colors: ['red', 'blue', 'green'],
      seed: 1006,
    };
  }

  /** Invalid request input: `red` is listed twice. */
  static sortSpecWithRepeatedColor(): Record<string, unknown> {
    return {
      goal: { type: 'score', target: 300 },
      colors: ['red', 'blue', 'red'],
      seed: 1002,
    };
  }

  /** Invalid request input: `orange` is not a tile colour of the engine. */
  static sortSpecWithColorOutsideThePalette(): Record<string, unknown> {
    return {
      goal: { type: 'score', target: 300 },
      colors: ['red', 'orange'],
      seed: 1002,
    };
  }

  /** Every tile colour of the engine, each listed once. */
  static sortSpecListingTheWholePalette(): Record<string, unknown> {
    return {
      goal: { type: 'score', target: 800 },
      colors: ['red', 'blue', 'green', 'yellow', 'purple'],
      seed: 1005,
    };
  }

  /** A score-goal Sort spec with `seed`. */
  static sortSpecWithSeed(seed: number): Record<string, unknown> {
    return {
      goal: { type: 'score', target: 200 },
      colors: ['red', 'blue'],
      seed,
    };
  }
}
