import { aScoreEntry } from '../../../test/helpers/score-entry.builder';
import {
  type ScoreRow,
  StubScorePrisma,
} from '../../../test/helpers/stub-score-prisma';
import {
  PrismaScoreRepository,
  type ScorePrismaClient,
} from './prisma-score.repository';

/** The server time the use case put on the entry, never the database default. */
const SUBMITTED_AT = new Date('2026-11-29T08:15:30.123Z');
const EARLY = new Date('2026-11-28T09:00:00.000Z');
const MIDDAY = new Date('2026-11-28T12:00:00.000Z');
const LATE = new Date('2026-11-28T18:00:00.000Z');

/** A stored game-wide hexa-sort row; each test overrides what it needs. */
function storedRow(overrides: Partial<ScoreRow>): ScoreRow {
  return {
    id: 'score-0',
    userId: 'player-0',
    gameId: 'hexa-sort',
    levelId: null,
    score: 1000,
    moves: 20,
    elapsedMs: 60_000,
    createdAt: EARLY,
    ...overrides,
  };
}

/**
 * The same game's game-wide rows (in time order), its level rows, and rows of
 * other games, including one with the same levelId as a Sort level.
 */
const SORT_GAME_WIDE: ScoreRow[] = [
  storedRow({ id: 'score-1', userId: 'player-1', score: 1200, moves: 18 }),
  storedRow({
    id: 'score-2',
    userId: 'player-2',
    score: 900,
    elapsedMs: 45_000,
    createdAt: MIDDAY,
  }),
];
const SORT_LEVEL_001: ScoreRow[] = [
  storedRow({
    id: 'score-3',
    userId: 'player-3',
    levelId: 'sort-001',
    score: 5000,
  }),
  storedRow({
    id: 'score-4',
    userId: 'player-4',
    levelId: 'sort-001',
    score: 4100,
    createdAt: MIDDAY,
  }),
];
const SORT_LEVEL_002: ScoreRow[] = [
  storedRow({
    id: 'score-5',
    userId: 'player-5',
    levelId: 'sort-002',
    score: 7000,
  }),
];
const OTHER_GAMES: ScoreRow[] = [
  storedRow({
    id: 'score-6',
    userId: 'player-6',
    gameId: 'hexa-lines',
    score: 9999,
  }),
  storedRow({
    id: 'score-7',
    userId: 'player-7',
    gameId: 'hexa-merge',
    score: 9999,
  }),
  storedRow({
    id: 'score-8',
    userId: 'player-8',
    gameId: 'hexa-lines',
    levelId: 'sort-001',
    score: 9999,
  }),
];
const EVERY_ROW = [
  ...SORT_GAME_WIDE,
  ...SORT_LEVEL_001,
  ...SORT_LEVEL_002,
  ...OTHER_GAMES,
];

/** The entries that SORT_GAME_WIDE maps to. */
const SORT_GAME_WIDE_ENTRIES = [
  aScoreEntry({ userId: 'player-1', score: 1200, moves: 18, createdAt: EARLY }),
  aScoreEntry({
    userId: 'player-2',
    score: 900,
    elapsedMs: 45_000,
    createdAt: MIDDAY,
  }),
];

/** The entries that SORT_LEVEL_001 maps to. */
const SORT_LEVEL_001_ENTRIES = [
  aScoreEntry({
    userId: 'player-3',
    levelId: 'sort-001',
    score: 5000,
    createdAt: EARLY,
  }),
  aScoreEntry({
    userId: 'player-4',
    levelId: 'sort-001',
    score: 4100,
    createdAt: MIDDAY,
  }),
];

function setup(rows: readonly ScoreRow[] = []) {
  const db = new StubScorePrisma().seed(rows);
  const repository = new PrismaScoreRepository(
    db as unknown as ScorePrismaClient,
  );
  return { db, repository };
}

