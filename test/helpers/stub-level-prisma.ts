/** A Level row as Prisma returns it. */
export interface LevelRow {
  gameId: string;
  levelId: string;
  version: number;
  schemaVersion: number;
  sortOrder: number;
  difficulty: string | null;
  board: unknown;
  spec: unknown;
  updatedAt: Date;
}

type Field = keyof LevelRow;
type LevelWrite = Partial<LevelRow>;
type Select = Partial<Record<Field, boolean>>;
type LevelKey = { gameId: string; levelId: string };

/** The `updatedAt` the database sets on every insert and update. */
export const DATABASE_NOW = new Date('2026-11-30T23:59:59.000Z');

const REQUIRED: Field[] = ['gameId', 'levelId', 'sortOrder', 'board', 'spec'];

/**
 * Stub of the Prisma client for PrismaLevelRepository. It never touches a
 * database: it holds rows in memory and interprets only the calls the adapter
 * makes, the way Prisma does:
 * - a `where` field set to `undefined` is no filter, so a filter that is
 *   missing or lost returns rows of other games;
 * - `upsert` creates the row with Prisma's defaults (`version`,
 *   `schemaVersion`, `difficulty`) and rejects a missing required field, or
 *   updates it, where a field set to `undefined` keeps its stored value;
 * - `select` is applied. Rows come back in storage order, which PostgreSQL
 *   does not promise.
 * Every write is logged, so a test can check that a level is stored in one
 * operation. Any other operator throws, so the stub never silently ignores a
 * query.
 */
export class StubLevelPrisma {
  private stored: LevelRow[] = [];
  private readonly writeLog: string[] = [];
  private failure?: { operation: string; error: Error };

  readonly level = {
    findMany: ({
      where = {},
      select,
    }: {
      where?: Partial<Record<Field, unknown>>;
      select?: Select;
    }) =>
      this.run('level.findMany', () =>
        this.stored
          .filter((row) => matches(row, where))
          .map((row) => pick(row, select)),
      ),
    findUnique: ({
      where,
      select,
    }: {
      where: { gameId_levelId: LevelKey };
      select?: Select;
    }) =>
      this.run('level.findUnique', () => {
        const row = this.findByKey(where.gameId_levelId);
        return row === undefined ? null : pick(row, select);
      }),
    upsert: ({
      where,
      create,
      update,
      select,
    }: {
      where: { gameId_levelId: LevelKey };
      create: LevelWrite;
      update: LevelWrite;
      select?: Select;
    }) =>
      this.run('level.upsert', () => {
        const key = where.gameId_levelId;
        if (create.gameId !== key.gameId || create.levelId !== key.levelId) {
          throw new Error('The stub expects the created key to match `where`');
        }
        this.writeLog.push('level.upsert');
        const existing = this.findByKey(key);
        if (existing === undefined) {
          return pick(this.insert(create), select);
        }
        for (const [field, value] of Object.entries(update)) {
          if (value !== undefined) {
            (existing as unknown as Record<string, unknown>)[field] =
              copy(value);
          }
        }
        existing.updatedAt = DATABASE_NOW;
        return pick(existing, select);
      }),
  };

  /** Arrange: stores rows without going through the adapter. */
  seed(rows: readonly LevelRow[]): this {
    this.stored.push(...copy(rows));
    return this;
  }

  /** Arrange: the next call of `operation` rejects with `error`. */
  failOn(operation: string, error: Error): this {
    this.failure = { operation, error };
    return this;
  }

  /** Assert: every stored row, in storage order. */
  rows(): LevelRow[] {
    return copy(this.stored);
  }

  /** Assert: the name of every write operation, in call order. */
  writes(): string[] {
    return [...this.writeLog];
  }

  private findByKey(key: LevelKey): LevelRow | undefined {
    return this.stored.find(
      (row) => row.gameId === key.gameId && row.levelId === key.levelId,
    );
  }

  private insert(data: LevelWrite): LevelRow {
    for (const field of REQUIRED) {
      if (data[field] === undefined) {
        throw new Error(`Argument \`${field}\` is missing`);
      }
    }
    const row: LevelRow = {
      ...(copy(data) as LevelRow),
      version: data.version ?? 1,
      schemaVersion: data.schemaVersion ?? 1,
      difficulty: data.difficulty ?? null,
      updatedAt: DATABASE_NOW,
    };
    this.stored.push(row);
    return row;
  }

  private run<T>(operation: string, action: () => T): Promise<T> {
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
}

function matches(row: LevelRow, where: Partial<Record<Field, unknown>>) {
  return Object.entries(where).every(([field, value]) => {
    if (value === undefined) return true;
    if (typeof value === 'object' && value !== null) {
      throw new Error(`The stub does not support a filter on ${field}`);
    }
    return row[field as Field] === value;
  });
}

function pick(row: LevelRow, select?: Select): Partial<LevelRow> {
  if (select === undefined) return copy(row);
  const picked: Partial<Record<Field, unknown>> = {};
  for (const [field, wanted] of Object.entries(select)) {
    if (wanted) picked[field as Field] = row[field as Field];
  }
  return copy(picked) as Partial<LevelRow>;
}

function copy<T>(value: T): T {
  return structuredClone(value);
}
