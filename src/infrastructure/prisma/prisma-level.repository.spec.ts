import { aLevel, sortSpec } from '../../../test/helpers/level.builder';
import {
  DATABASE_NOW,
  type LevelRow,
  StubLevelPrisma,
} from '../../../test/helpers/stub-level-prisma';
import {
  type LevelPrismaClient,
  PrismaLevelRepository,
} from './prisma-level.repository';

const STORED_AT = new Date('2026-11-28T09:00:00.000Z');

/** A stored hexa-sort row for `sort-001`; each test overrides what it needs. */
function storedRow(overrides: Partial<LevelRow>): LevelRow {
  return {
    gameId: 'hexa-sort',
    levelId: 'sort-001',
    version: 1,
    schemaVersion: 1,
    sortOrder: 1,
    difficulty: 'easy',
    board: { shape: 'hexagon', radius: 3 },
    spec: {
      goal: { type: 'score', target: 500 },
      colors: ['red', 'blue'],
      seed: 42,
    },
    updatedAt: STORED_AT,
    ...overrides,
  };
}

/** Two Sort levels: one with the defaults, one with every field changed. */
const SORT_001_ROW = storedRow({});
const SORT_002_ROW = storedRow({
  levelId: 'sort-002',
  version: 3,
  sortOrder: 2,
  difficulty: null,
  board: {
    shape: 'custom',
    cells: [
      [0, 0],
      [1, -1],
      [0, 1],
    ],
  },
  spec: {
    goal: { type: 'colors', required: { red: 3 } },
    colors: ['red', 'blue', 'green'],
    seed: 7,
  },
});

/** Levels of other games, including one with the same levelId as a Sort level. */
const OTHER_GAMES: LevelRow[] = [
  storedRow({
    gameId: 'hexa-lines',
    levelId: 'sort-001',
    version: 9,
    sortOrder: 9,
    difficulty: 'hard',
    board: { shape: 'hexagon', radius: 5 },
    spec: { lines: 4 },
  }),
  storedRow({
    gameId: 'hexa-merge',
    levelId: 'merge-001',
    sortOrder: 1,
    spec: { target: 2048 },
  }),
];
const EVERY_ROW = [SORT_001_ROW, SORT_002_ROW, ...OTHER_GAMES];

/** The levels that SORT_001_ROW and SORT_002_ROW map to. */
const SORT_001_LEVEL = aLevel();
const SORT_002_LEVEL = aLevel({
  levelId: 'sort-002',
  version: 3,
  order: 2,
  difficulty: null,
  board: {
    shape: 'custom',
    cells: [
      [0, 0],
      [1, -1],
      [0, 1],
    ],
  },
  spec: sortSpec({
    goal: { type: 'colors', required: { red: 3 } },
    colors: ['red', 'blue', 'green'],
    seed: 7,
  }),
});

function setup(rows: readonly LevelRow[] = []) {
  const db = new StubLevelPrisma().seed(rows);
  const repository = new PrismaLevelRepository(
    db as unknown as LevelPrismaClient,
  );
  return { db, repository };
}

