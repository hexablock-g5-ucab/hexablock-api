/** A GameProgress row as Prisma returns it. */
export interface GameProgressRow {
  userId: string;
  gameId: string;
  bestScore: number;
  data: unknown;
  updatedAt: Date;
}

/** A LevelProgress row as Prisma returns it. */
export interface LevelProgressRow {
  userId: string;
  gameId: string;
  levelId: string;
  bestScore: number;
  data: unknown;
  completedAt: Date | null;
}

type GameKey = { userId: string; gameId: string };
type LevelKey = GameKey & { levelId: string };
type LevelWrite = Omit<LevelProgressRow, 'userId' | 'gameId' | 'levelId'>;

const NOW = new Date('2026-11-29T12:00:00.000Z');

/**
 * Stub of the Prisma client for PrismaProgressRepository. It never touches a
 * database: it holds rows in memory and interprets only the calls the adapter
 * makes, filtering by the `where` it receives, so a missing filter returns
 * rows of other players or games. An interactive `$transaction` rolls the
 * rows back when its callback throws. `$queryRaw` (the row lock) is recorded
 * but changes nothing, because locking needs a real database.
 */
export class StubProgressPrisma {
  private games: GameProgressRow[] = [];
  private levels: LevelProgressRow[] = [];
  /** Names of the operations, in call order. */
  readonly operations: string[] = [];
  readonly rawQueries: { sql: string; values: unknown[] }[] = [];
  /** Level rows created or updated. */
  levelWrites = 0;
  private failure?: { operation: string; error: Error };

  readonly gameProgress = {
    findUnique: ({ where }: { where: { userId_gameId: GameKey } }) =>
      this.run('gameProgress.findUnique', () =>
        copy(this.findGame(where.userId_gameId) ?? null),
      ),
    findUniqueOrThrow: ({ where }: { where: { userId_gameId: GameKey } }) =>
      this.run('gameProgress.findUniqueOrThrow', () => {
        const row = this.findGame(where.userId_gameId);
        if (row === undefined) throw new Error('No GameProgress found');
        return copy(row);
      }),
    createMany: ({
      data,
      skipDuplicates,
    }: {
      data: GameKey[];
      skipDuplicates?: boolean;
    }) =>
      this.run('gameProgress.createMany', () => {
        let count = 0;
        for (const key of data) {
          if (this.findGame(key) !== undefined) {
            if (skipDuplicates) continue;
            throw new Error('Unique constraint failed on GameProgress');
          }
          this.games.push({ ...key, bestScore: 0, data: {}, updatedAt: NOW });
          count += 1;
        }
        return { count };
      }),
    update: ({
      where,
      data,
    }: {
      where: { userId_gameId: GameKey };
      data: { bestScore: number; data: unknown };
    }) =>
      this.run('gameProgress.update', () => {
        const row = this.findGame(where.userId_gameId);
        if (row === undefined) throw new Error('No GameProgress to update');
        Object.assign(row, copy(data), { updatedAt: NOW });
        return copy(row);
      }),
  };

  readonly levelProgress = {
    findMany: ({ where }: { where: Partial<GameKey> }) =>
      this.run('levelProgress.findMany', () =>
        copy(this.levels.filter((row) => matches(row, where))),
      ),
    createMany: ({ data }: { data: LevelProgressRow[] }) =>
      this.run('levelProgress.createMany', () => {
        for (const row of data) {
          if (this.findLevel(row) !== undefined) {
            throw new Error('Unique constraint failed on LevelProgress');
          }
          this.levels.push(copy(row));
          this.levelWrites += 1;
        }
        return { count: data.length };
      }),
    update: ({
      where,
      data,
    }: {
      where: { userId_gameId_levelId: LevelKey };
      data: LevelWrite;
    }) =>
      this.run('levelProgress.update', () => {
        const row = this.findLevel(where.userId_gameId_levelId);
        if (row === undefined) throw new Error('No LevelProgress to update');
        Object.assign(row, copy(data));
        this.levelWrites += 1;
        return copy(row);
      }),
  };

  $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
    return this.run('$queryRaw', () => {
      this.rawQueries.push({ sql: strings.join('?'), values });
      return [];
    });
  }

  async $transaction(arg: unknown): Promise<unknown> {
    if (Array.isArray(arg)) return Promise.all(arg);
    const games = copy(this.games);
    const levels = copy(this.levels);
    try {
      return await (arg as (tx: this) => Promise<unknown>)(this);
    } catch (error) {
      this.games = games;
      this.levels = levels;
      throw error;
    }
  }

  /** Arrange: stores rows without recording an operation. */
  seed(rows: { games?: GameProgressRow[]; levels?: LevelProgressRow[] }): this {
    this.games.push(...copy(rows.games ?? []));
    this.levels.push(...copy(rows.levels ?? []));
    return this;
  }

  /** Arrange: the next call of `operation` rejects with `error`. */
  failOn(operation: string, error: Error): this {
    this.failure = { operation, error };
    return this;
  }

  /** Assert: every stored row, without recording an operation. */
  rows(): { games: GameProgressRow[]; levels: LevelProgressRow[] } {
    return copy({ games: this.games, levels: this.levels });
  }

  private run<T>(operation: string, action: () => T): Promise<T> {
    this.operations.push(operation);
    if (this.failure?.operation === operation) {
      const { error } = this.failure;
      this.failure = undefined;
      return Promise.reject(error);
    }
    try {
      return Promise.resolve(action());
    } catch (error) {
      return Promise.reject(error as Error);
    }
  }

  private findGame(key: GameKey): GameProgressRow | undefined {
    return this.games.find(
      (row) => row.userId === key.userId && row.gameId === key.gameId,
    );
  }

  private findLevel(key: LevelKey): LevelProgressRow | undefined {
    return this.levels.find(
      (row) =>
        row.userId === key.userId &&
        row.gameId === key.gameId &&
        row.levelId === key.levelId,
    );
  }
}

function matches(row: LevelProgressRow, where: Partial<GameKey>): boolean {
  return Object.entries(where).every(
    ([field, value]) => row[field as keyof GameKey] === value,
  );
}

function copy<T>(value: T): T {
  return structuredClone(value);
}
