import {
  type GameProgressRow,
  type LevelProgressRow,
  StubProgressPrisma,
} from '../../../test/helpers/stub-progress-prisma';
import type { ProgressChange } from '../../application/ports/progress-repository.port';
import { GameProgress } from '../../domain/progress/game-progress';
import {
  PrismaProgressRepository,
  type ProgressPrismaClient,
} from './prisma-progress.repository';

const UPDATED = new Date('2026-11-20T09:00:00.000Z');
const COMPLETED = new Date('2026-11-15T12:00:00.000Z');
const LATER = new Date('2026-11-28T18:30:00.000Z');

/** Player b's Sort progress, as the database holds it (levels out of order). */
const STORED_GAME: GameProgressRow = {
  userId: 'user-b',
  gameId: 'hexa-sort',
  bestScore: 800,
  data: { coins: 2, theme: 'dark' },
  updatedAt: UPDATED,
};
const STORED_LEVELS: LevelProgressRow[] = [
  {
    userId: 'user-b',
    gameId: 'hexa-sort',
    levelId: 'sort-002',
    bestScore: 300,
    data: {},
    completedAt: null,
  },
  {
    userId: 'user-b',
    gameId: 'hexa-sort',
    levelId: 'sort-001',
    bestScore: 800,
    data: { moves: 12, elapsedMs: 40000 },
    completedAt: COMPLETED,
  },
];

/** Rows of another player and of another game, which must never be read or changed. */
const OTHER_GAMES: GameProgressRow[] = [
  { ...STORED_GAME, userId: 'user-a', bestScore: 9000, data: { owner: 'a' } },
  {
    ...STORED_GAME,
    gameId: 'hexa-lines',
    bestScore: 7000,
    data: { owner: 'b-lines' },
  },
];
const OTHER_LEVELS: LevelProgressRow[] = [
  {
    userId: 'user-a',
    gameId: 'hexa-sort',
    levelId: 'sort-009',
    bestScore: 9000,
    data: {},
    completedAt: COMPLETED,
  },
  {
    userId: 'user-b',
    gameId: 'hexa-lines',
    levelId: 'sort-003',
    bestScore: 7000,
    data: {},
    completedAt: COMPLETED,
  },
];

/** The domain object that STORED_GAME and STORED_LEVELS map to. */
function storedProgress(): GameProgress {
  return GameProgress.create({
    userId: 'user-b',
    gameId: 'hexa-sort',
    bestScore: 800,
    data: { coins: 2, theme: 'dark' },
    levels: [
      {
        levelId: 'sort-001',
        bestScore: 800,
        completedAt: COMPLETED,
        data: { moves: 12, elapsedMs: 40000 },
      },
      { levelId: 'sort-002', bestScore: 300, completedAt: null, data: {} },
    ],
  });
}

/** Stored progress with a better score, sort-002 completed and a new sort-003. */
function improvedProgress(): GameProgress {
  return GameProgress.create({
    userId: 'user-b',
    gameId: 'hexa-sort',
    bestScore: 950,
    data: { coins: 5 },
    levels: [
      {
        levelId: 'sort-001',
        bestScore: 800,
        completedAt: COMPLETED,
        data: { moves: 12, elapsedMs: 40000 },
      },
      { levelId: 'sort-002', bestScore: 950, completedAt: LATER, data: {} },
      { levelId: 'sort-003', bestScore: 100, completedAt: null, data: {} },
    ],
  });
}

function setup(
  rows: { games?: GameProgressRow[]; levels?: LevelProgressRow[] } = {
    games: [STORED_GAME, ...OTHER_GAMES],
    levels: [...STORED_LEVELS, ...OTHER_LEVELS],
  },
) {
  const db = new StubProgressPrisma().seed(rows);
  const repository = new PrismaProgressRepository(
    db as unknown as ProgressPrismaClient,
  );
  return { db, repository };
}

/** A change that records what it received and returns `next`. */
function changeTo(next: (stored: GameProgress | null) => GameProgress) {
  const received: (GameProgress | null)[] = [];
  const change: ProgressChange = (stored) => {
    received.push(stored);
    return next(stored);
  };
  return { change, received };
}

