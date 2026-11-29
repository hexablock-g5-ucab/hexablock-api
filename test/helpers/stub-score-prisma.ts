/** A Score row as Prisma returns it. */
export interface ScoreRow {
  id: string;
  userId: string;
  gameId: string;
  levelId: string | null;
  score: number;
  moves: number;
  elapsedMs: number;
  createdAt: Date;
}

type Field = keyof ScoreRow;
type ScoreWrite = Partial<ScoreRow>;
type Select = Partial<Record<Field, boolean>>;
type OrderBy = Partial<Record<Field, 'asc' | 'desc'>>;

/** The `createdAt` the database sets when an insert does not send one. */
const DATABASE_NOW = new Date('2026-11-30T23:59:59.000Z');

const REQUIRED: Field[] = ['userId', 'gameId', 'score', 'moves', 'elapsedMs'];

/**
 * Stub of the Prisma client for PrismaScoreRepository. It never touches a
 * database: it holds rows in memory and interprets only the calls the adapter
 * makes, the way Prisma does:
 * - a `where` field set to `undefined` is no filter, and `null` matches only
 *   `null` (`IS NULL`), so a filter that is missing or lost returns rows of
 *   other games or levels;
 * - `create` fills Prisma's defaults (`id`, `createdAt`, `levelId`) and
 *   rejects a missing required field;
 * - `select` and `orderBy` are applied. Without `orderBy` the rows come back
 *   in storage order, which PostgreSQL does not promise.
 * Any other operator throws, so the stub never silently ignores a query.
 */
export class StubScorePrisma {
  private stored: ScoreRow[] = [];
  private created = 0;
  private failure?: { operation: string; error: Error };

  readonly score = {
    create: ({ data, select }: { data: ScoreWrite; select?: Select }) =>
      this.run('score.create', () => {
        for (const field of REQUIRED) {
          if (data[field] === undefined) {
            throw new Error(`Argument \`${field}\` is missing`);
          }
        }
        this.created += 1;
        const row: ScoreRow = {
          ...(data as ScoreRow),
          id: data.id ?? `created-${this.created}`,
          levelId: data.levelId ?? null,
          createdAt: data.createdAt ?? DATABASE_NOW,
        };
        this.stored.push(copy(row));
        return pick(row, select);
      }),
    findMany: ({
      where = {},
      select,
      orderBy,
    }: {
      where?: Partial<Record<Field, unknown>>;
      select?: Select;
      orderBy?: OrderBy | OrderBy[];
    }) =>
      this.run('score.findMany', () => {
        const found = this.stored.filter((row) => matches(row, where));
        const ordered = orderBy === undefined ? found : sorted(found, orderBy);
        return ordered.map((row) => pick(row, select));
      }),
  };

  /** Arrange: stores rows without going through the adapter. */
  seed(rows: readonly ScoreRow[]): this {
    this.stored.push(...copy(rows));
    return this;
  }

  /** Arrange: the next call of `operation` rejects with `error`. */
  failOn(operation: string, error: Error): this {
    this.failure = { operation, error };
    return this;
  }

  /** Assert: every stored row, in storage order. */
  rows(): ScoreRow[] {
    return copy(this.stored);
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

function matches(row: ScoreRow, where: Partial<Record<Field, unknown>>) {
  return Object.entries(where).every(([field, value]) => {
    if (value === undefined) return true;
    if (typeof value === 'object' && value !== null) {
      throw new Error(`The stub does not support a filter on ${field}`);
    }
    return row[field as Field] === value;
  });
}

function sorted(rows: ScoreRow[], orderBy: OrderBy | OrderBy[]): ScoreRow[] {
  const keys = (Array.isArray(orderBy) ? orderBy : [orderBy]).flatMap(
    (entry) => Object.entries(entry) as [Field, 'asc' | 'desc'][],
  );
  return [...rows].sort((a, b) => {
    for (const [field, direction] of keys) {
      const order = compare(a[field], b[field]);
      if (order !== 0) return direction === 'asc' ? order : -order;
    }
    return 0;
  });
}

function compare(a: unknown, b: unknown): number {
  const left = a instanceof Date ? a.getTime() : (a as string | number);
  const right = b instanceof Date ? b.getTime() : (b as string | number);
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function pick(row: ScoreRow, select?: Select): Partial<ScoreRow> {
  if (select === undefined) return copy(row);
  const picked: Partial<Record<Field, unknown>> = {};
  for (const [field, wanted] of Object.entries(select)) {
    if (wanted) picked[field as Field] = row[field as Field];
  }
  return copy(picked) as Partial<ScoreRow>;
}

function copy<T>(value: T): T {
  return structuredClone(value);
}