describe('UC-103 Read and publish level definitions', () => {
  describe('PrismaLevelRepository.listByGame', () => {
    // Read step 3, BR-103-8, statement 3.6
    it('should_return_only_the_levels_of_the_game_when_other_games_have_levels', async () => {
      // Arrange
      const { repository } = setup(EVERY_ROW);

      // Act
      const levels = await repository.listByGame('hexa-sort');

      // Assert: the port promises no order; GetLevelsUseCase sorts.
      expect(levels).toHaveLength(2);
      expect(levels).toEqual(
        expect.arrayContaining([SORT_001_LEVEL, SORT_002_LEVEL]),
      );
    });

    // A5
    it('should_return_an_empty_list_when_the_game_has_no_levels', async () => {
      // Arrange
      const { repository } = setup(OTHER_GAMES);

      // Act
      const levels = await repository.listByGame('hexa-sort');

      // Assert
      expect(levels).toEqual([]);
    });
  });

  describe('PrismaLevelRepository.find', () => {
    // BR-103-9
    it('should_return_the_full_envelope_when_the_level_is_stored', async () => {
      // Arrange
      const { repository } = setup(EVERY_ROW);

      // Act
      const level = await repository.find('hexa-sort', 'sort-002');

      // Assert
      expect(level).toEqual(SORT_002_LEVEL);
    });

    // BR-103-8, statement 3.6
    it('should_return_null_when_only_another_game_has_that_level_id', async () => {
      // Arrange
      const { repository } = setup(OTHER_GAMES);

      // Act
      const level = await repository.find('hexa-sort', 'sort-001');

      // Assert
      expect(level).toBeNull();
    });

    // Publish step 4: a level that does not exist yet is created with version 1.
    it('should_return_null_when_the_level_does_not_exist', async () => {
      // Arrange
      const { repository } = setup(EVERY_ROW);

      // Act
      const level = await repository.find('hexa-sort', 'sort-404');

      // Assert
      expect(level).toBeNull();
    });

    // Stored data that breaks the level rules is a server fault, never read
    // as a valid level and never reported to the reader as their own error.
    it.each([
      ['spec_is_not_an_object', { spec: ['red', 'blue'] }, 'spec'],
      ['board_has_an_unknown_shape', { board: { shape: 'square' } }, 'board'],
      ['difficulty_is_unknown', { difficulty: 'extreme' }, 'difficulty'],
    ])(
      'should_fail_the_read_when_the_stored_%s',
      async (_case, overrides: Partial<LevelRow>, field) => {
        // Arrange
        const { repository } = setup([storedRow(overrides)]);

        // Act
        const result = repository.find('hexa-sort', 'sort-001');

        // Assert
        await expect(result).rejects.toThrow(
          `A stored level has an invalid ${field}`,
        );
      },
    );
  });

  describe('PrismaLevelRepository.save', () => {
    // Publish step 4, BR-103-5
    it('should_store_the_board_and_spec_in_one_write_when_a_level_is_created', async () => {
      // Arrange
      const { db, repository } = setup();
      const level = aLevel({
        levelId: 'sort-003',
        order: 3,
        difficulty: 'medium',
        board: { shape: 'custom', cells: [[2, -1]] },
        spec: sortSpec({ seed: 11 }),
      });

      // Act
      await repository.save(level);

      // Assert
      expect(db.rows()).toEqual([
        {
          gameId: 'hexa-sort',
          levelId: 'sort-003',
          version: 1,
          schemaVersion: 1,
          sortOrder: 3,
          difficulty: 'medium',
          board: { shape: 'custom', cells: [[2, -1]] },
          spec: {
            goal: { type: 'score', target: 500 },
            colors: ['red', 'blue'],
            seed: 11,
          },
          updatedAt: DATABASE_NOW,
        },
      ]);
      expect(db.writes()).toEqual(['level.upsert']);
    });

    // BR-103-5, BR-103-7: a republish replaces the whole level in one write,
    // and an omitted difficulty clears the stored one.
    it('should_replace_the_level_and_clear_its_difficulty_when_it_is_republished', async () => {
      // Arrange
      const { db, repository } = setup([SORT_001_ROW]);
      const revised = aLevel({
        version: 2,
        order: 5,
        difficulty: null,
        board: { shape: 'hexagon', radius: 4 },
        spec: sortSpec({ seed: 99 }),
      });

      // Act
      await repository.save(revised);

      // Assert
      expect(db.rows()).toEqual([
        {
          gameId: 'hexa-sort',
          levelId: 'sort-001',
          version: 2,
          schemaVersion: 1,
          sortOrder: 5,
          difficulty: null,
          board: { shape: 'hexagon', radius: 4 },
          spec: {
            goal: { type: 'score', target: 500 },
            colors: ['red', 'blue'],
            seed: 99,
          },
          updatedAt: DATABASE_NOW,
        },
      ]);
      expect(db.writes()).toEqual(['level.upsert']);
    });

    // BR-103-8, statement 3.6
    it('should_leave_the_other_games_level_unchanged_when_a_level_with_the_same_id_is_saved', async () => {
      // Arrange
      const { db, repository } = setup(OTHER_GAMES);

      // Act
      await repository.save(aLevel());

      // Assert
      expect(db.rows()).toEqual([
        ...OTHER_GAMES,
        { ...SORT_001_ROW, updatedAt: DATABASE_NOW },
      ]);
    });

    // BR-103-9
    it('should_read_back_an_equal_level_when_it_was_saved', async () => {
      // Arrange
      const { repository } = setup();
      await repository.save(SORT_002_LEVEL);

      // Act
      const level = await repository.find('hexa-sort', 'sort-002');

      // Assert
      expect(level).toEqual(SORT_002_LEVEL);
    });

    // Failure postcondition: the error reaches the caller, nothing is hidden.
    it('should_reject_when_the_database_cannot_store_the_level', async () => {
      // Arrange
      const failure = new Error('connection refused');
      const { db, repository } = setup();
      db.failOn('level.upsert', failure);

      // Act
      const result = repository.save(aLevel());

      // Assert
      await expect(result).rejects.toBe(failure);
    });
  });
});