describe('UC-101 Synchronise progress for one game', () => {
  describe('PrismaProgressRepository.find', () => {
    // A3
    it('should_return_the_progress_with_its_levels_when_rows_are_stored', async () => {
      // Arrange
      const { repository } = setup();

      // Act
      const progress = await repository.find('user-b', 'hexa-sort');

      // Assert
      expect(progress).toEqual(storedProgress());
    });

    // A3
    it('should_return_null_when_no_progress_is_stored', async () => {
      // Arrange
      const { repository } = setup({
        games: OTHER_GAMES,
        levels: OTHER_LEVELS,
      });

      // Act
      const progress = await repository.find('user-b', 'hexa-sort');

      // Assert
      expect(progress).toBeNull();
    });

    // BR-101-4
    it('should_not_return_rows_of_another_player_or_game_when_finding', async () => {
      // Arrange
      const { repository } = setup();

      // Act
      const progress = await repository.find('user-b', 'hexa-sort');

      // Assert
      expect(progress?.levels.map((level) => level.levelId)).toEqual([
        'sort-001',
        'sort-002',
      ]);
      expect(progress?.data).toEqual({ coins: 2, theme: 'dark' });
    });

    // D5: a corrupt row fails loudly instead of being read as empty data.
    it.each([
      ['game data is an array', { games: [{ ...STORED_GAME, data: [1, 2] }] }],
      ['game data is null', { games: [{ ...STORED_GAME, data: null }] }],
      ['game data is a string', { games: [{ ...STORED_GAME, data: 'coins' }] }],
      [
        'level data is an array',
        {
          games: [STORED_GAME],
          levels: [{ ...STORED_LEVELS[0], data: ['moves'] }],
        },
      ],
    ])('should_fail_when_stored_%s', async (_case, rows) => {
      // Arrange
      const { repository } = setup(rows);

      // Act
      const result = repository.find('user-b', 'hexa-sort');

      // Assert
      await expect(result).rejects.toThrow('not a JSON object');
    });

    // Failure postcondition
    it('should_rethrow_unchanged_when_the_database_fails_on_find', async () => {
      // Arrange
      const failure = new Error('connection refused');
      const { db, repository } = setup();
      db.failOn('levelProgress.findMany', failure);

      // Act
      const result = repository.find('user-b', 'hexa-sort');

      // Assert
      await expect(result).rejects.toBe(failure);
    });
  });

  describe('PrismaProgressRepository.update', () => {
    // Step 3
    it('should_pass_the_stored_progress_to_the_change_when_progress_is_stored', async () => {
      // Arrange
      const { repository } = setup();
      const { change, received } = changeTo((stored) => stored!);

      // Act
      await repository.update('user-b', 'hexa-sort', change);

      // Assert
      expect(received).toEqual([storedProgress()]);
    });

    // Step 3, first sync
    it('should_pass_null_to_the_change_when_nothing_is_stored', async () => {
      // Arrange
      const { repository } = setup({
        games: OTHER_GAMES,
        levels: OTHER_LEVELS,
      });
      const { change, received } = changeTo(() => improvedProgress());

      // Act
      await repository.update('user-b', 'hexa-sort', change);

      // Assert
      expect(received).toEqual([null]);
    });

    // Steps 4 and 5
    it('should_store_and_return_the_changed_progress_when_progress_is_stored', async () => {
      // Arrange
      const { repository } = setup();
      const next = improvedProgress();

      // Act
      const result = await repository.update('user-b', 'hexa-sort', () => next);

      // Assert
      expect(result).toBe(next);
      expect(await repository.find('user-b', 'hexa-sort')).toEqual(next);
    });

    // Steps 4 and 5, first sync
    it('should_store_the_changed_progress_when_it_is_the_first_sync', async () => {
      // Arrange
      const { repository } = setup({
        games: OTHER_GAMES,
        levels: OTHER_LEVELS,
      });
      const next = improvedProgress();

      // Act
      await repository.update('user-b', 'hexa-sort', () => next);

      // Assert
      expect(await repository.find('user-b', 'hexa-sort')).toEqual(next);
    });

    // BR-101-4
    it('should_leave_other_players_and_games_unchanged_when_updating', async () => {
      // Arrange
      const { db, repository } = setup();

      // Act
      await repository.update('user-b', 'hexa-sort', () => improvedProgress());

      // Assert
      const rows = db.rows();
      expect(rows.games).toEqual(expect.arrayContaining(OTHER_GAMES));
      expect(rows.levels).toEqual(expect.arrayContaining(OTHER_LEVELS));
    });

    // BR-101-4: a change cannot write under another owner or game.
    it.each([
      ['another player', { userId: 'user-a' }],
      ['another game', { gameId: 'hexa-lines' as const }],
    ])(
      'should_reject_and_store_nothing_when_the_change_returns_progress_of_%s',
      async (_case, owner) => {
        // Arrange
        const { db, repository } = setup();
        const before = db.rows();
        const elsewhere = GameProgress.create({
          userId: 'user-b',
          gameId: 'hexa-sort',
          bestScore: 1,
          data: {},
          levels: [],
          ...owner,
        });

        // Act
        const result = repository.update(
          'user-b',
          'hexa-sort',
          () => elsewhere,
        );

        // Assert
        await expect(result).rejects.toThrow('another player or game');
        expect(db.rows()).toEqual(before);
      },
    );

    // Failure postcondition, first sync: no empty row is left behind.
    it('should_store_nothing_when_the_change_throws_on_the_first_sync', async () => {
      // Arrange
      const { repository } = setup({
        games: OTHER_GAMES,
        levels: OTHER_LEVELS,
      });
      const failure = new Error('merge failed');

      // Act
      const result = repository.update('user-b', 'hexa-sort', () => {
        throw failure;
      });

      // Assert
      await expect(result).rejects.toBe(failure);
      expect(await repository.find('user-b', 'hexa-sort')).toBeNull();
    });

    // Failure postcondition
    it('should_rethrow_and_keep_stored_progress_when_the_database_fails_on_update', async () => {
      // Arrange
      const failure = new Error('connection reset');
      const { db, repository } = setup();
      const before = db.rows();
      db.failOn('levelProgress.createMany', failure);

      // Act
      const result = repository.update('user-b', 'hexa-sort', () =>
        improvedProgress(),
      );

      // Assert
      await expect(result).rejects.toBe(failure);
      expect(db.rows()).toEqual(before);
    });

    // Write only what changed: here sort-002 (completed) and sort-003 (new).
    it('should_write_only_the_changed_levels_when_some_levels_change', async () => {
      // Arrange
      const { db, repository } = setup();

      // Act
      await repository.update('user-b', 'hexa-sort', () => improvedProgress());

      // Assert
      expect(db.levelWrites).toBe(2);
    });

    // BR-101-3: a repeated sync, even with JSON keys in another order, writes no level.
    it('should_write_no_level_when_no_level_changed', async () => {
      // Arrange
      const { db, repository } = setup();
      const same = GameProgress.create({
        userId: 'user-b',
        gameId: 'hexa-sort',
        bestScore: 800,
        levels: [
          {
            levelId: 'sort-002',
            bestScore: 300,
            completedAt: null,
            data: {},
          },
          {
            levelId: 'sort-001',
            bestScore: 800,
            completedAt: new Date(COMPLETED.getTime()),
            data: { elapsedMs: 40000, moves: 12 },
          },
        ],
        data: { theme: 'dark', coins: 2 },
      });

      // Act
      await repository.update('user-b', 'hexa-sort', () => same);

      // Assert
      expect(db.levelWrites).toBe(0);
    });

    // BR-101-2: each field of a level is stored even when it is the only change.
    it.each([
      ['completion', { completedAt: LATER }],
      ['best score', { bestScore: 450 }],
      ['data', { data: { hint: true } }],
    ])(
      'should_store_a_level_when_only_its_%s_changes',
      async (_case, levelChange) => {
        // Arrange
        const { repository } = setup();
        const next = GameProgress.create({
          userId: 'user-b',
          gameId: 'hexa-sort',
          bestScore: 800,
          data: { coins: 2, theme: 'dark' },
          levels: [
            {
              levelId: 'sort-001',
              bestScore: 800,
              completedAt: COMPLETED,
              data: { moves: 12, elapsedMs: 40000 },
            },
            {
              levelId: 'sort-002',
              bestScore: 300,
              completedAt: null,
              data: {},
              ...levelChange,
            },
          ],
        });

        // Act
        await repository.update('user-b', 'hexa-sort', () => next);

        // Assert
        expect(await repository.find('user-b', 'hexa-sort')).toEqual(next);
      },
    );

    /**
     * BR-101-5. The only interaction assertion: the lock is the behaviour and a
     * stub cannot block. The PostgreSQL run in the PR proves that it serialises.
     */
    it('should_lock_the_progress_row_before_reading_it_when_updating', async () => {
      // Arrange
      const { db, repository } = setup();

      // Act
      await repository.update('user-b', 'hexa-sort', (stored) => stored!);

      // Assert
      const lock = db.operations.indexOf('$queryRaw');
      const firstRead = db.operations.findIndex(
        (operation) =>
          operation.startsWith('gameProgress.find') ||
          operation === 'levelProgress.findMany',
      );
      expect(lock).toBeGreaterThan(
        db.operations.indexOf('gameProgress.createMany'),
      );
      expect(lock).toBeLessThan(firstRead);
      expect(db.rawQueries).toEqual([
        {
          sql: expect.stringContaining('FOR UPDATE'),
          values: ['user-b', 'hexa-sort'],
        },
      ]);
    });
  });
});