describe('UC-102 Submit a score and read the leaderboard of a game', () => {
  describe('PrismaScoreRepository.add', () => {
    // Submit step 3
    it.each([
      ['a_game_wide', null],
      ['a_level', 'sort-001'],
    ])(
      'should_store_the_entry_with_its_server_time_when_%s_score_is_submitted',
      async (_case, levelId) => {
        // Arrange
        const { db, repository } = setup();
        const entry = aScoreEntry({
          userId: 'player-9',
          levelId,
          score: 4500,
          moves: 37,
          elapsedMs: 95_000,
          createdAt: SUBMITTED_AT,
        });

        // Act
        await repository.add(entry);

        // Assert
        expect(db.rows()).toEqual([
          {
            id: expect.any(String) as string,
            userId: 'player-9',
            gameId: 'hexa-sort',
            levelId,
            score: 4500,
            moves: 37,
            elapsedMs: 95_000,
            createdAt: SUBMITTED_AT,
          },
        ]);
      },
    );

    // BR-102-6, BR-102-7: a resubmission adds a row; the ranking picks one.
    it('should_keep_both_entries_when_a_player_submits_the_same_result_twice', async () => {
      // Arrange
      const first = storedRow({ id: 'score-1', userId: 'player-1' });
      const otherPlayer = storedRow({ id: 'score-2', userId: 'player-2' });
      const { db, repository } = setup([first, otherPlayer]);

      // Act
      await repository.add(
        aScoreEntry({ userId: 'player-1', createdAt: SUBMITTED_AT }),
      );

      // Assert
      expect(db.rows()).toEqual([
        first,
        otherPlayer,
        { ...first, id: expect.any(String) as string, createdAt: SUBMITTED_AT },
      ]);
    });

    // Failure postcondition: the error reaches the caller, nothing is hidden.
    it('should_reject_when_the_database_cannot_store_the_entry', async () => {
      // Arrange
      const failure = new Error('connection refused');
      const { db, repository } = setup();
      db.failOn('score.create', failure);

      // Act
      const result = repository.add(aScoreEntry());

      // Assert
      await expect(result).rejects.toBe(failure);
    });
  });

  describe('PrismaScoreRepository.listByGame', () => {
    // BR-102-1, BR-102-2, statement 3.6
    it('should_return_only_game_wide_entries_of_the_game_when_no_level_is_given', async () => {
      // Arrange
      const { repository } = setup(EVERY_ROW);

      // Act
      const entries = await repository.listByGame('hexa-sort', null);

      // Assert
      expect(entries).toEqual(SORT_GAME_WIDE_ENTRIES);
    });

    // BR-102-1, BR-102-2, statement 3.6
    it('should_return_only_that_levels_entries_when_a_level_is_given', async () => {
      // Arrange
      const { repository } = setup(EVERY_ROW);

      // Act
      const entries = await repository.listByGame('hexa-sort', 'sort-001');

      // Assert
      expect(entries).toEqual(SORT_LEVEL_001_ENTRIES);
    });

    // A3
    it('should_return_an_empty_list_when_the_game_has_no_entries', async () => {
      // Arrange
      const { repository } = setup([...SORT_GAME_WIDE, ...SORT_LEVEL_001]);

      // Act
      const entries = await repository.listByGame('hexa-merge', null);

      // Assert
      expect(entries).toEqual([]);
    });

    // Read step 3: what was submitted is what the ranking receives.
    it('should_return_the_submitted_entry_unchanged_when_it_is_listed', async () => {
      // Arrange
      const { repository } = setup();
      const submitted = aScoreEntry({
        userId: 'player-9',
        levelId: 'sort-001',
        score: 4500,
        moves: 37,
        elapsedMs: 95_000,
        createdAt: SUBMITTED_AT,
      });
      await repository.add(submitted);

      // Act
      const entries = await repository.listByGame('hexa-sort', 'sort-001');

      // Assert
      expect(entries).toEqual([submitted]);
    });

    // BR-102-5: a full tie keeps the repository order, so that order is fixed.
    it('should_list_entries_oldest_first_when_the_board_has_several', async () => {
      // Arrange: stored out of time order; two rows share the same millisecond.
      const { repository } = setup([
        storedRow({ id: 'score-c', userId: 'player-late', createdAt: LATE }),
        storedRow({
          id: 'score-b',
          userId: 'player-early-b',
          createdAt: EARLY,
        }),
        storedRow({
          id: 'score-a',
          userId: 'player-early-a',
          createdAt: EARLY,
        }),
        storedRow({
          id: 'score-d',
          userId: 'player-midday',
          createdAt: MIDDAY,
        }),
      ]);

      // Act
      const entries = await repository.listByGame('hexa-sort', null);

      // Assert
      expect(entries.map((entry) => entry.userId)).toEqual([
        'player-early-a',
        'player-early-b',
        'player-midday',
        'player-late',
      ]);
    });
  });
});
